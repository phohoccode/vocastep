import { Injectable } from '@nestjs/common';
import type { MediaAutoItem } from '../generated/prisma/client';
import { ResponsePayload } from '../common/http/api-response';
import { json } from '../learning/learning.engine';
import { MediaService } from '../media/media.service';
import {
  enrichmentError,
  MediaEnrichmentException,
} from '../media-enrichment/media-enrichment.error';
import { MediaStorageException } from '../media/media-error';
import {
  MediaEnrichmentService,
  digest,
} from '../media-enrichment/media-enrichment.service';
import { record } from '../media-enrichment/provider-http';
import { MediaAutoRepository, autoTopicInclude } from './media-auto.repository';
import {
  MediaAutoCoverage,
  targetRevision,
  candidateFor,
  imageContextValid,
} from './media-auto.coverage';
import type {
  AutoAttachDto,
  AutoStartDto,
  AutoItemsQuery,
} from './media-auto.dto';
import type { AutoCandidate, AutoTarget } from './media-auto.types';

const safeCode = (error: unknown) =>
  error instanceof MediaEnrichmentException ||
  error instanceof MediaStorageException
    ? error.code
    : 'AUTO_MEDIA_FAILED';
const savedTarget = (item: MediaAutoItem) =>
  item.snapshot as unknown as AutoTarget;
const resultOf = (item: MediaAutoItem) =>
  item.result as unknown as {
    candidates: AutoCandidate[];
    errors: string[];
    reservedCharacters?: number;
  };
const canonicalStart = (input: AutoStartDto) => ({
  revision: input.revision,
  modes: [...input.modes].sort(),
  tts: input.tts
    ? {
        locale: input.tts.locale,
        voice: input.tts.voice,
        speakingRate: input.tts.speakingRate,
        format: input.tts.format,
        confirmRights: input.tts.confirmRights,
      }
    : null,
  maxReservedCharacters: input.maxReservedCharacters ?? null,
});

@Injectable()
export class MediaAutoService {
  constructor(
    private readonly repository: MediaAutoRepository,
    private readonly coverage: MediaAutoCoverage,
    private readonly enrichment: MediaEnrichmentService,
    private readonly media: MediaService,
  ) {}
  async plan(topic: string, query: AutoItemsQuery) {
    const plan = await this.coverage.build(topic);
    return {
      ...plan,
      items: plan.items
        .slice((query.page - 1) * query.limit, query.page * query.limit)
        .map((t) => ({
          ...t,
          id: `${t.type}-${t.targetId}`,
          status: t.eligible && t.missing ? 'PENDING' : 'SKIPPED',
        })),
      meta: {
        page: query.page,
        limit: query.limit,
        total: plan.items.length,
        totalPages: Math.ceil(plan.items.length / query.limit),
      },
      capabilities: this.enrichment.capabilities(),
    };
  }
  private async run(actor: string, id: string) {
    const run = await this.repository.get(actor, id);
    if (!run) enrichmentError('AUTO_MEDIA_RUN_NOT_FOUND', 404);
    return run;
  }
  private async item(actor: string, runId: string, id: string) {
    await this.run(actor, runId);
    const item = await this.repository.item(runId, id);
    if (!item) enrichmentError('AUTO_MEDIA_ITEM_NOT_FOUND', 404);
    return item;
  }
  async start(actor: string, topic: string, key: string, input: AutoStartDto) {
    const hash = digest([topic, canonicalStart(input)]),
      prior = await this.repository.key(actor, key);
    if (prior) {
      if (prior.inputHash !== hash)
        enrichmentError('IDEMPOTENCY_CONFLICT', 409);
      return this.summary(actor, prior.id);
    }
    const plan = await this.coverage.build(topic, true);
    if (plan.revision !== input.revision)
      enrichmentError('AUTO_MEDIA_STALE', 409);
    if (input.tts)
      for (const target of plan.items) {
        if (target.type === 'AUDIO')
          target.candidates = target.candidates.filter(
            (c) =>
              c.locale === input.tts!.locale &&
              c.voice === input.tts!.voice &&
              c.speakingRate === input.tts!.speakingRate,
          );
      }
    if (input.modes.includes('TTS')) {
      if (!input.tts || input.maxReservedCharacters === undefined)
        enrichmentError('AUTO_MEDIA_TTS_CONSENT_REQUIRED');
      const targets = plan.items.filter(
        (t) =>
          t.type === 'AUDIO' &&
          t.missing &&
          t.eligible &&
          !(input.modes.includes('REUSE') && t.candidates.length),
      );
      // Provider failures belong to individual execution items. Starting a run
      // never depends on live voice discovery and cannot disable other modes.
      const characters = targets.reduce(
        (total, t) =>
          total + [...t.headword.normalize('NFC').trim()].length * 2,
        0,
      );
      if (characters > input.maxReservedCharacters)
        enrichmentError('AUTO_MEDIA_BUDGET_EXCEEDED', 409);
    }
    const run = await this.repository.create(
      actor,
      topic,
      key,
      hash,
      input,
      plan.items,
    );
    return this.summary(actor, run.id);
  }
  async summary(actor: string, id: string) {
    const run = await this.run(actor, id),
      items = await this.repository.items(id);
    const reservations = await this.repository.reservedCharacters(
      actor,
      items.map((i) => i.operationKey),
    );
    const total = items.length,
      pending = items.filter((i) => i.status === 'PENDING').length,
      failed = items.filter((i) =>
        ['FAILED', 'UNKNOWN'].includes(i.status),
      ).length,
      succeeded = items.filter((i) =>
        ['SUCCEEDED', 'ATTACHED'].includes(i.status),
      ).length,
      skipped = items.filter((i) => i.status === 'SKIPPED').length;
    const leased = !!run.leaseUntil && run.leaseUntil > new Date();
    const status = leased
      ? 'RUNNING'
      : pending
        ? 'PENDING'
        : failed
          ? succeeded || skipped
            ? 'PARTIAL_FAILED'
            : 'FAILED'
          : 'SUCCEEDED';
    return {
      id: run.id,
      topicId: run.topicId,
      status,
      revision: run.revision,
      options: run.options,
      modes: (run.options as unknown as AutoStartDto).modes,
      ttsConfig: (run.options as unknown as AutoStartDto).tts ?? null,
      maxReservedCharacters:
        (run.options as unknown as AutoStartDto).maxReservedCharacters ?? null,
      counts: {
        total,
        pending,
        processed: total - pending,
        succeeded,
        failed,
        skipped,
        attached: items.filter((i) => i.status === 'ATTACHED').length,
      },
      cost: {
        budgetBasis: 'CHARACTERS',
        reservedCharacters: reservations._sum.characters ?? 0,
        priceStatus: 'UNKNOWN',
        amount: null,
        currency: null,
      },
      execution: 'EXPLICIT_BOUNDED_PROCESS_CALLS',
      recovery: 'PROCESS_PENDING_AFTER_LEASE_THEN_EXPLICIT_RETRY',
      leaseUntil: run.leaseUntil,
      createdAt: run.createdAt,
      updatedAt: run.updatedAt,
    };
  }
  async items(actor: string, runId: string, query: AutoItemsQuery) {
    await this.run(actor, runId);
    const page = await this.repository.pagedItems(
      runId,
      query.page,
      query.limit,
      query.status,
    );
    const assets = new Map(
      (
        await this.repository.assets([
          ...new Set(
            page.records.flatMap((i) =>
              resultOf(i).candidates.flatMap((c) =>
                c.mediaAssetId ? [c.mediaAssetId] : [],
              ),
            ),
          ),
        ])
      ).map((m) => [m.id, m]),
    );
    return new ResponsePayload(
      page.records.map((i) => ({
        id: i.id,
        runId,
        ...savedTarget(i),
        status: i.status,
        attempts: i.attempts,
        candidates: resultOf(i).candidates.map((c) =>
          c.mediaAssetId
            ? assets.has(c.mediaAssetId)
              ? {
                  ...c,
                  ...candidateFor(assets.get(c.mediaAssetId)!, savedTarget(i)),
                  rank: c.rank,
                }
              : {
                  ...c,
                  reviewStatus: 'MISSING',
                  rightsStatus: 'BLOCKED',
                  restrictions: ['MEDIA_NOT_FOUND'],
                }
            : c,
        ),
        errors: resultOf(i).errors,
        errorCode: i.errorCode,
        operationId: i.operationId,
        createdAt: i.createdAt,
        updatedAt: i.updatedAt,
      })),
      {
        page: query.page,
        limit: query.limit,
        total: page.total,
        totalPages: Math.ceil(page.total / query.limit),
      },
    );
  }
  async process(actor: string, id: string) {
    const run = await this.run(actor, id),
      token = await this.repository.claim(actor, id);
    try {
      const pending = (await this.repository.items(id, 'PENDING')).slice(0, 5);
      for (const item of pending)
        await this.perform(
          actor,
          run.topicId,
          run.options as unknown as AutoStartDto,
          item,
          token,
          false,
        );
    } finally {
      await this.repository.release(id, token);
    }
    return this.summary(actor, id);
  }
  async retry(actor: string, runId: string, itemId: string) {
    const run = await this.run(actor, runId),
      item = await this.item(actor, runId, itemId);
    if (!['FAILED', 'UNKNOWN'].includes(item.status))
      enrichmentError('AUTO_MEDIA_NOT_RETRYABLE', 409);
    if (item.attempts >= 3) enrichmentError('AUTO_MEDIA_RETRY_LIMIT', 409);
    const token = await this.repository.claim(actor, runId);
    try {
      // Re-read under the lease; concurrent retries must not use old attempt counts.
      const current = await this.item(actor, runId, itemId);
      if (
        !['FAILED', 'UNKNOWN'].includes(current.status) ||
        current.attempts >= 3
      )
        enrichmentError('AUTO_MEDIA_NOT_RETRYABLE', 409);
      await this.perform(
        actor,
        run.topicId,
        run.options as unknown as AutoStartDto,
        current,
        token,
        true,
      );
    } finally {
      await this.repository.release(runId, token);
    }
    return this.summary(actor, runId);
  }
  private async perform(
    actor: string,
    topicId: string,
    options: AutoStartDto,
    item: MediaAutoItem,
    token: string,
    retry: boolean,
  ) {
    const target = savedTarget(item),
      previous = resultOf(item);
    let candidates = [...previous.candidates],
      errors: string[] = [],
      status = 'SUCCEEDED',
      operationId = item.operationId;
    let reservedCharacters = previous.reservedCharacters ?? 0;
    try {
      const topic = await this.repository.topic(topicId);
      if (
        !topic ||
        targetRevision(topic, target.type, target.targetId) !== target.revision
      )
        enrichmentError('AUTO_MEDIA_STALE', 409);
      if (
        options.modes.includes('REUSE') &&
        candidates.some((c) => c.mediaAssetId)
      ) {
        status = 'SUCCEEDED';
      } else if (
        target.type === 'IMAGE' &&
        options.modes.includes('IMAGE_SEARCH')
      ) {
        const search = await this.enrichment.search(actor, {
          senseId: target.targetId,
          query: target.query!,
          page: 1,
          provider: 'WIKIMEDIA',
        });
        candidates = search.candidates.map((c, index) => ({
          type: 'IMAGE',
          candidateId: c.id,
          previewUrl: c.previewUrl ?? c.thumbnailUrl,
          source: 'Wikimedia Commons',
          provider: c.provider,
          license: c.licenseId,
          attribution: c.attributionText,
          rightsStatus: c.rightsStatus,
          restrictions: c.restrictions,
          suggestedTarget: { type: 'SENSE', id: target.targetId },
          reviewStatus: 'NOT_IMPORTED',
          rank: index + 1,
          reasons: [
            'SENSE_CONTEXT_QUERY',
            'PROVIDER_RELEVANCE_ORDER',
            ...(c.rightsStatus === 'BLOCKED'
              ? ['RIGHTS_BLOCKED']
              : ['MANUAL_SOURCE_REVIEW_REQUIRED']),
          ],
          upstream: c,
        }));
        if (!candidates.some((c) => c.rightsStatus !== 'BLOCKED'))
          errors.push('NO_VALID_IMAGE_CANDIDATE');
      } else if (
        target.type === 'AUDIO' &&
        options.modes.includes('TTS') &&
        options.tts
      ) {
        const prior = await this.repository.operation(actor, item.operationKey);
        if (!prior)
          await this.enrichment.estimate(actor, {
            ...options.tts,
            entryId: target.entryId,
          });
        // Same durable Stage5 key survives the gap between synthesis and item save.
        const operation =
          prior && retry
            ? await this.enrichment.retry(actor, prior.id)
            : await this.enrichment.generate(actor, item.operationKey, {
                ...options.tts,
                entryId: target.entryId,
              });
        if (!operation) enrichmentError('AUTO_MEDIA_FAILED', 503);
        operationId = operation.id;
        reservedCharacters = operation.reservedCharacters;
        if (operation.media)
          candidates = [candidateFor(operation.media, target)];
        if (operation.status !== 'SUCCEEDED') {
          status = operation.status === 'FAILED' ? 'FAILED' : 'UNKNOWN';
          errors.push(operation.errorCode ?? 'OPERATION_OUTCOME_UNKNOWN');
        }
      } else if (!candidates.length) status = 'SKIPPED';
    } catch (e) {
      errors = [safeCode(e)];
      status = 'FAILED';
      const operation = await this.repository.operation(
        actor,
        item.operationKey,
      );
      if (operation) {
        operationId = operation.id;
        reservedCharacters = operation.characters;
        if (operation.media)
          candidates = [candidateFor(operation.media, target)];
        if (['RUNNING', 'STORING', 'UNKNOWN'].includes(operation.status))
          status = 'UNKNOWN';
      }
    }
    if (errors.length && status === 'SUCCEEDED') status = 'FAILED';
    await this.repository.save(
      actor,
      item,
      token,
      {
        status,
        errorCode: errors[0] ?? null,
        attempts: { increment: 1 },
        operationId,
        result: json({ candidates, errors, reservedCharacters }),
      },
      retry,
    );
  }
  async attach(
    actor: string,
    runId: string,
    itemId: string,
    key: string,
    body: AutoAttachDto,
  ) {
    const item = await this.item(actor, runId, itemId);
    const hash = digest([
      runId,
      itemId,
      body.mediaAssetId,
      body.expectedRevision,
      body.expectedExistingMediaId ?? null,
    ]);
    const previous = await this.repository.receipt(actor, key);
    if (previous) {
      if (previous.inputHash !== hash)
        enrichmentError('IDEMPOTENCY_CONFLICT', 409);
      return previous.result;
    }
    const asset = await this.repository.media(body.mediaAssetId),
      target = savedTarget(item);
    if (
      !asset ||
      this.coverage.metadataReasons(
        asset,
        target.type,
        target.targetId,
        target.headword,
      ).length
    )
      enrichmentError('AUTO_MEDIA_CANDIDATE_INVALID', 409);
    // Network/byte verification outside the editorial transaction; compare the
    // immutable asset fingerprint again inside it to close metadata/review races.
    await this.media.assertReviewable(asset.id);
    return this.repository.transaction(async (tx) => {
      const replay = await tx.mediaAutoAttachment.findUnique({
        where: { ownerId_requestKey: { ownerId: actor, requestKey: key } },
      });
      if (replay) {
        if (replay.inputHash !== hash)
          enrichmentError('IDEMPOTENCY_CONFLICT', 409);
        return replay.result;
      }
      const run = await tx.mediaAutoRun.findFirst({
        where: { id: runId, ownerId: actor },
      });
      if (!run) enrichmentError('AUTO_MEDIA_RUN_NOT_FOUND', 404);
      const user = await tx.user.findUnique({ where: { id: actor } });
      if (user?.role !== 'ADMIN' || user.status !== 'ACTIVE')
        enrichmentError('FORBIDDEN', 403);
      if (run.leaseUntil && run.leaseUntil > new Date())
        enrichmentError('AUTO_MEDIA_BUSY', 409);
      const current = await tx.mediaAutoItem.findUnique({
        where: { id: itemId },
      });
      const media = await tx.mediaAsset.findUnique({ where: { id: asset.id } });
      if (
        !current ||
        current.runId !== runId ||
        !media ||
        digest(media) !== digest(asset)
      )
        enrichmentError('AUTO_MEDIA_STALE', 409);
      const topic = await tx.topic.findUnique({
        where: { id: run.topicId },
        include: autoTopicInclude,
      });
      if (
        !topic ||
        !topic.vocabulary.some((l) =>
          target.type === 'IMAGE'
            ? l.vocabularySenseId === target.targetId
            : l.vocabularySense.entryId === target.targetId,
        )
      )
        enrichmentError('AUTO_MEDIA_STALE', 409);
      if (
        targetRevision(topic, target.type, target.targetId) !==
        body.expectedRevision
      )
        enrichmentError('AUTO_MEDIA_STALE', 409);
      const linked = topic.vocabulary.find((l) =>
        target.type === 'IMAGE'
          ? l.vocabularySenseId === target.targetId
          : l.vocabularySense.entryId === target.targetId,
      )!.vocabularySense;
      if (
        topic.status !== 'DRAFT' ||
        linked.status !== 'DRAFT' ||
        linked.entry.status !== 'DRAFT'
      )
        enrichmentError('AUTO_MEDIA_PUBLISHED_TARGET', 409);
      if (linked.cefrLevel !== topic.cefrLevel || linked.entry.syntheticOnly)
        enrichmentError('AUTO_MEDIA_CANDIDATE_INVALID', 409);
      if (
        this.coverage.metadataReasons(
          media,
          target.type,
          target.targetId,
          linked.entry.headword,
        ).length
      )
        enrichmentError('AUTO_MEDIA_CANDIDATE_INVALID', 409);
      const published = await tx.topic.count({
        where: {
          status: 'PUBLISHED',
          vocabulary: {
            some:
              target.type === 'IMAGE'
                ? { vocabularySenseId: target.targetId }
                : { vocabularySense: { entryId: target.targetId } },
          },
        },
      });
      if (published) enrichmentError('AUTO_MEDIA_PUBLISHED_TARGET', 409);
      const selected = resultOf(current).candidates.some(
        (c) =>
          c.mediaAssetId === media.id &&
          c.type === target.type &&
          c.suggestedTarget.id === target.targetId,
      );
      const operation = selected
        ? null
        : await tx.mediaEnrichmentOperation.findFirst({
            where: { ownerId: actor, mediaId: media.id, status: 'SUCCEEDED' },
          });
      const p = record(media.enrichmentProvenance);
      if (target.type === 'IMAGE' && media.enrichmentProvenance) {
        const sourceReceipt = await tx.mediaEnrichmentOperation.findFirst({
          where: { mediaId: media.id, status: 'SUCCEEDED' },
        });
        if (
          !imageContextValid(
            sourceReceipt?.input,
            linked.entry.headword,
            linked.meaningVi,
            linked.definitionEn,
          )
        )
          enrichmentError('AUTO_MEDIA_STALE', 409);
      }
      if (
        !selected &&
        (!operation ||
          (target.type === 'IMAGE' ? p.senseId : p.entryId) !== target.targetId)
      )
        enrichmentError('AUTO_MEDIA_CANDIDATE_INVALID', 409);
      const existing =
        target.type === 'IMAGE'
          ? linked.imageMediaId
          : linked.entry.pronunciationAudioId;
      if (
        existing &&
        existing !== media.id &&
        body.expectedExistingMediaId !== existing
      )
        enrichmentError('AUTO_MEDIA_OVERWRITE_CONSENT_REQUIRED', 409);
      if (target.type === 'IMAGE')
        await tx.vocabularySense.update({
          where: { id: target.targetId },
          data: { imageMediaId: media.id },
        });
      else
        await tx.vocabularyEntry.update({
          where: { id: target.targetId },
          data: { pronunciationAudioId: media.id },
        });
      const result = json({
        runId,
        itemId,
        mediaAssetId: media.id,
        targetId: target.targetId,
        type: target.type,
        attached: true,
      });
      await tx.mediaAutoAttachment.create({
        data: {
          runId,
          ownerId: actor,
          requestKey: key,
          inputHash: hash,
          result,
        },
      });
      await tx.mediaAutoItem.update({
        where: { id: itemId },
        data: {
          status: 'ATTACHED',
          errorCode: null,
          result: json({
            ...resultOf(current),
            errors: [],
            candidates: [
              candidateFor(media, target),
              ...resultOf(current).candidates.filter(
                (c) => c.mediaAssetId !== media.id,
              ),
            ],
          }),
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor,
          action: 'content.media.auto.attach',
          targetType: 'MediaAutoItem',
          targetId: itemId,
          metadata: {
            runId,
            mediaId: media.id,
            type: target.type,
            replaced: !!existing && existing !== media.id,
          },
        },
      });
      return result;
    });
  }
}

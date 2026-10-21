import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { invalid } from '../admin/content-errors';
import { canonicalHeadword } from '../admin/admin.service';
import { EnrichmentRepository, hash, json } from './enrichment.repository';
import { EnrichmentSettings } from './enrichment.settings';
import { SyntheticProvider } from './synthetic.provider';
import { ProviderRunner } from './provider.runner';
import { EnrichmentException } from './enrichment.error';
import {
  fields,
  levels,
  limits,
  hasControlCharacters,
  isUrlLike,
  type Candidate,
  type EnrichmentField,
  type Provenance,
} from './enrichment.types';
import type {
  EnrichmentTargetDto,
  EnrichmentLookupDto,
  EnrichmentDecisionDto,
} from './enrichment.dto';

@Injectable()
export class EnrichmentService {
  constructor(
    private readonly repository: EnrichmentRepository,
    private readonly settings: EnrichmentSettings,
    private readonly provider: SyntheticProvider,
    private readonly runner: ProviderRunner,
  ) {}
  capabilities() {
    return {
      enabled: this.settings.enabled,
      mode: 'SYNTHETIC_TEST_ONLY',
      fields,
      providers: [
        'SYNTHETIC',
        'FREE_DICTIONARY',
        'OXFORD',
        'MERRIAM_WEBSTER',
        'CAMBRIDGE',
        'EVP',
      ].map((id) => ({
        id,
        approved: id === 'SYNTHETIC' && this.settings.enabled,
        reason:
          id === 'SYNTHETIC'
            ? this.settings.enabled
              ? 'MOCK_ONLY'
              : 'ENRICHMENT_DISABLED'
            : 'PROVIDER_NOT_APPROVED',
      })),
      limits: {
        candidates: 8,
        concurrent: 2,
        attemptsPerLookup: 3,
        lookupsPerMinute: 20,
        attemptsPerDay: 100,
        ttlDays: 7,
      },
    };
  }
  target(actorId: string, target: EnrichmentTargetDto) {
    this.settings.assertEnabled();
    return this.repository.transaction(async (unit) => {
      await unit.admin(actorId);
      return {
        ...(await unit.target(target)),
        latestSuggestion: await unit.latest(actorId, target),
      };
    });
  }
  async lookup(
    actorId: string,
    dto: EnrichmentLookupDto,
    signal?: AbortSignal,
  ) {
    this.settings.approve(dto.provider);
    const requestHash = hash({ target: dto.target, provider: dto.provider });
    const reservation = await this.repository.transaction(async (unit) => {
      await unit.admin(actorId);
      const prior = await unit.existing(actorId, dto.key);
      if (prior) {
        if (prior.requestHash !== requestHash)
          throw new EnrichmentException('IDEMPOTENCY_CONFLICT');
        if (
          prior.status === 'FETCHING' &&
          Date.now() - prior.createdAt.getTime() < 30000
        )
          throw new EnrichmentException('ACTION_RUNNING');
        // Never silently repeat a potentially paid call after a process crash/lost response.
        if (prior.status === 'FETCHING')
          await unit.update(prior.id, {
            status: 'FAILED',
            failureCode: 'PROVIDER_UNAVAILABLE',
            revision: { increment: 1 },
          });
        return { id: prior.id, fresh: false, headword: '' };
      }
      const target = await unit.target(dto.target);
      const row = await unit.create({
        ownerId: actorId,
        ...dto.target,
        provider: dto.provider,
        requestKey: dto.key,
        requestHash,
        targetHash: target.targetHash,
        expiresAt: new Date(Date.now() + 7 * 86400000),
      });
      await unit.audit(
        actorId,
        'content.enrichment.lookup',
        'EnrichmentSuggestion',
        row.id,
        { mode: 'SYNTHETIC_TEST_ONLY', provider: dto.provider },
      );
      return { id: row.id, fresh: true, headword: target.entry.headword };
    });
    if (!reservation.fresh) return this.get(actorId, reservation.id);
    let candidates: Candidate[] = [],
      failure: string | undefined;
    try {
      candidates = await this.runner.run(
        this.provider,
        reservation.headword,
        1000,
        signal,
      );
    } catch (error) {
      failure =
        error instanceof EnrichmentException
          ? error.code
          : 'PROVIDER_UNAVAILABLE';
    }
    await this.repository.transaction(async (unit) => {
      await unit.admin(actorId);
      const row = await unit.suggestion(actorId, reservation.id);
      if (row.status !== 'FETCHING') return;
      await unit.update(row.id, {
        status: failure
          ? 'FAILED'
          : candidates.length
            ? 'CANDIDATES_AVAILABLE'
            : 'NO_MATCH',
        candidates: failure ? Prisma.DbNull : json(candidates),
        failureCode: failure ?? null,
        revision: { increment: 1 },
      });
    });
    return this.get(actorId, reservation.id);
  }
  get(actorId: string, id: string) {
    this.settings.assertEnabled();
    return this.repository.transaction(async (unit) => {
      await unit.admin(actorId);
      const row = await unit.suggestion(actorId, id);
      const expired = row.expiresAt.getTime() <= Date.now();
      if (expired && row.candidates !== null)
        await unit.update(id, { candidates: Prisma.DbNull });
      let comparison: Awaited<ReturnType<typeof unit.target>> | null = null;
      try {
        comparison = await unit.target({
          topicId: row.topicId,
          entryId: row.entryId,
          ...(row.senseId ? { senseId: row.senseId } : {}),
        });
      } catch (error) {
        if (!(error instanceof NotFoundException)) throw error;
      }
      return {
        id: row.id,
        provider: row.provider,
        mode: 'SYNTHETIC_TEST_ONLY',
        target: {
          topicId: row.topicId,
          entryId: row.entryId,
          senseId: row.senseId,
        },
        targetHash: row.targetHash,
        revision: row.revision,
        status: row.status,
        expired,
        failureCode: row.failureCode,
        candidates: expired ? [] : (row.candidates ?? []),
        expiresAt: row.expiresAt,
        decisions: row.decisions.map((d) => ({
          id: d.id,
          provenance: d.provenance,
          result: d.result,
          createdAt: d.createdAt,
        })),
        comparison,
      };
    });
  }
  decide(actorId: string, id: string, dto: EnrichmentDecisionDto) {
    this.settings.assertEnabled();
    const requestHash = hash(dto);
    return this.repository.transaction(async (unit) => {
      await unit.admin(actorId);
      const row = await unit.suggestion(actorId, id);
      const receipt = await unit.receipt(id, dto.key);
      if (receipt) {
        if (receipt.requestHash !== requestHash)
          throw new EnrichmentException('IDEMPOTENCY_CONFLICT');
        return receipt.result;
      }
      if (row.revision !== dto.expectedRevision)
        throw new EnrichmentException('REVISION_CONFLICT');
      if (row.targetHash !== dto.expectedTargetHash)
        throw new EnrichmentException('TARGET_CHANGED');
      if (row.status !== 'CANDIDATES_AVAILABLE')
        throw new EnrichmentException('SUGGESTION_TERMINAL');
      if (row.expiresAt.getTime() <= Date.now())
        throw new EnrichmentException('SUGGESTION_EXPIRED');
      const provenance: Partial<
        Record<
          EnrichmentField,
          Provenance & {
            valueHash: string;
            reviewerId: string;
            reviewedAt: string;
          }
        >
      > = {};
      let appliedSenseId: string | null = null;
      if (dto.action === 'REJECT') {
        if (
          dto.fields.length ||
          dto.edits?.length ||
          dto.overwriteFields.length ||
          dto.candidateId
        )
          invalid(
            'action',
            'rejectFields',
            'Reject cannot apply fields or edits.',
          );
      } else {
        if (!dto.confirmSourceRights)
          invalid(
            'confirmSourceRights',
            'confirmationRequired',
            'Review source rights before applying.',
          );
        if (!dto.fields.length || !dto.candidateId)
          invalid(
            'fields',
            'selectionRequired',
            'Select a candidate and at least one field.',
          );
        const candidates = row.candidates as unknown as Candidate[];
        const candidate = candidates.find(
          (candidate) => candidate.id === dto.candidateId,
        );
        if (!candidate)
          invalid(
            'candidateId',
            'unknownCandidate',
            'Choose a persisted candidate.',
          );
        const target = await unit.target({
          topicId: row.topicId,
          entryId: row.entryId,
          ...(row.senseId ? { senseId: row.senseId } : {}),
        });
        if (target.targetHash !== row.targetHash)
          throw new EnrichmentException('TARGET_CHANGED');
        const senseId = dto.senseId ?? row.senseId;
        if (
          !senseId ||
          (row.senseId && senseId !== row.senseId) ||
          !target.senseIds.includes(senseId)
        )
          invalid(
            'senseId',
            'selectionRequired',
            'Choose an exact sense attached to this topic and entry.',
          );
        const sense = target.entry.senses.find((s) => s.id === senseId)!;
        if (
          target.topic.status !== 'DRAFT' ||
          target.entry.status !== 'DRAFT' ||
          sense.status !== 'DRAFT' ||
          target.entry.senses.some((s) =>
            s.topics.some((link) => link.topic.status === 'PUBLISHED'),
          )
        )
          throw new EnrichmentException('DRAFT_REQUIRED');
        const edits = dto.edits ?? [];
        if (
          (dto.action === 'ACCEPT' && edits.length) ||
          (dto.action === 'EDIT' && !edits.length) ||
          new Set(edits.map((e) => e.field)).size !== edits.length ||
          edits.some((e) => !dto.fields.includes(e.field)) ||
          dto.overwriteFields.some((f) => !dto.fields.includes(f))
        )
          invalid(
            'edits',
            'invalidSelection',
            'Edits and overwrite confirmations must match selected fields.',
          );
        const values: Partial<Record<EnrichmentField, string>> = {};
        for (const field of dto.fields) {
          const edit = edits.find((e) => e.field === field);
          const value = (edit?.value ?? candidate.values[field])
            ?.trim()
            .normalize('NFC');
          if (
            !value ||
            value.length > limits[field] ||
            hasControlCharacters(value) ||
            (field === 'ipa' && isUrlLike(value))
          )
            invalid(
              field,
              'unavailable',
              'Provide a valid value for the selected field.',
            );
          if (field === 'cefrLevel') {
            if (!levels.some((level) => level === value) || !dto.confirmCefr)
              invalid(
                field,
                'evidenceRequired',
                'Confirm a supported CEFR level and sense evidence.',
              );
            if (
              !edit &&
              candidate.provenance[field]?.kind !== 'provider_evidence'
            )
              invalid(
                field,
                'manualReviewRequired',
                'Heuristic or unknown CEFR requires a manual edit with evidence.',
              );
            if (sense.topics.some((link) => link.topic.cefrLevel !== value))
              invalid(
                field,
                'levelMismatch',
                'Sense CEFR must match all attached topics.',
              );
          }
          const current =
            field === 'headword' || field === 'ipa'
              ? target.entry[field]
              : sense[field];
          if (
            current &&
            current !== value &&
            !dto.overwriteFields.includes(field)
          )
            throw new EnrichmentException('OVERWRITE_CONFIRMATION_REQUIRED');
          const source = edit
            ? {
                provider: 'SYNTHETIC' as const,
                dataset: 'vocastep-authored-fixtures-v1' as const,
                sourceRef: `manual:${actorId}`,
                fetchedAt: new Date().toISOString(),
                rights: { ...this.provider.rights },
                kind: 'manual_review' as const,
                evidence: edit.evidence.trim(),
              }
            : candidate.provenance[field];
          if (
            !source ||
            source.rights.verification !== 'APPROVED' ||
            !source.rights.persist ||
            !source.rights.redistribute
          )
            throw new EnrichmentException('RIGHTS_UNVERIFIED');
          provenance[field] = {
            ...source,
            valueHash: hash(value),
            reviewerId: actorId,
            reviewedAt: new Date().toISOString(),
          };
          values[field] = value;
        }
        const { headword, ipa, cefrLevel, ...senseValues } = values;
        await unit.updateEntry(row.entryId, {
          ...(headword
            ? { headword, normalizedHeadword: canonicalHeadword(headword) }
            : {}),
          ...(ipa ? { ipa } : {}),
          syntheticOnly: true,
        });
        await unit.updateSense(senseId, {
          ...senseValues,
          ...(cefrLevel
            ? { cefrLevel: cefrLevel as (typeof levels)[number] }
            : {}),
        });
        appliedSenseId = senseId;
      }
      const updated = await unit.update(id, {
        status: dto.action === 'REJECT' ? 'REJECTED' : 'ACCEPTED',
        revision: { increment: 1 },
      });
      const result = json({
        suggestionId: id,
        status: updated.status,
        revision: updated.revision,
        entryId: row.entryId,
        senseId: appliedSenseId,
        appliedFields: dto.fields,
        mode: 'SYNTHETIC_TEST_ONLY',
      });
      await unit.decision({
        suggestionId: id,
        key: dto.key,
        requestHash,
        provenance: json(provenance),
        result,
      });
      await unit.audit(
        actorId,
        'content.enrichment.decide',
        'EnrichmentSuggestion',
        id,
        {
          action: dto.action,
          fields: dto.fields,
          entryId: row.entryId,
          senseId: appliedSenseId,
          mode: 'SYNTHETIC_TEST_ONLY',
        },
      );
      return result;
    });
  }
}

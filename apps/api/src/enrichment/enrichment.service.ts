import {
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { invalid } from '../admin/content-errors';
import { canonicalHeadword } from '../admin/admin.service';
import { EnrichmentRepository, hash, json } from './enrichment.repository';
import { EnrichmentSettings } from './enrichment.settings';
import { ProviderRunner } from './provider.runner';
import { EnrichmentException } from './enrichment.error';
import { ProviderRegistry } from './provider.registry';
import { providerId } from '../config/enrichment-settings';
import { integrationStateForCode } from '../integrations/integration-status';
import {
  fields,
  levels,
  limits,
  hasControlCharacters,
  isUrlLike,
  TEST_DICTIONARY_PROVIDER,
  type DictionaryProvider,
  type Candidate,
  type EnrichmentField,
  type Provenance,
} from './enrichment.types';
import type {
  EnrichmentTargetDto,
  EnrichmentLookupTargetDto,
  EnrichmentLookupDto,
  EnrichmentDecisionDto,
} from './enrichment.dto';

@Injectable()
export class EnrichmentService {
  constructor(
    private readonly repository: EnrichmentRepository,
    private readonly settings: EnrichmentSettings,
    @Inject(TEST_DICTIONARY_PROVIDER)
    private readonly provider: DictionaryProvider | null,
    private readonly runner: ProviderRunner,
    @Optional() private readonly registry?: ProviderRegistry,
  ) {}
  private syntheticProvider(): DictionaryProvider {
    if (!this.settings.syntheticEnabled || this.provider?.id !== 'SYNTHETIC')
      throw new EnrichmentException('PROVIDER_NOT_APPROVED');
    return this.provider;
  }
  private outcome(
    provider: string,
    status: string,
    failureCode: string | null,
  ) {
    return {
      lookupSucceeded: status === 'FETCHING' ? null : status !== 'FAILED',
      integrationState: failureCode
        ? integrationStateForCode(failureCode)
        : ['MANUAL', 'SYNTHETIC'].includes(provider) || status === 'FETCHING'
          ? 'UNKNOWN'
          : status === 'NO_MATCH'
            ? 'EMPTY'
            : 'READY',
    };
  }
  capabilities() {
    return {
      enabled: this.settings.enabled,
      mode: !this.settings.enabled
        ? 'DISABLED'
        : this.settings.config.liveEnabled
          ? 'LIVE_ENABLED'
          : this.settings.syntheticEnabled
            ? 'SYNTHETIC_TEST_ONLY'
            : 'MANUAL_ONLY',
      defaultProvider: this.settings.config.defaultProvider.toLowerCase(),
      fields,
      providers: [
        ...(this.settings.syntheticEnabled ? ['SYNTHETIC'] : []),
        'FREE_DICTIONARY',
        'OXFORD',
        'CAMBRIDGE',
        'MANUAL',
      ].map((id) => ({
        ...this.settings.status(id),
        lastObservation: this.registry?.last(id) ?? null,
      })),
      limits: {
        candidates: 8,
        concurrent: this.settings.config.maxConcurrency,
        attemptsPerLookup: 3,
        lookupsPerMinute: this.settings.config.ratePerMinute,
        attemptsPerDay: this.settings.config.dailyBudget,
        timeoutMs: this.settings.config.timeoutMs,
        ttlDays: 7,
      },
    };
  }
  target(actorId: string, target: EnrichmentLookupTargetDto) {
    this.settings.assertEnabled();
    return this.repository.transaction(async (unit) => {
      await unit.admin(actorId);
      if (target.topicId == null)
        return { ...(await unit.lookupTarget(target)), latestSuggestion: null };
      const scoped: EnrichmentTargetDto = {
        ...target,
        topicId: target.topicId,
      };
      return {
        ...(await unit.target(scoped)),
        latestSuggestion: await unit.latest(actorId, scoped),
      };
    });
  }
  async lookup(
    actorId: string,
    dto: EnrichmentLookupDto,
    signal?: AbortSignal,
  ) {
    this.settings.approve(dto.provider);
    const selected = providerId(dto.provider);
    if (dto.target.topicId == null)
      return this.lookupReadOnly(actorId, dto, selected, signal);
    const scoped: EnrichmentTargetDto = {
      ...dto.target,
      topicId: dto.target.topicId,
    };
    const mode =
      selected === 'SYNTHETIC'
        ? 'SYNTHETIC_TEST_ONLY'
        : selected === 'MANUAL'
          ? 'MANUAL'
          : 'LIVE';
    const requestHash = hash({ target: dto.target, provider: selected });
    const reservation = await this.repository.transaction(async (unit) => {
      await unit.admin(actorId);
      const prior = await unit.existing(actorId, dto.key);
      if (prior) {
        if (prior.requestHash !== requestHash)
          throw new EnrichmentException('IDEMPOTENCY_CONFLICT');
        if (
          prior.status === 'FETCHING' &&
          Date.now() - prior.createdAt.getTime() <
            Math.max(30000, this.settings.config.timeoutMs * 3 + 1000)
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
      const target = await unit.target(scoped);
      const row = await unit.create({
        ownerId: actorId,
        ...scoped,
        provider: selected,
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
        { mode, provider: selected },
      );
      return { id: row.id, fresh: true, headword: target.entry.headword };
    });
    if (!reservation.fresh) return this.get(actorId, reservation.id);
    const { candidates, failure } = await this.fetchCandidates(
      selected,
      reservation.headword,
      signal,
    );
    await this.repository.transaction(async (unit) => {
      await unit.admin(actorId);
      const row = await unit.suggestion(actorId, reservation.id);
      if (row.status !== 'FETCHING') return;
      this.settings.approve(selected); // Recheck operator policy after the network boundary.
      await unit.update(row.id, {
        status: failure
          ? 'FAILED'
          : candidates.length
            ? 'CANDIDATES_AVAILABLE'
            : 'NO_MATCH',
        candidates:
          failure || !this.settings.status(selected).applyAllowed
            ? Prisma.DbNull
            : json(candidates),
        failureCode: failure ?? null,
        revision: { increment: 1 },
      });
    });
    const view = await this.get(actorId, reservation.id);
    return {
      ...view,
      candidates: failure ? [] : candidates,
      transient: !this.settings.status(selected).applyAllowed,
      refreshRequiresLookup: !this.settings.status(selected).applyAllowed,
    };
  }
  private async lookupReadOnly(
    actorId: string,
    dto: EnrichmentLookupDto,
    selected: string,
    signal?: AbortSignal,
  ) {
    const comparison = await this.repository.transaction(async (unit) => {
      await unit.admin(actorId);
      // A caller must not repurpose an existing durable key when dropping Topic.
      if (await unit.existing(actorId, dto.key))
        throw new EnrichmentException('IDEMPOTENCY_CONFLICT');
      return unit.lookupTarget(dto.target);
    });
    const { candidates, failure } = await this.fetchCandidates(
      selected,
      comparison.entry.headword,
      signal,
    );
    // Identity and policy can change while the provider request is in flight.
    await this.repository.transaction((unit) => unit.admin(actorId));
    this.settings.approve(selected);
    return {
      id: null,
      ...this.outcome(
        selected,
        failure
          ? 'FAILED'
          : candidates.length
            ? 'CANDIDATES_AVAILABLE'
            : 'NO_MATCH',
        failure ?? null,
      ),
      provider: selected,
      providerId: selected.toLowerCase(),
      mode:
        selected === 'SYNTHETIC'
          ? 'SYNTHETIC_TEST_ONLY'
          : selected === 'MANUAL'
            ? 'MANUAL'
            : 'LIVE',
      licenseStatus: this.settings.status(selected).licenseStatus,
      lookupOnly: true,
      requiresTopicForApply: true,
      applyAllowed: false,
      transient: true,
      refreshRequiresLookup: true,
      target: {
        entryId: dto.target.entryId,
        senseId: dto.target.senseId ?? null,
        topicId: null,
      },
      targetHash: comparison.targetHash,
      revision: null,
      status: failure
        ? 'FAILED'
        : candidates.length
          ? 'CANDIDATES_AVAILABLE'
          : 'NO_MATCH',
      expired: false,
      failureCode: failure ?? null,
      candidates: failure ? [] : candidates,
      expiresAt: null,
      decisions: [],
      comparison,
    };
  }
  private async fetchCandidates(
    selected: string,
    headword: string,
    signal?: AbortSignal,
  ) {
    let candidates: Candidate[] = [],
      failure: string | undefined;
    try {
      if (selected === 'MANUAL')
        candidates = [
          {
            id: 'manual',
            providerSenseId: 'manual',
            values: {},
            provenance: {},
            unavailable: [...fields],
            review: 'NEEDS_REVIEW',
          },
        ];
      else {
        const adapter =
          selected === 'SYNTHETIC'
            ? this.syntheticProvider()
            : this.registry?.select(selected);
        if (!adapter) throw new EnrichmentException('PROVIDER_NOT_APPROVED');
        candidates = await this.runner.run(
          adapter,
          headword,
          selected === 'SYNTHETIC' ? 1000 : this.settings.config.timeoutMs,
          signal,
          selected === 'SYNTHETIC'
            ? undefined
            : {
                maxConcurrency: this.settings.config.maxConcurrency,
                ratePerMinute: this.settings.config.ratePerMinute,
                dailyBudget: this.settings.config.dailyBudget,
                maxTimeoutMs: this.settings.config.timeoutMs,
              },
        );
      }
      this.registry?.observe(
        selected,
        candidates.length ? 'AVAILABLE' : 'NO_MATCH',
      );
    } catch (error) {
      failure =
        error instanceof EnrichmentException
          ? error.code
          : 'PROVIDER_UNAVAILABLE';
      this.registry?.observe(selected, failure);
    }
    return { candidates, failure };
  }
  get(actorId: string, id: string) {
    this.settings.assertEnabled();
    return this.repository.transaction(async (unit) => {
      await unit.admin(actorId);
      const row = await unit.suggestion(actorId, id);
      if (row.provider === 'SYNTHETIC' && !this.settings.syntheticEnabled)
        throw new EnrichmentException('PROVIDER_NOT_APPROVED');
      const expired = row.expiresAt.getTime() <= Date.now();
      const policy = this.settings.status(row.provider);
      if ((expired || !policy.applyAllowed) && row.candidates !== null)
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
        ...this.outcome(row.provider, row.status, row.failureCode),
        provider: row.provider,
        mode:
          row.provider === 'SYNTHETIC'
            ? 'SYNTHETIC_TEST_ONLY'
            : row.provider === 'MANUAL'
              ? 'MANUAL'
              : 'LIVE',
        providerId: row.provider.toLowerCase(),
        licenseStatus: policy.licenseStatus,
        applyAllowed: policy.applyAllowed,
        transient: !policy.applyAllowed,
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
        candidates:
          expired || !policy.applyAllowed ? [] : (row.candidates ?? []),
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
      if (row.provider === 'SYNTHETIC' && !this.settings.syntheticEnabled)
        throw new EnrichmentException('PROVIDER_NOT_APPROVED');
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
        if (!this.settings.status(row.provider).applyAllowed)
          throw new EnrichmentException('APPLY_NOT_ALLOWED');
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
        if (!Array.isArray(row.candidates))
          throw new EnrichmentException('APPLY_NOT_ALLOWED');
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
          row.provider !== 'SYNTHETIC' &&
          edits.length &&
          !dto.confirmIndependentAuthoring
        )
          invalid(
            'confirmIndependentAuthoring',
            'declarationRequired',
            'Manual values must be independently authored; do not copy restricted provider content.',
          );
        if (
          row.provider === 'MANUAL' &&
          (dto.action !== 'EDIT' ||
            dto.fields.some(
              (field) => !edits.some((edit) => edit.field === field),
            ))
        )
          invalid(
            'edits',
            'independentValuesRequired',
            'Every selected field must be independently authored with evidence.',
          );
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
                provider:
                  row.provider === 'SYNTHETIC'
                    ? ('SYNTHETIC' as const)
                    : ('MANUAL' as const),
                dataset:
                  row.provider === 'SYNTHETIC'
                    ? 'vocastep-authored-fixtures-v1'
                    : 'admin-independent-authoring',
                mode:
                  row.provider === 'SYNTHETIC'
                    ? ('synthetic' as const)
                    : ('manual' as const),
                sourceRef: `manual:${actorId}`,
                fetchedAt: new Date().toISOString(),
                rights:
                  row.provider === 'SYNTHETIC'
                    ? { ...this.syntheticProvider().rights }
                    : {
                        verification: 'APPROVED' as const,
                        display: true,
                        persist: true,
                        redistribute: true,
                        commercial: true,
                        attribution:
                          'Independently authored by administrator; not provider content',
                      },
                kind: 'manual_review' as const,
                evidence: edit.evidence.trim(),
              }
            : candidate.provenance[field];
          if (
            !source ||
            !['APPROVED', 'APPROVED_FOR_PERSISTENCE'].includes(
              source.rights.verification,
            ) ||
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
          ...(row.provider === 'SYNTHETIC' ? { syntheticOnly: true } : {}),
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
        mode:
          row.provider === 'SYNTHETIC'
            ? 'SYNTHETIC_TEST_ONLY'
            : row.provider === 'MANUAL'
              ? 'MANUAL'
              : 'LIVE',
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
          mode:
            row.provider === 'SYNTHETIC'
              ? 'SYNTHETIC_TEST_ONLY'
              : row.provider === 'MANUAL'
                ? 'MANUAL'
                : 'LIVE',
        },
      );
      return result;
    });
  }
}

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../config/environment';
import type { MediaAsset } from '../generated/prisma/client';
import { PublicationService } from '../admin/publication.service';
import {
  contentSnapshot,
  safeGameUrl,
  normalizeAnswer,
} from '../learning/learning.engine';
import { storageScope } from '../media/media.service';
import { StorageProvider } from '../media/storage.provider';
import { canonicalAudioTypes } from '../media/audio-formats';
import {
  enrichmentRightsValid,
  enrichmentTargetValid,
  enrichmentTextValid,
} from '../media-enrichment/media-rights';
import { digest } from '../media-enrichment/media-enrichment.service';
import { record } from '../media-enrichment/provider-http';
import { enrichmentError } from '../media-enrichment/media-enrichment.error';
import { MediaAutoRepository } from './media-auto.repository';
import type { AutoCandidate, AutoTarget } from './media-auto.types';

export { targetRevision } from './media-auto.policy';
import { targetRevision } from './media-auto.policy';
export function imageContextValid(
  input: unknown,
  headword: string,
  meaningVi: string,
  definitionEn: string | null,
): boolean {
  return record(input).context === digest([headword, meaningVi, definitionEn]);
}
export const candidateFor = (
  m: MediaAsset,
  target: Pick<AutoTarget, 'type' | 'targetId'>,
): AutoCandidate => ({
  type: m.type,
  mediaAssetId: m.id,
  previewUrl: null,
  previewPath: `/api/v1/admin/media-uploads/${m.id}/preview`,
  provider:
    typeof record(m.enrichmentProvenance).provider === 'string'
      ? (record(m.enrichmentProvenance).provider as string)
      : 'MEDIA_LIBRARY',
  source: m.source,
  locale: m.locale,
  voice:
    typeof record(m.enrichmentProvenance).voice === 'string'
      ? (record(m.enrichmentProvenance).voice as string)
      : null,
  speakingRate:
    typeof record(m.enrichmentProvenance).speakingRate === 'number'
      ? (record(m.enrichmentProvenance).speakingRate as number)
      : null,
  license: m.license,
  attribution: m.attribution,
  rightsStatus: enrichmentRightsValid(m) ? 'OPERATOR_REVIEWED' : 'BLOCKED',
  restrictions: Array.isArray(record(m.enrichmentProvenance).restrictions)
    ? (record(m.enrichmentProvenance).restrictions as unknown[]).filter(
        (v): v is string => typeof v === 'string',
      )
    : [],
  suggestedTarget: {
    type: target.type === 'IMAGE' ? 'SENSE' : 'ENTRY',
    id: target.targetId,
  },
  reviewStatus: m.status,
  rank: 1,
  reasons: ['EXACT_TARGET_MATCH', 'MANAGED_MEDIA'],
});

@Injectable()
export class MediaAutoCoverage {
  constructor(
    private readonly repository: MediaAutoRepository,
    private readonly config: ConfigService<Environment, true>,
    private readonly publication: PublicationService,
    private readonly storage: StorageProvider,
  ) {}
  metadataReasons(
    m: MediaAsset | null,
    type: 'IMAGE' | 'AUDIO',
    id: string,
    headword: string,
  ): string[] {
    if (!m) return ['MEDIA_MISSING'];
    const reasons: string[] = [];
    if (m.type !== type) reasons.push('MEDIA_TYPE_MISMATCH');
    if (m.status !== 'APPROVED') reasons.push(`MEDIA_${m.status}`);
    if (m.status === 'ARCHIVED' && m.rejectionReason)
      reasons.push('MEDIA_REJECTED');
    if (!m.reviewedAt || !m.reviewedById) reasons.push('MEDIA_REVIEW_REQUIRED');
    if (!enrichmentRightsValid(m)) reasons.push('MEDIA_RIGHTS_INVALID');
    if (
      !enrichmentTargetValid(m, id) ||
      (type === 'AUDIO' && !enrichmentTextValid(m, headword))
    )
      reasons.push('MEDIA_TARGET_MISMATCH');
    const settings = this.config.get('MEDIA', { infer: true });
    if (!settings) reasons.push('STORAGE_NOT_CONFIGURED');
    if (
      m.storageProvider !== 's3' ||
      !/^vocastep-media\/verified\/[a-f0-9]{64}$/.test(m.storageKey ?? '') ||
      !/^[a-f0-9]{64}$/.test(m.sha256 ?? '') ||
      !m.byteSize ||
      !settings ||
      m.storageScope !== storageScope(settings)
    )
      reasons.push('MEDIA_NOT_MANAGED');
    if (
      !(
        type === 'IMAGE'
          ? ['image/png', 'image/jpeg', 'image/webp']
          : canonicalAudioTypes
      ).includes(m.mimeType ?? '')
    )
      reasons.push('MEDIA_MIME_UNSUPPORTED');
    if (type === 'AUDIO' && !/^en-(US|GB)$/i.test(m.locale ?? ''))
      reasons.push('MEDIA_LOCALE_MISMATCH');
    reasons.push(
      ...this.publication.mediaIssues(m, 'media', true).flatMap((e) => e.codes),
    );
    return [...new Set(reasons)];
  }
  async build(topicId: string, verifyStorage = false) {
    const topic = await this.repository.topic(topicId);
    if (!topic) enrichmentError('TARGET_NOT_FOUND', 404);
    if (topic.vocabulary.length > 2000)
      enrichmentError('AUTO_MEDIA_TOPIC_TOO_LARGE', 413);
    const entries = [
      ...new Set(topic.vocabulary.map((l) => l.vocabularySense.entryId)),
    ];
    const library = await this.repository.library(
      topic.vocabulary.map((l) => l.vocabularySenseId),
      entries,
    );
    const objects = new Map<string, string[]>();
    const assets = new Map<string, MediaAsset>();
    library.forEach((m) => assets.set(m.id, m));
    topic.vocabulary.forEach((l) => {
      const s = l.vocabularySense;
      if (s.imageMedia) assets.set(s.imageMedia.id, s.imageMedia);
      if (s.entry.pronunciationAudio)
        assets.set(s.entry.pronunciationAudio.id, s.entry.pronunciationAudio);
    });
    const list = verifyStorage ? [...assets.values()] : [];
    // Bound outbound HEAD concurrency. No provider generation, signed URLs or writes.
    let cursor = 0;
    await Promise.all(
      Array.from({ length: Math.min(8, list.length) }, async () => {
        for (;;) {
          const m = list[cursor++];
          if (!m) return;
          if (
            !this.config.get('MEDIA', { infer: true }) ||
            m.storageProvider !== 's3' ||
            !/^vocastep-media\/verified\/[a-f0-9]{64}$/.test(
              m.storageKey ?? '',
            ) ||
            m.storageScope !==
              storageScope(this.config.get('MEDIA', { infer: true }))
          ) {
            objects.set(m.id, ['STORAGE_UNVERIFIED']);
            continue;
          }
          try {
            const head = await this.storage.inspect(m.storageKey!);
            objects.set(
              m.id,
              !head
                ? ['STORAGE_OBJECT_MISSING']
                : head.size !== m.byteSize || head.mime !== m.mimeType
                  ? ['STORAGE_OBJECT_MISMATCH']
                  : [],
            );
          } catch {
            objects.set(m.id, ['STORAGE_UNAVAILABLE']);
          }
        }
      }),
    );
    const targets: AutoTarget[] = [],
      seen = new Set<string>();
    for (const link of topic.vocabulary) {
      const s = link.vocabularySense,
        e = s.entry;
      for (const type of ['IMAGE', 'AUDIO'] as const) {
        const id = type === 'IMAGE' ? s.id : e.id;
        if (seen.has(type + id)) continue;
        seen.add(type + id);
        const m = type === 'IMAGE' ? s.imageMedia : e.pronunciationAudio;
        const reasons = [
          ...this.metadataReasons(m, type, id, e.headword),
          ...(m && verifyStorage
            ? (objects.get(m.id) ?? ['STORAGE_UNVERIFIED'])
            : []),
        ];
        if (type === 'IMAGE' && m?.enrichmentProvenance) {
          const receipt = library.find(
            (candidate) => candidate.id === m.id,
          )?.enrichmentOperation;
          if (
            !imageContextValid(
              receipt?.input,
              e.headword,
              s.meaningVi,
              s.definitionEn,
            )
          )
            reasons.push('MEDIA_CONTEXT_STALE');
        }
        const eligibility: string[] = [];
        if (
          topic.status !== 'DRAFT' ||
          s.status === 'PUBLISHED' ||
          e.status === 'PUBLISHED'
        )
          eligibility.push('AUTO_MEDIA_PUBLISHED_TARGET');
        if (
          s.status === 'ARCHIVED' ||
          e.status === 'ARCHIVED' ||
          topic.status === 'ARCHIVED'
        )
          eligibility.push('TARGET_ARCHIVED');
        if (s.cefrLevel !== topic.cefrLevel)
          eligibility.push('CONTENT_LEVEL_MISMATCH');
        if (e.syntheticOnly) eligibility.push('SYNTHETIC_CONTENT');
        const target: AutoTarget = {
          type,
          targetId: id,
          entryId: e.id,
          senseId: type === 'IMAGE' ? s.id : null,
          headword: e.headword,
          meaningVi: type === 'IMAGE' ? s.meaningVi : null,
          query:
            type === 'IMAGE'
              ? `${e.headword.slice(0, 48)} ${s.meaningVi.slice(0, 32)} ${(s.definitionEn ?? '').slice(0, 32)} ${(s.partOfSpeech ?? '').slice(0, 12)} ${s.cefrLevel} ${topic.title.slice(0, 24)}`.slice(
                  0,
                  160,
                )
              : null,
          revision: targetRevision(topic, type, id),
          existingMediaId: m?.id ?? null,
          missing: reasons.length > 0,
          eligible: eligibility.length === 0,
          reasons: [...eligibility, ...new Set(reasons)],
          candidates: [],
        };
        if (!verifyStorage && m) target.reasons.push('STORAGE_NOT_CHECKED');
        target.candidates = library
          .filter((candidate) => {
            const p = record(candidate.enrichmentProvenance);
            const exact = candidate.enrichmentProvenance
              ? type === 'IMAGE'
                ? p.senseId === id
                : p.entryId === id
              : type === 'IMAGE'
                ? candidate.senseImages.some((x) => x.id === id)
                : candidate.pronunciationEntries.some((x) => x.id === id);
            return (
              exact &&
              (type !== 'IMAGE' ||
                !candidate.enrichmentProvenance ||
                imageContextValid(
                  candidate.enrichmentOperation?.input,
                  e.headword,
                  s.meaningVi,
                  s.definitionEn,
                )) &&
              !this.metadataReasons(candidate, type, id, e.headword).length &&
              !objects.get(candidate.id)?.length
            );
          })
          .slice(0, 10)
          .map((candidate, index) => ({
            ...candidateFor(candidate, target),
            rank: index + 1,
            restrictions: [
              ...candidateFor(candidate, target).restrictions,
              ...(verifyStorage ? [] : ['STORAGE_NOT_CHECKED']),
            ],
          }));
        targets.push(target);
      }
    }
    let playable = 0,
      learningReady = false;
    try {
      contentSnapshot(
        topic,
        this.publication,
        this.config.get('MEDIA', { infer: true })?.publicBaseUrl,
        this.config.get('NODE_ENV', { infer: true }),
      );
      // Existing gate is authoritative; storage evidence can only reduce readiness.
      const words = new Set<string>(),
        imageUrls = new Set<string>(),
        audioUrls = new Set<string>();
      const answers = topic.vocabulary.map(
        (l) => l.vocabularySense.entry.headword,
      );
      const gateway = this.config.get('MEDIA', { infer: true })?.publicBaseUrl;
      const mode = this.config.get('NODE_ENV', { infer: true });
      // Count the complete topic, independently of the engine's 20-question cap.
      for (const { vocabularySense: s } of topic.vocabulary) {
        const image = s.imageMedia,
          audio = s.entry.pronunciationAudio,
          word = normalizeAnswer(s.entry.headword);
        if (
          !image?.publicUrl ||
          !audio?.publicUrl ||
          words.has(word) ||
          imageUrls.has(image.publicUrl) ||
          audioUrls.has(audio.publicUrl)
        )
          continue;
        if (
          this.metadataReasons(image, 'IMAGE', s.id, s.entry.headword).length ||
          this.metadataReasons(audio, 'AUDIO', s.entryId, s.entry.headword)
            .length ||
          objects.get(image.id)?.length ||
          objects.get(audio.id)?.length
        )
          continue;
        if (
          !safeGameUrl(
            image.publicUrl,
            answers,
            gateway
              ? { asset: image, gatewayBaseUrl: gateway, mode }
              : undefined,
          ) ||
          !safeGameUrl(
            audio.publicUrl,
            answers,
            gateway
              ? { asset: audio, gatewayBaseUrl: gateway, mode }
              : undefined,
          )
        )
          continue;
        words.add(word);
        imageUrls.add(image.publicUrl);
        audioUrls.add(audio.publicUrl);
      }
      playable = words.size;
      learningReady = verifyStorage && playable >= 5;
    } catch {
      /* Readiness failure is data, never a fabricated playable count. */
    }
    const images = targets.filter((t) => t.type === 'IMAGE'),
      audios = targets.filter((t) => t.type === 'AUDIO');
    return {
      topicId,
      revision: digest([
        topic.updatedAt,
        targets.map((t) => t.revision),
        [...assets.values()]
          .sort((a, b) => a.id.localeCompare(b.id))
          .map((m) => [m.id, m.updatedAt, m.status, m.sha256]),
      ]),
      counts: {
        linkedSenses: topic.vocabulary.length,
        distinctEntries: entries.length,
        alreadyPlayable: playable,
        missingImage: images.filter((t) => t.missing).length,
        missingAudio: audios.filter((t) => t.missing).length,
        reusableImage: images.filter((t) => t.missing && t.candidates.length)
          .length,
        reusableAudio: audios.filter((t) => t.missing && t.candidates.length)
          .length,
        needsReview: targets.filter(
          (t) =>
            t.reasons.includes('MEDIA_DRAFT') ||
            t.reasons.includes('MEDIA_REVIEW_REQUIRED'),
        ).length,
        blocked: targets.filter((t) =>
          t.reasons.includes('MEDIA_RIGHTS_INVALID'),
        ).length,
        ineligible: targets.filter((t) => !t.eligible).length,
      },
      learningReady,
      metadataPlayable: playable,
      storageEvidence: verifyStorage
        ? 'OBJECT_METADATA_HEAD_ONLY'
        : 'DB_REFERENCE_ONLY_UNVERIFIED',
      items: targets,
    };
  }
}

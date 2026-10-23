import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import type { Environment } from '../config/environment';
import type {
  Prisma,
  MediaEnrichmentOperation,
} from '../generated/prisma/client';
import { MediaService } from '../media/media.service';
import { MediaStorageException } from '../media/media-error';
import { MediaEnrichmentRepository } from './media-enrichment.repository';
import { WikimediaProvider, type ImageCandidate } from './wikimedia.provider';
import {
  GoogleTtsProvider,
  pronunciationText,
  assertVoice,
} from './google-tts.provider';
import {
  MediaEnrichmentException,
  enrichmentError,
} from './media-enrichment.error';
import { plain, record, hasControls } from './provider-http';
import type {
  ImageSearchDto,
  ImageImportDto,
  TtsEstimateDto,
  TtsGenerateDto,
} from './media-enrichment.dto';

export const digest = (input: unknown) =>
  createHash('sha256').update(JSON.stringify(input)).digest('hex');
// A retry must not apply old attestations to changed attribution/rights metadata.
// Preview URLs and retrieval timestamps are deliberately not identity fields.
const imageFingerprint = (candidate: ImageCandidate) =>
  digest([
    candidate.providerSha1,
    candidate.originalAssetUrl,
    candidate.mime,
    candidate.licenseId,
    candidate.licenseUrl,
    candidate.title,
    candidate.creator,
    candidate.sourcePageUrl,
    candidate.attributionText,
    [...candidate.restrictions].sort(),
    candidate.providerRestrictions ?? '',
    candidate.rightsStatus,
    candidate.verificationStatus,
  ]);
// Fixed ordering prevents JSON property order from changing request identity.
const imageInput = (i: ImageImportDto) => ({
  senseId: i.senseId,
  candidateId: i.candidateId,
  provider: i.provider,
  confirmRights: i.confirmRights,
  verificationEvidence: i.verificationEvidence.trim(),
  altText: i.altText.trim(),
  acceptShareAlike: i.acceptShareAlike ?? false,
});
const ttsInput = (i: TtsEstimateDto) => ({
  entryId: i.entryId,
  locale: i.locale,
  voice: i.voice,
  speakingRate: i.speakingRate,
  format: i.format,
});
@Injectable()
export class MediaEnrichmentService {
  constructor(
    private readonly config: ConfigService<Environment, true>,
    private readonly repository: MediaEnrichmentRepository,
    private readonly images: WikimediaProvider,
    private readonly tts: GoogleTtsProvider,
    private readonly media: MediaService,
  ) {}
  private settings(kind?: 'IMAGE' | 'TTS') {
    const s = this.config.get('MEDIA_ENRICHMENT', { infer: true });

    if (!s?.enabled) enrichmentError('MEDIA_ENRICHMENT_DISABLED', 503);
    if (
      (kind === 'IMAGE' && !s.wikimediaEnabled) ||
      (kind === 'TTS' && !s.googleEnabled)
    ) {
      enrichmentError('PROVIDER_NOT_CONFIGURED', 503);
    }

    return s;
  }
  capabilities() {
    const s = this.config.get('MEDIA_ENRICHMENT', { infer: true });
    const enabled = !!s?.enabled,
      storage = !!this.config.get('MEDIA', { infer: true });
    return {
      enabled,
      storageConfigured: storage,
      providers: [
        {
          id: 'WIKIMEDIA',
          displayName: 'Wikimedia Commons',
          mode: enabled && s?.wikimediaEnabled ? 'live' : 'disabled',
          capabilities: ['IMAGE_SEARCH', 'IMAGE_IMPORT'],
          rightsStatus: 'PER_ASSET_REVIEW_REQUIRED',
          configured: !!s?.wikimediaEnabled,
        },
        {
          id: 'GOOGLE_TTS',
          displayName: 'Google Cloud Text-to-Speech',
          mode: enabled && s?.googleEnabled ? 'live' : 'disabled',
          capabilities: ['TTS_VOICES', 'TTS_ESTIMATE', 'TTS_GENERATE'],
          configured: !!s?.googleEnabled,
          rightsStatus: s?.googleEnabled
            ? 'OPERATOR_TERMS_REVIEWED'
            : 'NOT_CONFIGURED',
        },
      ],
      limits: s
        ? {
            dailyRequests: s.dailyRequests,
            dailyCharacters: s.dailyCharacters,
            maxTextCharacters: s.maxTextCharacters,
          }
        : null,
    };
  }
  private async sense(id: string) {
    const target = await this.repository.sense(id);
    if (
      !target ||
      target.status === 'ARCHIVED' ||
      target.entry.status === 'ARCHIVED'
    )
      enrichmentError('TARGET_NOT_FOUND', 404);
    return target;
  }
  private async entry(id: string) {
    const target = await this.repository.entry(id);
    if (!target || target.status === 'ARCHIVED')
      enrichmentError('TARGET_NOT_FOUND', 404);
    return target;
  }
  private readWindow = new Map<string, { until: number; count: number }>();
  private readRate(actor: string) {
    const s = this.settings();
    const now = Date.now();
    for (const [id, value] of this.readWindow)
      if (value.until <= now) this.readWindow.delete(id);
    const value = this.readWindow.get(actor) ?? {
      until: now + 60000,
      count: 0,
    };
    this.readWindow.set(actor, value);
    if (++value.count > s.ratePerMinute)
      enrichmentError('MEDIA_ENRICHMENT_RATE_LIMIT', 429);
  }
  async search(actor: string, input: ImageSearchDto) {
    const s = this.settings('IMAGE');
    this.readRate(actor);
    const sense = await this.sense(input.senseId);
    // English definition disambiguates; preserve Vietnamese meaning as visible context.
    const query = (
      input.query?.trim() ||
      `${sense.entry.headword} ${sense.definitionEn || sense.meaningVi}`
    ).slice(0, 160);
    if (!query || hasControls(query)) enrichmentError('INVALID_SEARCH_QUERY');
    const page = input.page ?? 1;
    return {
      provider: 'WIKIMEDIA',
      mode: 'live',
      query,
      page,
      limit: 5,
      candidates: await this.images.search(query, page, s.timeoutMs),
      senseContext: {
        senseId: sense.id,
        entryId: sense.entryId,
        headword: sense.entry.headword,
        meaningVi: sense.meaningVi,
        definitionEn: sense.definitionEn,
      },
      hasMoreUnknown: true,
    };
  }
  async voices(actor: string) {
    this.settings('TTS');
    this.readRate(actor);
    return {
      provider: 'GOOGLE_TTS',
      mode: 'live',
      voices: await this.tts.voices(),
      formats: ['MP3'],
      speakingRate: { min: 0.75, max: 1.25 },
    };
  }
  async estimate(actor: string, input: TtsEstimateDto) {
    const s = this.settings('TTS');
    this.readRate(actor);
    const entry = await this.entry(input.entryId),
      text = pronunciationText(entry.headword, s.maxTextCharacters);
    assertVoice({ ...input, text }, await this.tts.voices());
    return {
      provider: 'GOOGLE_TTS',
      mode: 'live',
      text,
      normalizedText: text,
      characters: [...text].length,
      reservedCharacters: [...text].length * 2,
      currency: null,
      amount: null,
      priceStatus: 'UNKNOWN',
      pricingReference: 'https://cloud.google.com/text-to-speech/pricing',
      budgetBasis: 'CHARACTERS',
      maximumSynthesisAttempts: 2,
      ...ttsInput(input),
    };
  }
  private async replay(actor: string, key: string, requestHash: string) {
    const previous = await this.repository.key(actor, key);
    if (!previous) return null;
    if (record(previous.input).requestHash !== requestHash)
      enrichmentError('IDEMPOTENCY_CONFLICT', 409);
    return this.operation(actor, previous.id);
  }
  private async failure(operation: MediaEnrichmentOperation, error: unknown) {
    const code =
      error instanceof MediaEnrichmentException
        ? error.code
        : 'MEDIA_ENRICHMENT_FAILED';
    // Unknown outcomes are retained and never implicitly issue a second synthesis.
    await this.repository.mark(
      operation.id,
      operation.kind === 'TTS' ? 'UNKNOWN' : 'FAILED',
      code,
    );
    throw error;
  }
  private async store(
    actor: string,
    operation: MediaEnrichmentOperation,
    bytes: Buffer,
    mime: string,
    metadata: {
      source: string;
      attribution: string;
      license: string;
      altText?: string;
      locale?: string;
      accent?: string;
    },
    provenance: Prisma.InputJsonObject,
  ) {
    await this.repository.mark(operation.id, 'STORING');
    const filename =
      mime === 'audio/mpeg'
        ? 'pronunciation.mp3'
        : mime === 'image/png'
          ? 'illustration.png'
          : mime === 'image/webp'
            ? 'illustration.webp'
            : 'illustration.jpg';
    const asset = await this.media.ingest(
      actor,
      {
        requestId: operation.uploadRequest,
        type: operation.kind === 'IMAGE' ? 'IMAGE' : 'AUDIO',
        filename,
        mimeType: mime,
        byteSize: bytes.length,
        sha256: digestBytes(bytes),
        ...metadata,
      },
      bytes,
      provenance,
    );
    await this.repository.complete(actor, operation.id, asset.id);
    return this.operation(actor, operation.id);
  }
  async importImage(actor: string, key: string, input: ImageImportDto) {
    const s = this.settings('IMAGE');
    this.media.limits();
    const requestHash = digest(imageInput(input)),
      replay = await this.replay(actor, key, requestHash);
    if (replay) return replay;
    const sense = await this.sense(input.senseId),
      context = digest([
        sense.entry.headword,
        sense.meaningVi,
        sense.definitionEn,
      ]);
    this.readRate(actor);
    const candidate = await this.images.candidate(
      input.candidateId,
      s.timeoutMs,
    );
    this.rights(candidate, input);
    const fingerprint = imageFingerprint(candidate);
    const inputHash = digest([
      'IMAGE',
      input.senseId,
      input.candidateId,
      input.provider,
      context,
      fingerprint,
      'commons-v1',
    ]);
    const { operation, fresh } = await this.repository.reserve(
      actor,
      key,
      inputHash,
      'IMAGE',
      { requestHash, ...imageInput(input), context, fingerprint },
      0,
      s,
    );
    if (!fresh) return this.operation(actor, operation.id);
    return this.performImage(
      actor,
      operation,
      input,
      candidate,
      sense.entryId,
      context,
    );
  }
  private async performImage(
    actor: string,
    operation: MediaEnrichmentOperation,
    input: ImageImportDto,
    candidate: ImageCandidate,
    entryId: string,
    context: string,
  ) {
    const s = this.settings('IMAGE');
    try {
      const bytes = await this.images.download(
        candidate,
        this.media.limits().imageBytes,
        s.timeoutMs,
      );
      const current = await this.sense(input.senseId);
      if (
        digest([
          current.entry.headword,
          current.meaningVi,
          current.definitionEn,
        ]) !== context
      )
        enrichmentError('TARGET_STALE', 409);
      const provenance: Prisma.InputJsonObject = {
        ...candidate,
        restrictions: candidate.restrictions,
        policyVersion: 'media-enrichment-v1',
        kind: 'IMAGE',
        senseId: input.senseId,
        entryId,
        operationId: operation.id,
        rightsVerified: true,
        verificationEvidence: input.verificationEvidence.trim(),
        verifiedBy: actor,
        verifiedAt: new Date().toISOString(),
        acceptShareAlike: !!input.acceptShareAlike,
      };
      return await this.store(
        actor,
        operation,
        bytes,
        candidate.mime,
        {
          source: 'Wikimedia Commons',
          attribution: plain(candidate.attributionText, 500),
          license: candidate.licenseId,
          altText: input.altText.trim(),
        },
        provenance,
      );
    } catch (e) {
      return this.failure(operation, e);
    }
  }
  private rights(c: ImageCandidate, i: ImageImportDto) {
    if (
      c.rightsStatus === 'BLOCKED' ||
      !i.confirmRights ||
      i.verificationEvidence.trim().length < 10 ||
      !i.altText.trim()
    )
      enrichmentError('IMAGE_RIGHTS_BLOCKED', 409);
    if (c.restrictions.includes('SHARE_ALIKE') && !i.acceptShareAlike)
      enrichmentError('SHARE_ALIKE_CONFIRMATION_REQUIRED', 409);
    if (c.attributionText.length > 500)
      enrichmentError('IMAGE_ATTRIBUTION_TOO_LONG', 409);
  }
  async generate(actor: string, key: string, input: TtsGenerateDto) {
    const s = this.settings('TTS');
    if (input.confirmRights !== true)
      enrichmentError('TTS_RIGHTS_REQUIRED', 409);
    this.media.limits();
    const requestHash = digest({
      ...ttsInput(input),
      confirmRights: input.confirmRights,
    });
    const replay = await this.replay(actor, key, requestHash);
    if (replay) return replay;
    const entry = await this.entry(input.entryId),
      text = pronunciationText(entry.headword, s.maxTextCharacters);
    const inputHash = digest([
      'TTS',
      ttsInput(input),
      text,
      'google-standard-v1',
    ]);
    const { operation, fresh } = await this.repository.reserve(
      actor,
      key,
      inputHash,
      'TTS',
      { requestHash, ...ttsInput(input), text },
      [...text].length * 2,
      s,
    );
    if (!fresh) return this.operation(actor, operation.id);
    try {
      const bytes = await this.tts.synthesize(
        { ...input, text },
        this.media.limits().audioBytes,
      );
      const current = await this.entry(input.entryId);
      if (pronunciationText(current.headword, s.maxTextCharacters) !== text)
        enrichmentError('TARGET_STALE', 409);
      const license = 'Google Cloud TTS — operator-reviewed terms';
      return await this.store(
        actor,
        operation,
        bytes,
        'audio/mpeg',
        {
          source: 'Google Cloud Text-to-Speech',
          attribution: `Generated by Google Cloud Text-to-Speech (${input.voice})`,
          license,
          locale: input.locale,
          accent: input.locale === 'en-US' ? 'American' : 'British',
        },
        {
          policyVersion: 'media-enrichment-v1',
          kind: 'TTS',
          provider: 'GOOGLE_TTS',
          model: 'Standard',
          voice: input.voice,
          locale: input.locale,
          speakingRate: input.speakingRate,
          format: input.format,
          entryId: input.entryId,
          text,
          operationId: operation.id,
          rightsVerified: true,
          licenseId: license,
          attributionText: `Generated by Google Cloud Text-to-Speech (${input.voice})`,
          termsReference: s.termsReference,
          termsReviewedAt: s.termsReviewedAt,
          verifiedBy: actor,
          verifiedAt: new Date().toISOString(),
        },
      );
    } catch (e) {
      return this.failure(operation, e);
    }
  }
  async operation(actor: string, id: string) {
    this.settings();
    const operation = await this.repository.get(actor, id);
    if (!operation) enrichmentError('OPERATION_NOT_FOUND', 404);
    return {
      id: operation.id,
      kind: operation.kind,
      status:
        operation.status === 'RUNNING' && operation.expiresAt <= new Date()
          ? 'UNKNOWN'
          : operation.status,
      errorCode: operation.errorCode,
      media: operation.media,
      createdAt: operation.createdAt,
      updatedAt: operation.updatedAt,
      recovery:
        operation.kind === 'TTS'
          ? 'FINALIZE_EXISTING_BYTES_ONLY'
          : 'FINALIZE_OR_RETRY_SAME_SOURCE',
      reservedCharacters: operation.characters,
    };
  }
  async retry(actor: string, id: string) {
    this.settings();
    const operation = await this.repository.get(actor, id);
    if (!operation) enrichmentError('OPERATION_NOT_FOUND', 404);
    if (operation.status === 'SUCCEEDED') return this.operation(actor, id);
    if (operation.status === 'RUNNING' && operation.expiresAt > new Date())
      enrichmentError('OPERATION_RUNNING', 409);
    let asset;
    try {
      asset = await this.media.recoverIngest(actor, operation.uploadRequest);
    } catch (e) {
      if (!(
        operation.kind === 'IMAGE' &&
        operation.status === 'FAILED' &&
        e instanceof MediaStorageException &&
        [
          'UPLOAD_MISSING_OBJECT',
          'UPLOAD_EXPIRED',
          'UPLOAD_INVALID_INTENT',
        ].includes(e.code)
      ))
        throw e;
    }
    if (!asset && operation.kind === 'IMAGE' && operation.status === 'FAILED') {
      const s = this.settings('IMAGE');
      this.readRate(actor);
      const input = operation.input as unknown as ImageImportDto;
      const saved = record(operation.input),
        sense = await this.sense(input.senseId);
      const context = digest([
        sense.entry.headword,
        sense.meaningVi,
        sense.definitionEn,
      ]);
      if (saved.context !== context) enrichmentError('TARGET_STALE', 409);
      const candidate = await this.images.candidate(
        input.candidateId,
        s.timeoutMs,
      );
      this.rights(candidate, input);
      if (saved.fingerprint !== imageFingerprint(candidate))
        enrichmentError('SOURCE_VERSION_CHANGED', 409);
      // Cancel any failed old intent first: a late PUT must never be finalized as a second asset.
      await this.media.abandonIngest(actor, operation.uploadRequest);
      const claimed = await this.repository.claimImageRetry(actor, id, s);
      return this.performImage(
        actor,
        claimed,
        input,
        candidate,
        sense.entryId,
        context,
      );
    }
    if (!asset) enrichmentError('OPERATION_OUTCOME_UNKNOWN', 409);
    await this.repository.complete(actor, id, asset.id);
    return this.operation(actor, id);
  }
}
const digestBytes = (bytes: Buffer) =>
  createHash('sha256').update(bytes).digest('hex');

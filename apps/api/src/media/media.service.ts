import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import { extname } from 'node:path';
import type { Environment } from '../config/environment';
import type { MediaSettings } from '../config/media-settings';
import type { MediaUploadIntent, Prisma } from '../generated/prisma/client';
import type { UploadIntentDto } from './media.dto';
import { MediaRepository } from './media.repository';
import { StorageProvider } from './storage.provider';
import { mediaError } from './media-error';
import { audioTypes, canonicalAudioMime } from './audio-formats';
import { m4aIssue } from './m4a-audio';
export { audioTypes } from './audio-formats';

export const imageTypes = ['image/png', 'image/jpeg', 'image/webp'];
const extensions: Record<string, readonly string[]> = {
  'image/png': ['png'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/webp': ['webp'],
  'audio/mpeg': ['mp3'],
  'audio/wav': ['wav'],
  'audio/ogg': ['ogg'],
  'audio/mp4': ['m4a'],
};
export const storageScope = (s: MediaSettings) =>
  createHash('sha256')
    .update(JSON.stringify([s.endpoint, s.region, s.bucket]))
    .digest('hex');
export function matchesSignature(b: Buffer, mime: string): boolean {
  if (mime === 'audio/mp4') return m4aIssue(b) === null;
  if (mime === 'image/png')
    return (
      b.length >= 8 &&
      b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    );
  if (mime === 'image/jpeg')
    return b.length >= 4 && b[0] === 255 && b[1] === 216 && b[2] === 255;
  if (mime === 'image/webp')
    return (
      b.length >= 12 &&
      b.toString('ascii', 0, 4) === 'RIFF' &&
      b.toString('ascii', 8, 12) === 'WEBP'
    );
  if (mime === 'audio/wav')
    return (
      b.length >= 12 &&
      b.toString('ascii', 0, 4) === 'RIFF' &&
      b.toString('ascii', 8, 12) === 'WAVE'
    );
  if (mime === 'audio/ogg')
    return b.length >= 4 && b.toString('ascii', 0, 4) === 'OggS';
  return (
    mime === 'audio/mpeg' &&
    b.length >= 3 &&
    (b.toString('ascii', 0, 3) === 'ID3' ||
      (b[0] === 255 &&
        (b[1] & 0xe0) === 0xe0 &&
        (b[1] & 6) !== 0 &&
        (b[2] & 0xf0) !== 0xf0))
  );
}
function assertContent(bytes: Buffer, mime: string): void {
  if (mime === 'audio/mp4') {
    const issue = m4aIssue(bytes);
    if (issue)
      mediaError(issue, issue === 'UPLOAD_INVALID_AUDIO_CONTENT' ? 400 : 415);
  } else if (!matchesSignature(bytes, mime))
    mediaError('UPLOAD_METADATA_MISMATCH');
}
function metadata(input: UploadIntentDto) {
  return {
    source: input.source.trim(),
    attribution: input.attribution.trim(),
    license: input.license.trim(),
    altText: input.altText?.trim() ?? null,
    locale: input.locale?.trim() ?? null,
    accent: input.accent?.trim() ?? null,
  };
}
@Injectable()
export class MediaService {
  constructor(
    private readonly config: ConfigService<Environment, true>,
    private readonly repository: MediaRepository,
    private readonly storage: StorageProvider,
  ) {}
  private settings() {
    const s = this.config.get('MEDIA', { infer: true });
    if (!s) mediaError('STORAGE_NOT_CONFIGURED', 503);
    return s;
  }
  limits() {
    const s = this.settings();
    return {
      imageBytes: s.imageBytes,
      audioBytes: s.audioBytes,
      imageTypes,
      audioTypes,
    };
  }
  private scope(value: { storageScope: string }) {
    if (value.storageScope !== storageScope(this.settings()))
      mediaError('UPLOAD_CONFLICT', 409);
  }
  private async owned(id: string, actor: string) {
    this.settings();
    const i = await this.repository.intent(id, actor);
    if (!i) mediaError('UPLOAD_INVALID_INTENT', 404);
    this.scope(i);
    return i;
  }
  private active(i: MediaUploadIntent) {
    if (i.cancelledAt) mediaError('UPLOAD_INVALID_INTENT', 404);
    if (i.expiresAt <= new Date()) mediaError('UPLOAD_EXPIRED', 410);
  }
  async create(
    actor: string,
    input: UploadIntentDto,
    provenance?: Prisma.InputJsonObject,
  ) {
    const s = this.settings();
    const mimeType = canonicalAudioMime(input.mimeType);
    if (
      input.filename
        .split('')
        .some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
    )
      mediaError('UPLOAD_METADATA_MISMATCH');
    if (!(input.type === 'IMAGE' ? imageTypes : audioTypes).includes(mimeType))
      mediaError('UPLOAD_UNSUPPORTED_TYPE', 415);
    if (
      !extensions[mimeType]?.includes(
        extname(input.filename).slice(1).toLowerCase(),
      )
    )
      mediaError('UPLOAD_UNSUPPORTED_TYPE', 415);
    if (
      !Number.isSafeInteger(input.byteSize) ||
      input.byteSize < 1 ||
      input.byteSize > (input.type === 'IMAGE' ? s.imageBytes : s.audioBytes)
    )
      mediaError('UPLOAD_SIZE_EXCEEDED', 413);
    const fields = {
      ...metadata(input),
      ...(provenance
        ? { enrichmentProvenance: JSON.stringify(provenance) }
        : {}),
    };
    if (
      !fields.source ||
      !fields.attribution ||
      !fields.license ||
      (input.type === 'IMAGE' && !fields.altText) ||
      (input.type === 'AUDIO' && (!fields.locale || !fields.accent))
    )
      mediaError('UPLOAD_METADATA_MISMATCH');
    const i = await this.repository.create({
      createdById: actor,
      requestId: input.requestId,
      assetId: randomBytes(15).toString('hex'),
      pendingKey: `vocastep-media/pending/${randomBytes(32).toString('hex')}`,
      verifiedKey: `vocastep-media/verified/${randomBytes(32).toString('hex')}`,
      storageScope: storageScope(s),
      type: input.type,
      mimeType,
      byteSize: input.byteSize,
      sha256: input.sha256,
      metadata: fields,
      expiresAt: new Date(Date.now() + s.uploadSeconds * 1000),
    });
    this.scope(i);
    if (
      i.type !== input.type ||
      i.mimeType !== mimeType ||
      i.byteSize !== input.byteSize ||
      i.sha256 !== input.sha256 ||
      Object.entries(fields).some(
        ([key, value]) =>
          !i.metadata ||
          typeof i.metadata !== 'object' ||
          Array.isArray(i.metadata) ||
          i.metadata[key] !== value,
      )
    )
      mediaError('UPLOAD_CONFLICT', 409);
    if (i.finalizedAt) mediaError('UPLOAD_CONFLICT', 409);
    this.active(i);
    const seconds = Math.max(
      1,
      Math.floor((i.expiresAt.getTime() - Date.now()) / 1000),
    );
    return {
      id: i.id,
      expiresAt: i.expiresAt,
      ...(await this.storage.upload(
        i.pendingKey,
        i.mimeType,
        i.byteSize,
        i.sha256,
        seconds,
      )),
    };
  }
  private async verified(
    key: string,
    i: Pick<MediaUploadIntent, 'byteSize' | 'mimeType' | 'sha256'>,
  ) {
    const head = await this.storage.inspect(key);
    if (!head) return null;
    if (head.size !== i.byteSize || head.mime !== i.mimeType)
      mediaError('UPLOAD_METADATA_MISMATCH');
    const data = await this.storage.read(key, i.byteSize);
    if (
      data.length !== i.byteSize ||
      createHash('sha256').update(data).digest('hex') !== i.sha256
    )
      mediaError('UPLOAD_METADATA_MISMATCH');
    assertContent(data, i.mimeType);
    return data;
  }
  async finalize(actor: string, id: string) {
    const i = await this.owned(id, actor);
    if (i.finalizedAt) {
      const m = await this.repository.media(i.assetId);
      if (!m) mediaError('UPLOAD_CONFLICT', 409);
      return m;
    }
    this.active(i);
    if (!(await this.verified(i.verifiedKey, i))) {
      const data = await this.verified(i.pendingKey, i);
      if (!data) mediaError('UPLOAD_MISSING_OBJECT', 409);
      await this.storage.seal(i.verifiedKey, data, i.mimeType);
      if (!(await this.verified(i.verifiedKey, i)))
        mediaError('UPLOAD_MISSING_OBJECT', 409);
    }
    const { enrichmentProvenance, ...m } = i.metadata as ReturnType<
      typeof metadata
    > & { enrichmentProvenance?: string };
    try {
      return await this.repository.finalize(id, actor, new Date(), {
        id: i.assetId,
        type: i.type,
        status: 'DRAFT',
        storageProvider: 's3',
        storageScope: i.storageScope,
        storageKey: i.verifiedKey,
        mimeType: i.mimeType,
        byteSize: i.byteSize,
        sha256: i.sha256,
        publicUrl: null,
        ...m,
        ...(enrichmentProvenance
          ? {
              enrichmentProvenance: JSON.parse(
                enrichmentProvenance,
              ) as Prisma.InputJsonObject,
            }
          : {}),
      });
    } catch (error) {
      // A concurrent cancellation can win after the object is sealed. Never
      // delete a finalized object; exact-key cleanup can be retried after crashes.
      const current = await this.repository.intent(id, actor);
      if (current?.cancelledAt && !current.finalizedAt)
        await this.storage.remove(i.verifiedKey);
      throw error;
    }
  }
  /** Internal only: same intent, scope, MIME/size/SHA/signature and immutable seal. */
  async ingest(
    actor: string,
    input: UploadIntentDto,
    bytes: Buffer,
    provenance: Prisma.InputJsonObject,
  ) {
    if (
      bytes.length !== input.byteSize ||
      createHash('sha256').update(bytes).digest('hex') !== input.sha256
    )
      mediaError('UPLOAD_METADATA_MISMATCH');
    assertContent(bytes, canonicalAudioMime(input.mimeType));
    const previous = await this.repository.byRequest(actor, input.requestId);
    if (previous?.finalizedAt) return this.finalize(actor, previous.id);
    const ticket = await this.create(actor, input, provenance);
    const intent = await this.owned(ticket.id, actor);
    await this.storage.stage(
      intent.pendingKey,
      bytes,
      intent.mimeType,
      intent.sha256,
    );
    return this.finalize(actor, intent.id);
  }
  /** Recovery never calls a billable provider. Missing bytes cannot be regenerated implicitly. */
  async recoverIngest(actor: string, requestId: string) {
    const intent = await this.repository.byRequest(actor, requestId);
    if (!intent) return null;
    return this.finalize(actor, intent.id);
  }
  async abandonIngest(actor: string, requestId: string) {
    const intent = await this.repository.byRequest(actor, requestId);
    if (intent) await this.cancel(actor, intent.id);
  }
  async cancel(actor: string, id: string) {
    await this.owned(id, actor);
    const i = await this.repository.cancel(id, actor);
    await this.storage.remove(i.pendingKey);
    await this.storage.remove(i.verifiedKey);
    return null;
  }
  async outstanding(actor: string) {
    this.settings();
    return (await this.repository.outstanding(actor)).map((i) => ({
      id: i.id,
      expiresAt: i.expiresAt,
      cancelled: !!i.cancelledAt,
    }));
  }
  async preview(id: string) {
    const m = await this.repository.media(id);
    if (!m || m.storageProvider !== 's3' || !m.storageKey)
      throw new NotFoundException();
    this.scope({ storageScope: m.storageScope ?? '' });
    return { url: await this.storage.download(m.storageKey) };
  }
  /** Verify managed bytes before review, outside the editorial DB transaction. */
  async assertReviewable(id: string) {
    const m = await this.repository.media(id);
    if (!m) throw new NotFoundException();
    if (!m.storageProvider) return;
    if (
      m.storageProvider !== 's3' ||
      !m.storageKey ||
      !m.byteSize ||
      !m.mimeType ||
      !m.sha256
    )
      mediaError('UPLOAD_METADATA_MISMATCH');
    this.scope({ storageScope: m.storageScope ?? '' });
    if (
      !(await this.verified(m.storageKey, {
        byteSize: m.byteSize,
        mimeType: m.mimeType,
        sha256: m.sha256,
      }))
    )
      mediaError('UPLOAD_MISSING_OBJECT', 409);
  }
  async publicDownload(id: string) {
    const m = await this.repository.media(id);
    if (
      !m ||
      m.status !== 'APPROVED' ||
      !m.reviewedAt ||
      !m.reviewedById ||
      m.storageProvider !== 's3' ||
      !m.storageKey
    )
      throw new NotFoundException();
    this.scope({ storageScope: m.storageScope ?? '' });
    if (!m.byteSize || !m.mimeType) throw new NotFoundException();
    return {
      data: await this.storage.read(m.storageKey, m.byteSize),
      mimeType: m.mimeType,
    };
  }
}

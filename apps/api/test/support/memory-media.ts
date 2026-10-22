import { randomBytes } from 'node:crypto';
import type {
  MediaAsset,
  MediaUploadIntent,
  Prisma,
} from '../../src/generated/prisma/client';
import { MediaRepository } from '../../src/media/media.repository';
import { mediaError } from '../../src/media/media-error';
import { StorageProvider, ownedKey } from '../../src/media/storage.provider';

// Offline-only persistence/storage doubles. No network and no real credentials.
export class MemoryMediaRepository extends MediaRepository {
  intents = new Map<string, MediaUploadIntent>();
  assets = new Map<string, MediaAsset>();
  byRequest(actor: string, requestId: string) {
    return Promise.resolve(
      [...this.intents.values()].find(
        (i) => i.createdById === actor && i.requestId === requestId,
      ) ?? null,
    );
  }
  create(
    data: Prisma.MediaUploadIntentUncheckedCreateInput,
  ): Promise<MediaUploadIntent> {
    const previous = [...this.intents.values()].find(
      (i) =>
        i.createdById === data.createdById && i.requestId === data.requestId,
    );
    if (previous) return Promise.resolve(previous);
    if (
      [...this.intents.values()].filter(
        (i) =>
          i.createdById === data.createdById &&
          !i.finalizedAt &&
          !i.cancelledAt &&
          i.expiresAt > new Date(),
      ).length >= 10
    )
      mediaError('UPLOAD_QUOTA_EXCEEDED', 429);
    const i: MediaUploadIntent = {
      ...data,
      id: randomBytes(12).toString('hex'),
      metadata: data.metadata as Prisma.JsonObject,
      expiresAt: new Date(data.expiresAt),
      createdAt: new Date(),
      finalizedAt: null,
      cancelledAt: null,
    };
    this.intents.set(i.id, i);
    return Promise.resolve(i);
  }
  intent(id: string, actor: string) {
    const i = this.intents.get(id);
    return Promise.resolve(i?.createdById === actor ? i : null);
  }
  media(id: string) {
    return Promise.resolve(this.assets.get(id) ?? null);
  }
  async finalize(
    id: string,
    actor: string,
    now: Date,
    data: Prisma.MediaAssetUncheckedCreateInput,
  ) {
    const i = await this.intent(id, actor);
    if (!i) mediaError('UPLOAD_INVALID_INTENT', 404);
    const existing = this.assets.get(i.assetId);
    if (i.finalizedAt && existing) return existing;
    if (i.cancelledAt) mediaError('UPLOAD_INVALID_INTENT', 404);
    if (i.expiresAt <= now) mediaError('UPLOAD_EXPIRED', 410);
    const m: MediaAsset = {
      id: i.assetId,
      status: 'DRAFT',
      publicUrl: null,
      storageKey: i.verifiedKey,
      mimeType: i.mimeType,
      storageProvider: 's3',
      storageScope: i.storageScope,
      byteSize: i.byteSize,
      sha256: i.sha256,
      source: null,
      attribution: null,
      license: null,
      altText: null,
      locale: null,
      accent: null,
      reviewedAt: null,
      reviewedById: null,
      rejectionReason: null,
      createdAt: now,
      updatedAt: now,
      ...data,
    } as MediaAsset;
    this.assets.set(m.id, m);
    i.finalizedAt = now;
    return m;
  }
  async cancel(id: string, actor: string) {
    const i = await this.intent(id, actor);
    if (!i) mediaError('UPLOAD_INVALID_INTENT', 404);
    if (i.finalizedAt) mediaError('UPLOAD_CONFLICT', 409);
    i.cancelledAt ??= new Date();
    return i;
  }
  outstanding(actor: string) {
    return Promise.resolve(
      [...this.intents.values()].filter(
        (i) => i.createdById === actor && !i.finalizedAt,
      ),
    );
  }
}
export class FakeStorageProvider extends StorageProvider {
  objects = new Map<string, { data: Buffer; mime: string }>();
  fail = false;
  stage(key: string, bytes: Buffer, mime: string) {
    this.check(key);
    if (!this.objects.has(key))
      this.objects.set(key, { data: Buffer.from(bytes), mime });
    return Promise.resolve();
  }
  signed: {
    key: string;
    mime: string;
    bytes: number;
    checksum: string;
    seconds: number;
  }[] = [];
  private check(key: string) {
    ownedKey(key);
    if (this.fail) mediaError('STORAGE_PROVIDER_FAILURE', 503);
  }
  upload(
    key: string,
    mime: string,
    bytes: number,
    checksum: string,
    seconds: number,
  ) {
    this.check(key);
    this.signed.push({ key, mime, bytes, checksum, seconds });
    return Promise.resolve({
      url: 'https://storage.example.invalid/temporary?signature=fixture',
      headers: { 'Content-Type': mime },
    });
  }
  inspect(key: string) {
    this.check(key);
    const o = this.objects.get(key);
    return Promise.resolve(o ? { size: o.data.length, mime: o.mime } : null);
  }
  read(key: string, maximum: number) {
    this.check(key);
    const o = this.objects.get(key);
    if (!o || o.data.length > maximum) mediaError('UPLOAD_METADATA_MISMATCH');
    return Promise.resolve(o.data);
  }
  seal(key: string, data: Buffer, mime: string) {
    this.check(key);
    if (!this.objects.has(key))
      this.objects.set(key, { data: Buffer.from(data), mime });
    return Promise.resolve();
  }
  download(key: string) {
    this.check(key);
    return Promise.resolve(
      'https://storage.example.invalid/private?signature=fixture',
    );
  }
  remove(key: string) {
    this.check(key);
    this.objects.delete(key);
    return Promise.resolve();
  }
}

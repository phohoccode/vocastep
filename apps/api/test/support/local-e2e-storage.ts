import { appendFileSync } from 'node:fs';
import {
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  mediaS3Client,
  ownedKey,
  StorageProvider,
} from '../../src/media/storage.provider';
import type { MediaSettings } from '../../src/config/media-settings';
import { mediaError } from '../../src/media/media-error';

export function isolatedObjectKey(prefix: string, run: string, key: string) {
  if (
    !/^vocastep-smoke\/(?:[a-z0-9-]{1,40}\/)?$/.test(prefix) ||
    !/^\d{8}-[a-f0-9]{12}$/.test(run)
  )
    throw new Error('Invalid isolated namespace.');
  ownedKey(key);
  return `${prefix}${run}/${key}`;
}

/** Test-launcher-only adapter. Real S3 operations, bounded to one run namespace.
 * Domain keys keep the production shape; the ledger records actual SDK keys.
 * Never registered by AppModule or used on the shared development database. */
export class LocalE2eStorage extends StorageProvider {
  private readonly client;
  constructor(
    private readonly settings: MediaSettings,
    private readonly prefix: string,
    private readonly run: string,
    private readonly ledger: string,
  ) {
    super();
    this.client = mediaS3Client(settings);
  }
  private key(key: string, operation: string) {
    const actual = isolatedObjectKey(this.prefix, this.run, key);
    appendFileSync(
      this.ledger,
      JSON.stringify({
        at: new Date().toISOString(),
        operation,
        applicationKey: key,
        objectKey: actual,
      }) + '\n',
      { mode: 0o600 },
    );
    return actual;
  }
  async upload(
    key: string,
    mime: string,
    bytes: number,
    checksum: string,
    seconds: number,
  ) {
    if (!key.startsWith('vocastep-media/pending/'))
      mediaError('UPLOAD_INVALID_INTENT');
    const command = new PutObjectCommand({
      Bucket: this.settings.bucket,
      Key: this.key(key, 'SIGNED_PUT_RESERVED'),
      ContentType: mime,
      ContentLength: bytes,
      Metadata: { sha256: checksum },
    });
    return {
      url: await getSignedUrl(this.client, command, {
        expiresIn: seconds,
        signableHeaders: new Set(['content-type', 'content-length']),
        unhoistableHeaders: new Set(['x-amz-meta-sha256']),
      }),
      headers: { 'Content-Type': mime, 'x-amz-meta-sha256': checksum },
    };
  }
  async inspect(key: string) {
    try {
      const r = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.settings.bucket,
          Key: this.key(key, 'HEAD_REQUESTED'),
        }),
      );
      this.key(key, 'HEAD_CONFIRMED');
      return {
        size: r.ContentLength ?? 0,
        mime: r.ContentType ?? '',
        etag: r.ETag,
      };
    } catch (e) {
      if (
        e &&
        typeof e === 'object' &&
        '$metadata' in e &&
        (e.$metadata as { httpStatusCode?: number }).httpStatusCode === 404
      )
        return null;
      mediaError('STORAGE_PROVIDER_FAILURE', 503);
    }
  }
  async stage(key: string, data: Buffer, mime: string, checksum: string) {
    if (!key.startsWith('vocastep-media/pending/'))
      mediaError('UPLOAD_INVALID_INTENT');
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.settings.bucket,
          Key: this.key(key, 'SERVER_STAGE_REQUESTED'),
          Body: data,
          ContentType: mime,
          ContentLength: data.length,
          Metadata: { sha256: checksum },
          IfNoneMatch: '*',
        }),
      );
      this.key(key, 'SERVER_STAGE_CONFIRMED');
    } catch (e) {
      if (
        e &&
        typeof e === 'object' &&
        '$metadata' in e &&
        (e.$metadata as { httpStatusCode?: number }).httpStatusCode === 412
      )
        return;
      mediaError('STORAGE_PROVIDER_FAILURE', 503);
    }
  }
  async read(key: string, maximum: number) {
    const r = await this.client.send(
      new GetObjectCommand({
        Bucket: this.settings.bucket,
        Key: this.key(key, 'GET_REQUESTED'),
      }),
    );
    if (!r.Body || !r.ContentLength || r.ContentLength > maximum) {
      if (r.Body && 'destroy' in r.Body && typeof r.Body.destroy === 'function')
        r.Body.destroy();
      mediaError('UPLOAD_METADATA_MISMATCH');
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of r.Body as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > maximum) mediaError('UPLOAD_METADATA_MISMATCH');
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }
  async seal(key: string, data: Buffer, mime: string) {
    if (!key.startsWith('vocastep-media/verified/'))
      mediaError('UPLOAD_INVALID_INTENT');
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.settings.bucket,
          Key: this.key(key, 'CONDITIONAL_SEAL_REQUESTED'),
          Body: data,
          ContentType: mime,
          IfNoneMatch: '*',
        }),
      );
      this.key(key, 'SEAL_CONFIRMED');
    } catch (e) {
      if (
        e &&
        typeof e === 'object' &&
        '$metadata' in e &&
        (e.$metadata as { httpStatusCode?: number }).httpStatusCode === 412
      )
        return;
      mediaError('STORAGE_PROVIDER_FAILURE', 503);
    }
  }
  download(key: string) {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.settings.bucket,
        Key: this.key(key, 'SIGNED_PRIVATE_GET'),
        ResponseContentDisposition: 'inline',
        ResponseCacheControl: 'private, no-store',
      }),
      { expiresIn: 60 },
    );
  }
  async remove(key: string) {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.settings.bucket,
        Key: this.key(key, 'DELETE_EXACT_REQUESTED'),
      }),
    );
    this.key(key, 'DELETE_CONFIRMED');
  }
  onModuleDestroy() {
    this.client.destroy();
  }
}

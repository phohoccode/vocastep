import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Environment } from '../config/environment';
import { mediaError, MediaStorageException } from './media-error';
import type { MediaSettings } from '../config/media-settings';

export function mediaS3Client(settings: MediaSettings) {
  return new S3Client({
    endpoint: settings.endpoint,
    region: settings.region,
    forcePathStyle: true,
    credentials: {
      accessKeyId: settings.accessKeyId,
      secretAccessKey: settings.secretAccessKey,
    },
    maxAttempts: 2,
    requestHandler: { connectionTimeout: 3000, requestTimeout: 15000 },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
}

export interface StoredObject {
  size: number;
  mime: string;
  etag?: string;
}
export abstract class StorageProvider {
  abstract upload(
    key: string,
    mime: string,
    bytes: number,
    checksum: string,
    seconds: number,
  ): Promise<{ url: string; headers: Record<string, string> }>;
  abstract inspect(key: string): Promise<StoredObject | null>;
  abstract read(key: string, maximum: number): Promise<Buffer>;
  abstract seal(key: string, data: Buffer, mime: string): Promise<void>;
  abstract download(key: string): Promise<string>;
  abstract remove(key: string): Promise<void>;
}
export function ownedKey(key: string): void {
  if (!/^vocastep-media\/(pending|verified)\/[a-f0-9]{64}$/.test(key))
    mediaError('UPLOAD_INVALID_INTENT', 404);
}
@Injectable()
export class S3StorageProvider
  extends StorageProvider
  implements OnModuleDestroy
{
  private client?: S3Client;
  constructor(private readonly config: ConfigService<Environment, true>) {
    super();
  }
  private settings() {
    const settings = this.config.get('MEDIA', { infer: true });
    if (!settings) mediaError('STORAGE_NOT_CONFIGURED', 503);
    return settings;
  }
  private s3() {
    const settings = this.settings();
    return (this.client ??= mediaS3Client(settings));
  }
  private async safe<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (error instanceof MediaStorageException) throw error;
      mediaError('STORAGE_PROVIDER_FAILURE', 503);
    }
  }
  upload(
    key: string,
    mime: string,
    bytes: number,
    checksum: string,
    seconds: number,
  ) {
    ownedKey(key);
    if (!key.includes('/pending/')) mediaError('UPLOAD_INVALID_INTENT');
    return this.safe(async () => ({
      url: await getSignedUrl(
        this.s3(),
        new PutObjectCommand({
          Bucket: this.settings().bucket,
          Key: key,
          ContentType: mime,
          ContentLength: bytes,
          Metadata: { sha256: checksum },
        }),
        {
          expiresIn: seconds,
          signableHeaders: new Set(['content-type', 'content-length']),
          unhoistableHeaders: new Set(['x-amz-meta-sha256']),
        },
      ),
      headers: {
        'Content-Type': mime,
        'x-amz-meta-sha256': checksum,
      },
    }));
  }
  inspect(key: string) {
    ownedKey(key);
    return this.safe(async () => {
      try {
        const r = await this.s3().send(
          new HeadObjectCommand({ Bucket: this.settings().bucket, Key: key }),
        );
        return {
          size: r.ContentLength ?? 0,
          mime: r.ContentType ?? '',
          etag: r.ETag,
        };
      } catch (e) {
        if (
          typeof e === 'object' &&
          e &&
          '$metadata' in e &&
          (e.$metadata as { httpStatusCode?: number }).httpStatusCode === 404
        )
          return null;
        throw e;
      }
    });
  }
  read(key: string, maximum: number) {
    ownedKey(key);
    return this.safe(async () => {
      const r = await this.s3().send(
        new GetObjectCommand({ Bucket: this.settings().bucket, Key: key }),
      );
      if (!r.Body || !r.ContentLength || r.ContentLength > maximum) {
        if (
          r.Body &&
          'destroy' in r.Body &&
          typeof r.Body.destroy === 'function'
        )
          r.Body.destroy();
        mediaError('UPLOAD_METADATA_MISMATCH');
      }
      const chunks: Buffer[] = [];
      let size = 0;
      const stream = r.Body as AsyncIterable<Uint8Array>;
      for await (const chunk of stream) {
        size += chunk.length;
        if (size > maximum) mediaError('UPLOAD_METADATA_MISMATCH');
        chunks.push(Buffer.from(chunk));
      }
      return Buffer.concat(chunks);
    });
  }
  seal(key: string, data: Buffer, mime: string) {
    ownedKey(key);
    if (!key.includes('/verified/')) mediaError('UPLOAD_INVALID_INTENT');
    return this.safe(async () => {
      try {
        await this.s3().send(
          new PutObjectCommand({
            Bucket: this.settings().bucket,
            Key: key,
            Body: data,
            ContentType: mime,
            IfNoneMatch: '*',
          }),
        );
      } catch (e) {
        if (
          typeof e === 'object' &&
          e &&
          '$metadata' in e &&
          (e.$metadata as { httpStatusCode?: number }).httpStatusCode === 412
        )
          return;
        throw e;
      }
    });
  }
  download(key: string) {
    ownedKey(key);
    return this.safe(() =>
      getSignedUrl(
        this.s3(),
        new GetObjectCommand({
          Bucket: this.settings().bucket,
          Key: key,
          ResponseContentDisposition: 'inline',
          ResponseCacheControl: 'private, no-store',
        }),
        { expiresIn: 60 },
      ),
    );
  }
  remove(key: string) {
    ownedKey(key);
    return this.safe(async () => {
      await this.s3().send(
        new DeleteObjectCommand({ Bucket: this.settings().bucket, Key: key }),
      );
    });
  }
  onModuleDestroy() {
    this.client?.destroy();
  }
}

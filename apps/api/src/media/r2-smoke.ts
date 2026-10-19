import { createHash, randomBytes } from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { mediaSettings, type MediaSettings } from '../config/media-settings';
import { mediaS3Client } from './storage.provider';

export class SmokeConfigurationError extends Error {
  constructor() {
    super(
      'BLOCKED — missing explicit configuration or invalid R2 test target.',
    );
  }
}
export function smokeSettings(input: Record<string, unknown>): {
  storage: MediaSettings;
  prefix: string;
} {
  try {
    if (
      input.MEDIA_STORAGE_REAL_SMOKE !== 'true' ||
      input.NODE_ENV === 'production'
    )
      throw new Error();
    const prefix = input.MEDIA_STORAGE_SMOKE_PREFIX;
    if (
      typeof prefix !== 'string' ||
      !/^vocastep-smoke\/(?:[a-z0-9-]{1,40}\/)?$/.test(prefix)
    )
      throw new Error();
    const storage = mediaSettings(input);
    if (
      !storage ||
      storage.region !== 'auto' ||
      !/^https:\/\/[a-f0-9]{32}(?:\.(?:eu|fedramp))?\.r2\.cloudflarestorage\.com$/.test(
        storage.endpoint,
      )
    )
      throw new Error();
    return { storage, prefix };
  } catch {
    throw new SmokeConfigurationError();
  }
}
export interface SmokeResult {
  status: 'PASS' | 'FAIL';
  cleanup: 'PASS' | 'FAIL' | 'NOT_NEEDED';
}
/** Storage only. No app repository, authentication, database or editorial writes. */
export async function runR2Smoke(
  input: Record<string, unknown>,
  dependencies: {
    client?: (settings: MediaSettings) => S3Client;
    request?: typeof fetch;
  } = {},
): Promise<SmokeResult> {
  const { storage, prefix } = smokeSettings(input);
  const client = (dependencies.client ?? mediaS3Client)(storage);
  const request = dependencies.request ?? fetch;
  const key = `${prefix}${randomBytes(32).toString('hex')}/fixture.png`;
  const object = { Bucket: storage.bucket, Key: key };
  const data = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=',
    'base64',
  );
  const sha256 = createHash('sha256').update(data).digest('hex');
  let attempted = false;
  const result: SmokeResult = { status: 'FAIL', cleanup: 'NOT_NEEDED' };
  try {
    const put = await getSignedUrl(
      client,
      new PutObjectCommand({
        ...object,
        ContentType: 'image/png',
        ContentLength: data.length,
        Metadata: { sha256 },
        IfNoneMatch: '*',
      }),
      {
        expiresIn: 60,
        signableHeaders: new Set([
          'content-type',
          'content-length',
          'if-none-match',
        ]),
        unhoistableHeaders: new Set(['x-amz-meta-sha256']),
      },
    );
    // Record the exact random key before PUT: timeouts can still have stored bytes.
    attempted = true;
    const uploaded = await request(put, {
      method: 'PUT',
      body: new Uint8Array(data),
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
      headers: {
        'Content-Type': 'image/png',
        'Content-Length': String(data.length),
        'x-amz-meta-sha256': sha256,
        'If-None-Match': '*',
      },
    });
    await uploaded.body?.cancel();
    if (uploaded.status === 412) attempted = false; // Never delete a pre-existing collision.
    if (!uploaded.ok) throw new Error();
    const head = await client.send(new HeadObjectCommand(object));
    if (
      head.ContentLength !== data.length ||
      head.ContentType !== 'image/png' ||
      head.Metadata?.sha256 !== sha256
    )
      throw new Error();
    const signed = await getSignedUrl(client, new GetObjectCommand(object), {
      expiresIn: 60,
    });
    const publicUrl = new URL(signed);
    publicUrl.search = '';
    const anonymous = await request(publicUrl, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
    });
    await anonymous.body?.cancel();
    if (![401, 403, 404].includes(anonymous.status)) throw new Error();
    const downloaded = await request(signed, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
    });
    if (!downloaded.ok || !downloaded.body) {
      await downloaded.body?.cancel();
      throw new Error();
    }
    const reader = downloaded.body.getReader();
    const chunks: Buffer[] = [];
    let size = 0;
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        size += chunk.value.length;
        if (size > data.length) throw new Error();
        chunks.push(Buffer.from(chunk.value));
      }
    } finally {
      await reader.cancel();
    }
    if (!Buffer.concat(chunks).equals(data)) throw new Error();
    result.status = 'PASS';
  } catch {
    // Never propagate provider errors, URLs, credentials or response bodies.
    result.status = 'FAIL';
  } finally {
    if (attempted) {
      result.cleanup = 'FAIL';
      try {
        await client.send(new DeleteObjectCommand(object));
        try {
          await client.send(new HeadObjectCommand(object));
        } catch (error) {
          if (
            typeof error === 'object' &&
            error &&
            '$metadata' in error &&
            (error.$metadata as { httpStatusCode?: number }).httpStatusCode ===
              404
          )
            result.cleanup = 'PASS';
        }
      } catch {
        /* The explicit cleanup FAIL is retained. */
      }
      if (result.cleanup !== 'PASS') result.status = 'FAIL';
    }
    client.destroy();
  }
  return result;
}

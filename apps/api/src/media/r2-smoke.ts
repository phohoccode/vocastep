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
  operations?: string[];
  diagnostics?: SmokeDiagnostic[];
}
interface SmokeDiagnostic {
  operation: string;
  errorClass: string;
  httpStatus?: number;
  code: string;
  summary: string;
}
const safeCodes: Record<string, string> = {
  InvalidArgument: 'Storage rejected a request argument.',
  InvalidRequest: 'Storage rejected the request form.',
  MissingAuthenticationToken: 'Storage requires authentication.',
  AuthorizationQueryParametersError:
    'Storage rejected authentication query parameters.',
  AccessDenied:
    'Storage authorization denied; verify bucket scope and object permissions.',
  InvalidAccessKeyId: 'Storage rejected the S3 access-key identity.',
  SignatureDoesNotMatch:
    'Storage rejected the signature; verify S3 credentials, endpoint and clock.',
  RequestTimeTooSkewed: 'Storage rejected the request clock.',
  ExpiredToken: 'Storage rejected expired credentials.',
  NoSuchBucket:
    'Configured bucket was not found or is unavailable to this identity.',
  NoSuchKey: 'The exact test object was not found.',
  PreconditionFailed:
    'Conditional PUT collision; existing object was not deleted.',
  ENOTFOUND: 'DNS lookup failed.',
  EAI_AGAIN: 'DNS lookup temporarily failed.',
  ECONNREFUSED: 'Network connection refused.',
  ECONNRESET: 'Network connection reset.',
  ETIMEDOUT: 'Network request timed out.',
  CERT_HAS_EXPIRED: 'TLS certificate expired.',
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'TLS certificate verification failed.',
};
function diagnostic(operation: string, error: unknown): SmokeDiagnostic {
  const e = error && typeof error === 'object' ? error : {};
  const field = (v: object, key: string): unknown =>
    key in v ? (v as Record<string, unknown>)[key] : undefined;
  const cause = field(e, 'cause');
  const code = [
    field(e, 'Code'),
    field(e, 'name'),
    field(e, 'code'),
    cause && typeof cause === 'object' ? field(cause, 'code') : undefined,
  ].find(
    (value): value is string =>
      typeof value === 'string' && Object.hasOwn(safeCodes, value),
  );
  const metadata = field(e, '$metadata');
  const status =
    metadata && typeof metadata === 'object'
      ? field(metadata, 'httpStatusCode')
      : undefined;
  return {
    operation,
    errorClass:
      field(e, 'name') === 'StorageHttpError'
        ? 'StorageHttpError'
        : field(e, 'name') === 'TimeoutError'
          ? 'TimeoutError'
          : code
            ? code
            : 'RedactedError',
    ...(typeof status === 'number' &&
    Number.isInteger(status) &&
    status >= 100 &&
    status <= 599
      ? { httpStatus: status }
      : {}),
    code: code ?? 'UNCLASSIFIED',
    summary: code
      ? safeCodes[code]
      : 'Operation failed; private provider details suppressed.',
  };
}
/** Read only a bounded error body; retain only allowlisted provider codes. */
async function httpFailure(
  response: Response,
): Promise<Error & { missingAuthorization: boolean }> {
  let code: string | undefined;
  let missingAuthorization = false;
  const reader = response.body?.getReader();
  if (reader) {
    try {
      const chunks: Uint8Array[] = [];
      let length = 0;
      while (length < 4096) {
        const part = await reader.read();
        if (part.done) break;
        chunks.push(part.value.subarray(0, 4096 - length));
        length += part.value.length;
      }
      const body = Buffer.concat(chunks).toString('utf8');
      const candidate = body.match(/<Code>([A-Za-z]+)<\/Code>/)?.[1];
      if (candidate && Object.hasOwn(safeCodes, candidate)) code = candidate;
      // R2's unsigned S3 endpoint returns this specific authentication error.
      // A generic HTTP 400 is not evidence of private-object denial.
      missingAuthorization =
        response.status === 400 &&
        code === 'InvalidArgument' &&
        /<Message>Authorization<\/Message>/.test(body);
    } catch {
      /* Error text and signed request material are never retained. */
    } finally {
      await reader.cancel().catch(() => undefined);
    }
  }
  return Object.assign(new Error('Storage HTTP operation failed.'), {
    name: 'StorageHttpError',
    Code: code,
    missingAuthorization,
    $metadata: { httpStatusCode: response.status },
  });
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
  const result: SmokeResult = {
    status: 'FAIL',
    cleanup: 'NOT_NEEDED',
    operations: [],
    diagnostics: [],
  };
  let operation = 'SIGN_PUT';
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
    operation = 'PUT';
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
    if (uploaded.status === 412) attempted = false; // Never delete a pre-existing collision.
    if (!uploaded.ok) throw await httpFailure(uploaded);
    await uploaded.body?.cancel();
    result.operations!.push('PUT');
    operation = 'HEAD';
    const head = await client.send(new HeadObjectCommand(object));
    if (
      head.ContentLength !== data.length ||
      head.ContentType !== 'image/png' ||
      head.Metadata?.sha256 !== sha256
    )
      throw new Error();
    result.operations!.push('HEAD_METADATA');
    operation = 'SIGN_GET';
    const signed = await getSignedUrl(client, new GetObjectCommand(object), {
      expiresIn: 60,
    });
    operation = 'SIGNED_GET';
    const downloaded = await request(signed, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
    });
    if (!downloaded.ok || !downloaded.body) {
      throw await httpFailure(downloaded);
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
    result.operations!.push('SIGNED_GET_BYTES');
    const publicUrl = new URL(signed);
    publicUrl.search = '';
    operation = 'UNSIGNED_GET';
    const anonymous = await request(publicUrl, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
    });
    if (![401, 403, 404].includes(anonymous.status)) {
      const failure = await httpFailure(anonymous);
      if (!failure.missingAuthorization) throw failure;
      result.operations!.push('UNSIGNED_GET_DENIED_400_AUTHORIZATION');
    } else {
      await anonymous.body?.cancel();
      result.operations!.push('UNSIGNED_GET_DENIED');
    }
    result.status = 'PASS';
  } catch (error) {
    // Never propagate provider errors, URLs, credentials or response bodies.
    result.status = 'FAIL';
    result.diagnostics!.push(diagnostic(operation, error));
  } finally {
    if (attempted) {
      result.cleanup = 'FAIL';
      try {
        await client.send(new DeleteObjectCommand(object));
        result.operations!.push('DELETE_EXACT_KEY');
        try {
          await client.send(new HeadObjectCommand(object));
        } catch (error) {
          if (
            typeof error === 'object' &&
            error &&
            '$metadata' in error &&
            (error.$metadata as { httpStatusCode?: number }).httpStatusCode ===
              404
          ) {
            result.cleanup = 'PASS';
            result.operations!.push('HEAD_404');
          } else result.diagnostics!.push(diagnostic('CLEANUP_HEAD', error));
        }
      } catch (error) {
        result.diagnostics!.push(diagnostic('CLEANUP_DELETE', error));
      }
      if (result.cleanup !== 'PASS') result.status = 'FAIL';
    }
    client.destroy();
  }
  return result;
}

import { S3Client } from '@aws-sdk/client-s3';
import { randomBytes } from 'node:crypto';
import { runR2Smoke, smokeSettings } from './r2-smoke';

describe('R2 smoke safety (offline SDK/fetch doubles; not real R2)', () => {
  const config = () => ({
    MEDIA_STORAGE_REAL_SMOKE: 'true',
    MEDIA_STORAGE_SMOKE_PREFIX: 'vocastep-smoke/lifecycle/',
    MEDIA_STORAGE_PROVIDER: 's3',
    MEDIA_STORAGE_REGION: 'auto',
    MEDIA_STORAGE_ENDPOINT: `https://${'a'.repeat(32)}.r2.cloudflarestorage.com`,
    MEDIA_STORAGE_BUCKET: 'synthetic-test-bucket',
    MEDIA_STORAGE_ACCESS_KEY_ID: randomBytes(16).toString('hex'),
    MEDIA_STORAGE_SECRET_ACCESS_KEY: randomBytes(32).toString('hex'),
  });
  afterEach(() => jest.restoreAllMocks());
  it.each([
    { MEDIA_STORAGE_REAL_SMOKE: '' },
    { MEDIA_STORAGE_SMOKE_PREFIX: '' },
    { MEDIA_STORAGE_SMOKE_PREFIX: 'vocastep-media/' },
    { MEDIA_STORAGE_SMOKE_PREFIX: 'vocastep-smoke/../' },
    { MEDIA_STORAGE_ENDPOINT: 'https://unintended.example.invalid' },
    { MEDIA_STORAGE_REGION: 'us-east-1' },
    { NODE_ENV: 'production' },
    { MEDIA_STORAGE_SECRET_ACCESS_KEY: '' },
  ])('refuses unsafe/missing config without network', async (change) => {
    const client = jest.fn();
    await expect(
      runR2Smoke({ ...config(), ...change }, { client }),
    ).rejects.toThrow('BLOCKED');
    expect(client).not.toHaveBeenCalled();
  });
  it('sanitizes invalid config instead of echoing secrets', () => {
    expect(() =>
      smokeSettings({ ...config(), MEDIA_STORAGE_ENDPOINT: 'private-secret' }),
    ).toThrow('BLOCKED');
  });
  it.each([
    'success',
    'put-timeout',
    'read-failure',
    'cleanup-failure',
    'collision',
    'unsigned-auth',
    'unsigned-bad400',
    'unsigned-public',
    'head-denied',
  ] as const)(
    'exact-key cleanup and sanitized result after %s',
    async (mode) => {
      const keys: string[] = [],
        commands: string[] = [];
      let data: Uint8Array | undefined,
        hash = '';
      const send = jest
        .spyOn(S3Client.prototype, 'send')
        .mockImplementation((command: unknown) => {
          const c = command as {
            constructor: { name: string };
            input: { Key: string };
          };
          keys.push(c.input.Key);
          commands.push(c.constructor.name);
          if (c.constructor.name === 'DeleteObjectCommand') {
            if (mode === 'cleanup-failure')
              return Promise.reject(new Error('secret-query')) as never;
            return Promise.resolve({}) as never;
          }
          if (commands.includes('DeleteObjectCommand'))
            return Promise.reject(
              Object.assign(new Error('synthetic missing object'), {
                $metadata: { httpStatusCode: 404 },
              }),
            ) as never;
          if (mode === 'head-denied')
            return Promise.reject(
              Object.assign(new Error('secret credential URL'), {
                name: 'AccessDenied',
                $metadata: {
                  httpStatusCode: 403,
                  requestId: 'private-not-retained',
                },
              }),
            ) as never;
          return Promise.resolve({
            ContentLength: data?.length,
            ContentType: 'image/png',
            Metadata: { sha256: hash },
          }) as never;
        });
      const request: typeof fetch = (_url, init) => {
        if (init?.method === 'PUT') {
          data = init.body as Uint8Array;
          hash = (init.headers as Record<string, string>)['x-amz-meta-sha256'];
          if (mode === 'put-timeout') throw new Error('secret signed URL');
          return Promise.resolve(
            new Response(null, {
              status: mode === 'collision' ? 412 : 200,
            }),
          );
        }
        const url =
          typeof _url === 'string'
            ? _url
            : _url instanceof URL
              ? _url.href
              : _url.url;
        if (!url.includes('X-Amz-Signature')) {
          if (mode === 'unsigned-auth' || mode === 'unsigned-bad400')
            return Promise.resolve(
              new Response(
                `<Error><Code>InvalidArgument</Code><Message>${mode === 'unsigned-auth' ? 'Authorization' : 'private-secret'}</Message></Error>`,
                { status: 400 },
              ),
            );
          if (mode === 'unsigned-public')
            return Promise.resolve(
              new Response(data ? new Uint8Array(data) : null),
            );
          return Promise.resolve(new Response(null, { status: 403 }));
        }
        if (mode === 'read-failure') throw new Error('secret signed URL');
        return Promise.resolve(
          new Response(data ? new Uint8Array(data) : null),
        );
      };
      const result = await runR2Smoke(config(), { request });
      expect(result.status).toBe(
        ['success', 'unsigned-auth'].includes(mode) ? 'PASS' : 'FAIL',
      );
      expect(result.cleanup).toBe(
        mode === 'collision'
          ? 'NOT_NEEDED'
          : mode === 'cleanup-failure'
            ? 'FAIL'
            : 'PASS',
      );
      expect(new Set(keys).size).toBe(mode === 'collision' ? 0 : 1);
      expect(
        commands.every((name) =>
          ['HeadObjectCommand', 'DeleteObjectCommand'].includes(name),
        ),
      ).toBe(true);
      expect(JSON.stringify(result)).not.toContain('secret');
      expect(JSON.stringify(result)).not.toContain('private-not-retained');
      expect(JSON.stringify(result)).not.toContain('private-secret');
      if (mode === 'unsigned-auth')
        expect(result.operations).toContain(
          'UNSIGNED_GET_DENIED_400_AUTHORIZATION',
        );
      if (mode === 'unsigned-bad400')
        expect(result.diagnostics?.[0]).toMatchObject({
          operation: 'UNSIGNED_GET',
          httpStatus: 400,
          code: 'InvalidArgument',
        });
      if (mode === 'head-denied')
        expect(result.diagnostics?.[0]).toMatchObject({
          operation: 'HEAD',
          httpStatus: 403,
          code: 'AccessDenied',
        });
      send.mockRestore();
    },
  );
});

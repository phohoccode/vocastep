import { ConfigService } from '@nestjs/config';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { randomBytes } from 'node:crypto';
import type { Environment } from '../config/environment';
import { S3StorageProvider } from './storage.provider';

describe('S3 provider (offline signing / mocked SDK)', () => {
  const key = `vocastep-media/pending/${'a'.repeat(64)}`;
  const secret = randomBytes(32).toString('hex');
  const settings = {
    endpoint: 'https://storage.example.invalid',
    region: 'auto',
    bucket: 'fixture-bucket',
    accessKeyId: randomBytes(16).toString('hex'),
    secretAccessKey: secret,
    uploadSeconds: 300,
    imageBytes: 5242880,
    audioBytes: 26214400,
  };
  const provider = () =>
    new S3StorageProvider(
      new ConfigService<Environment, true>({ MEDIA: settings }),
    );
  afterEach(() => jest.restoreAllMocks());
  it('stages server bytes with exact size, MIME, checksum and conditional create in pending scope', async () => {
    const send = jest
        .spyOn(S3Client.prototype, 'send')
        .mockResolvedValue({} as never),
      p = provider();
    const bytes = Buffer.from('ID3synthetic');
    try {
      await p.stage(key, bytes, 'audio/mpeg', 'b'.repeat(64));
      const command = send.mock.calls[0][0] as PutObjectCommand;
      expect(command).toBeInstanceOf(PutObjectCommand);
      expect(command.input).toMatchObject({
        Key: key,
        Body: bytes,
        ContentLength: bytes.length,
        ContentType: 'audio/mpeg',
        Metadata: { sha256: 'b'.repeat(64) },
        IfNoneMatch: '*',
      });
      expect(() =>
        p.stage(
          key.replace('/pending/', '/verified/'),
          bytes,
          'audio/mpeg',
          'b'.repeat(64),
        ),
      ).toThrow();
    } finally {
      p.onModuleDestroy();
    }
  });
  it('private GET signatures expire after 60 seconds and are never permanent URLs', async () => {
    const p = provider();
    try {
      const url = new URL(
        await p.download(key.replace('/pending/', '/verified/')),
      );
      expect(url.searchParams.get('X-Amz-Expires')).toBe('60');
      expect(url.searchParams.get('X-Amz-Signature')).toBeTruthy();
      expect(url.searchParams.get('response-cache-control')).toBe(
        'private, no-store',
      );
    } finally {
      p.onModuleDestroy();
    }
  });
  it('signs the configured bucket, random owned key, content-type/length/checksum and expiry; never returns secret', async () => {
    const p = provider();
    try {
      const ticket = await p.upload(key, 'image/png', 12, 'b'.repeat(64), 300);
      const u = new URL(ticket.url);
      expect(u.pathname).toBe(`/fixture-bucket/${key}`);
      expect(u.searchParams.get('X-Amz-Expires')).toBe('300');
      expect(u.searchParams.get('X-Amz-SignedHeaders')).toContain(
        'content-type',
      );
      expect(u.searchParams.get('X-Amz-SignedHeaders')).toContain(
        'content-length',
      );
      expect(u.searchParams.get('X-Amz-SignedHeaders')).toContain(
        'x-amz-meta-sha256',
      );
      expect(ticket.headers['x-amz-meta-sha256']).toBe('b'.repeat(64));
      expect(JSON.stringify(ticket)).not.toContain(secret);
    } finally {
      p.onModuleDestroy();
    }
  });
  it('rejects arbitrary keys before network access', () => {
    const p = provider();
    expect(() => p.remove('other-project/key')).toThrow();
    expect(() =>
      p.upload(
        `vocastep-media/verified/${'a'.repeat(64)}`,
        'image/png',
        1,
        'b'.repeat(64),
        60,
      ),
    ).toThrow();
  });
  it.each(['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4'])(
    'returns the exact raw PUT header contract for %s without a JavaScript Content-Length header',
    async (mime) => {
      const p = provider();
      try {
        const hash = 'b'.repeat(64);
        const ticket = await p.upload(key, mime, 123, hash, 300);
        const query = new URL(ticket.url).searchParams;
        // Inspect only non-secret fields, never snapshot/log the signed URL.
        expect(query.get('X-Amz-SignedHeaders')?.split(';')).toEqual([
          'content-length',
          'content-type',
          'host',
          'x-amz-meta-sha256',
        ]);
        expect(query.get('X-Amz-Content-Sha256')).toBe('UNSIGNED-PAYLOAD');
        expect(query.get('X-Amz-Expires')).toBe('300');
        expect(Object.keys(ticket.headers).sort()).toEqual([
          'Content-Type',
          'x-amz-meta-sha256',
        ]);
        expect(ticket.headers['Content-Type']).toBe(mime);
        expect(ticket.headers['x-amz-meta-sha256']).toBe(hash);
        expect(
          Object.keys(ticket.headers).some(
            (name) => name.toLowerCase() === 'content-length',
          ),
        ).toBe(false);
      } finally {
        p.onModuleDestroy();
      }
    },
  );
  it('sanitizes raw SDK errors and recognizes missing objects', async () => {
    const p = provider();
    const send = jest
      .spyOn(S3Client.prototype, 'send')
      .mockRejectedValue(
        new Error(
          'private-secret https://storage.example.invalid/?signature=credential',
        ) as never,
      );
    try {
      await expect(p.inspect(key)).rejects.toMatchObject({
        code: 'STORAGE_PROVIDER_FAILURE',
        message: 'Media storage is temporarily unavailable.',
      });
      send.mockRejectedValue({ $metadata: { httpStatusCode: 404 } } as never);
      expect(await p.inspect(key)).toBeNull();
    } finally {
      p.onModuleDestroy();
    }
  });
  it('fails closed without config', async () => {
    const p = new S3StorageProvider(new ConfigService());
    await expect(
      p.upload(key, 'image/png', 12, 'b'.repeat(64), 300),
    ).rejects.toMatchObject({ code: 'STORAGE_NOT_CONFIGURED' });
  });
});

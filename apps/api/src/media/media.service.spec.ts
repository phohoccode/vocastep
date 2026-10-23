import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Environment } from '../config/environment';
import { validateEnvironment } from '../config/environment';
import { MediaService, matchesSignature } from './media.service';
import {
  FakeStorageProvider,
  MemoryMediaRepository,
} from '../../test/support/memory-media';
import type { UploadIntentDto } from './media.dto';
import { PublicationService } from '../admin/publication.service';
import { approvedMedia } from '../content/content.service';
import { audioFixture } from '../../test/support/audio-fixtures';

export function mediaEnvironment(): Environment {
  return validateEnvironment({
    NODE_ENV: 'test',
    MEDIA_STORAGE_PROVIDER: 's3',
    MEDIA_STORAGE_ENDPOINT: 'https://storage.example.invalid',
    MEDIA_STORAGE_REGION: 'auto',
    MEDIA_STORAGE_BUCKET: 'fixture-only-bucket',
    MEDIA_STORAGE_ACCESS_KEY_ID: randomBytes(16).toString('hex'),
    MEDIA_STORAGE_SECRET_ACCESS_KEY: randomBytes(32).toString('hex'),
    MEDIA_PUBLIC_BASE_URL: 'https://api.example.invalid/api/v1/media-assets',
  });
}
const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
export function uploadInput(): UploadIntentDto {
  return {
    requestId: randomUUID(),
    type: 'IMAGE',
    filename: 'fixture.png',
    mimeType: 'image/png',
    byteSize: png.length,
    sha256: createHash('sha256').update(png).digest('hex'),
    source: 'Test fixture only',
    attribution: 'Test author assertion',
    license: 'Test-only assertion',
    altText: 'Synthetic fixture',
  };
}
describe('media upload lifecycle (fake storage and repository)', () => {
  let repository: MemoryMediaRepository,
    storage: FakeStorageProvider,
    service: MediaService;
  beforeEach(() => {
    repository = new MemoryMediaRepository();
    storage = new FakeStorageProvider();
    service = new MediaService(
      new ConfigService(mediaEnvironment()),
      repository,
      storage,
    );
  });
  async function prepared() {
    const input = uploadInput();
    const ticket = await service.create('admin', input);
    const i = repository.intents.get(ticket.id)!;
    storage.objects.set(i.pendingKey, { data: png, mime: input.mimeType });
    return { ticket, i, input };
  }
  it.each([
    ['tone-aac-lc.m4a', 'audio/mp4', 'audio/mp4'],
    ['tone-aac-stereo.m4a', 'audio/x-m4a', 'audio/mp4'],
    ['tone.mp3', 'audio/mpeg', 'audio/mpeg'],
    ['tone.wav', 'audio/wav', 'audio/wav'],
    ['tone.ogg', 'audio/ogg', 'audio/ogg'],
  ])(
    '07P real encoded %s: canonical intent, immutable bytes and DRAFT lifecycle',
    async (filename, mimeType, canonical) => {
      const data = audioFixture(filename),
        input = {
          ...uploadInput(),
          type: 'AUDIO' as const,
          filename,
          mimeType,
          byteSize: data.length,
          sha256: createHash('sha256').update(data).digest('hex'),
          locale: 'en-GB',
          accent: 'Generated test tone',
        };
      const ticket = await service.create('admin', input);
      expect(ticket.headers['Content-Type']).toBe(canonical);
      const intent = repository.intents.get(ticket.id)!;
      expect(intent.mimeType).toBe(canonical);
      expect(
        (await service.create('admin', { ...input, mimeType: canonical })).id,
      ).toBe(ticket.id);
      storage.objects.set(intent.pendingKey, { data, mime: canonical });
      const asset = await service.finalize('admin', ticket.id);
      expect(asset).toMatchObject({
        status: 'DRAFT',
        publicUrl: null,
        reviewedById: null,
        mimeType: canonical,
        byteSize: data.length,
      });
      expect(storage.objects.get(intent.verifiedKey)).toEqual({
        data,
        mime: canonical,
      });
      expect((await service.finalize('admin', ticket.id)).id).toBe(asset.id);
      await expect(service.publicDownload(asset.id)).rejects.toThrow();
      expect((await service.preview(asset.id)).url).toBeTruthy();
    },
  );
  it.each([
    ['video-and-audio.mp4', 'UPLOAD_AUDIO_ONLY_REQUIRED'],
    ['tone-alac.m4a', 'UPLOAD_UNSUPPORTED_AUDIO_CODEC'],
    ['tone.mp3', 'UPLOAD_INVALID_AUDIO_CONTENT'],
  ])(
    '07P rejects %s renamed to M4A before creating or sealing an asset',
    async (file, code) => {
      const data = audioFixture(file),
        input = {
          ...uploadInput(),
          type: 'AUDIO' as const,
          filename: 'renamed.m4a',
          mimeType: 'audio/mp4',
          byteSize: data.length,
          sha256: createHash('sha256').update(data).digest('hex'),
          locale: 'en-GB',
          accent: 'Test tone',
        };
      const ticket = await service.create('admin', input),
        intent = repository.intents.get(ticket.id)!;
      storage.objects.set(intent.pendingKey, { data, mime: 'audio/mp4' });
      await expect(service.finalize('admin', ticket.id)).rejects.toMatchObject({
        code,
      });
      expect(repository.assets.size).toBe(0);
      expect(storage.objects.has(intent.verifiedKey)).toBe(false);
      await service.cancel('admin', ticket.id);
      expect(storage.objects.size).toBe(0);
    },
  );
  it('07P preserves MIME/hash/ownership/expiry/cancel/size gates for M4A', async () => {
    const data = audioFixture('tone-aac-lc.m4a'),
      input = {
        ...uploadInput(),
        type: 'AUDIO' as const,
        filename: 'tone.m4a',
        mimeType: 'audio/x-m4a',
        byteSize: data.length,
        sha256: createHash('sha256').update(data).digest('hex'),
        locale: 'en-GB',
        accent: 'Test tone',
      };
    const ticket = await service.create('admin', input),
      intent = repository.intents.get(ticket.id)!;
    await expect(service.finalize('foreign', ticket.id)).rejects.toMatchObject({
      code: 'UPLOAD_INVALID_INTENT',
    });
    await expect(service.finalize('admin', ticket.id)).rejects.toMatchObject({
      code: 'UPLOAD_MISSING_OBJECT',
    });
    storage.objects.set(intent.pendingKey, { data, mime: 'audio/x-m4a' });
    await expect(service.finalize('admin', ticket.id)).rejects.toMatchObject({
      code: 'UPLOAD_METADATA_MISMATCH',
    });
    const corrupt = Buffer.from(data);
    corrupt[corrupt.length - 1] ^= 1;
    storage.objects.set(intent.pendingKey, {
      data: corrupt,
      mime: 'audio/mp4',
    });
    await expect(service.finalize('admin', ticket.id)).rejects.toMatchObject({
      code: 'UPLOAD_METADATA_MISMATCH',
    });
    storage.objects.set(intent.pendingKey, { data, mime: 'audio/mp4' });
    intent.expiresAt = new Date(0);
    await expect(service.finalize('admin', ticket.id)).rejects.toMatchObject({
      code: 'UPLOAD_EXPIRED',
    });
    await service.cancel('admin', ticket.id);
    await expect(service.finalize('admin', ticket.id)).rejects.toMatchObject({
      code: 'UPLOAD_INVALID_INTENT',
    });
    expect(storage.objects.size).toBe(0);
    expect(repository.assets.size).toBe(0);
    for (const mimeType of ['video/mp4', 'application/octet-stream'])
      await expect(
        service.create('admin', {
          ...input,
          requestId: randomUUID(),
          mimeType,
        }),
      ).rejects.toMatchObject({ code: 'UPLOAD_UNSUPPORTED_TYPE' });
    await expect(
      service.create('admin', {
        ...input,
        requestId: randomUUID(),
        filename: 'tone.mp4',
      }),
    ).rejects.toMatchObject({ code: 'UPLOAD_UNSUPPORTED_TYPE' });
    await expect(
      service.create('admin', {
        ...input,
        requestId: randomUUID(),
        byteSize: service.limits().audioBytes + 1,
      }),
    ).rejects.toMatchObject({ code: 'UPLOAD_SIZE_EXCEEDED' });
  });
  it('ingests server bytes through the shared verifier and persists immutable provenance once', async () => {
    const input = uploadInput(),
      provenance = { provider: 'WIKIMEDIA', rightsVerified: true };
    const asset = await service.ingest('admin', input, png, provenance);
    expect(asset.status).toBe('DRAFT');
    expect(asset.publicUrl).toBeNull();
    expect(asset.enrichmentProvenance).toEqual(provenance);
    expect((await service.ingest('admin', input, png, provenance)).id).toBe(
      asset.id,
    );
    expect(repository.assets.size).toBe(1);
    expect((await service.recoverIngest('admin', input.requestId))?.id).toBe(
      asset.id,
    );
  });
  it('rejects corrupt generated bytes before reserving or staging any object', async () => {
    const input = uploadInput();
    await expect(
      service.ingest('admin', input, Buffer.from('invalid'), {}),
    ).rejects.toMatchObject({ code: 'UPLOAD_METADATA_MISMATCH' });
    expect(repository.intents.size).toBe(0);
    expect(storage.objects.size).toBe(0);
  });
  it('finalizes audio with editorial metadata, unique keys, and rejects used authorizations', async () => {
    const data = Buffer.from('RIFF0000WAVE');
    const input = {
      ...uploadInput(),
      type: 'AUDIO' as const,
      filename: 'voice.WAV',
      mimeType: 'audio/wav',
      byteSize: data.length,
      sha256: createHash('sha256').update(data).digest('hex'),
      locale: 'en-GB',
      accent: 'Synthetic voice',
    };
    const ticket = await service.create('admin', input);
    const intent = repository.intents.get(ticket.id)!;
    storage.objects.set(intent.pendingKey, { data, mime: input.mimeType });
    const asset = await service.finalize('admin', ticket.id);
    expect(asset).toMatchObject({
      status: 'DRAFT',
      publicUrl: null,
      locale: 'en-GB',
      accent: 'Synthetic voice',
      source: input.source,
    });
    await expect(service.create('admin', input)).rejects.toMatchObject({
      code: 'UPLOAD_CONFLICT',
    });
    const next = await service.create('admin', {
      ...input,
      requestId: randomUUID(),
    });
    expect(repository.intents.get(next.id)!.pendingKey).not.toBe(
      intent.pendingKey,
    );
    expect(repository.intents.get(next.id)!.verifiedKey).not.toBe(
      intent.verifiedKey,
    );
    expect(approvedMedia(asset, 'AUDIO')).toBeNull();
    asset.status = 'ARCHIVED';
    expect(approvedMedia(asset, 'AUDIO')).toBeNull();
  });
  describe.each([
    ['mp3', 'audio/mpeg', Buffer.from('ID3')],
    ['wav', 'audio/wav', Buffer.from('RIFF0000WAVE')],
    ['ogg', 'audio/ogg', Buffer.from('OggS')],
  ] as const)('04L %s upload contract', (extension, mimeType, data) => {
    const audioInput = (): UploadIntentDto => ({
      ...uploadInput(),
      type: 'AUDIO',
      filename: `synthetic.${extension.toUpperCase()}`,
      mimeType,
      byteSize: data.length,
      sha256: createHash('sha256').update(data).digest('hex'),
      locale: 'en-GB',
      accent: 'Synthetic fixture',
    });
    it('leaves failed PUT unavailable and finalizes successful verified bytes once as unlinked DRAFT', async () => {
      const input = audioInput();
      const ticket = await service.create('admin', input);
      const intent = repository.intents.get(ticket.id)!;
      expect(storage.signed[0]).toMatchObject({
        mime: mimeType,
        bytes: data.length,
        checksum: input.sha256,
      });
      expect(repository.assets.size).toBe(0);
      await expect(service.finalize('admin', ticket.id)).rejects.toMatchObject({
        code: 'UPLOAD_MISSING_OBJECT',
      });
      expect(repository.assets.size).toBe(0);
      storage.objects.set(intent.pendingKey, { data, mime: mimeType });
      const asset = await service.finalize('admin', ticket.id);
      expect(asset.type).toBe('AUDIO');
      expect(asset.status).toBe('DRAFT');
      expect(asset.reviewedAt).toBeNull();
      expect(asset.reviewedById).toBeNull();
      expect(asset.publicUrl).toBeNull();
      expect(repository.assets.size).toBe(1);
      expect((await service.finalize('admin', ticket.id)).id).toBe(asset.id);
      await expect(service.publicDownload(asset.id)).rejects.toThrow();
      expect(approvedMedia(asset, 'AUDIO')).toBeNull();
    });
    it.each(['mime', 'size', 'hash'] as const)(
      'rejects %s mismatch before creating an asset',
      async (mismatch) => {
        const input = audioInput();
        const ticket = await service.create('admin', input);
        const intent = repository.intents.get(ticket.id)!;
        const bytes =
          mismatch === 'size'
            ? Buffer.concat([data, Buffer.alloc(1)])
            : mismatch === 'hash'
              ? Buffer.alloc(data.length)
              : data;
        storage.objects.set(intent.pendingKey, {
          data: bytes,
          mime: mismatch === 'mime' ? 'image/png' : mimeType,
        });
        const seal = jest.spyOn(storage, 'seal');
        await expect(
          service.finalize('admin', ticket.id),
        ).rejects.toMatchObject({ code: 'UPLOAD_METADATA_MISMATCH' });
        expect(repository.assets.size).toBe(0);
        expect(seal).not.toHaveBeenCalled();
      },
    );
    it('rejects cancelled or expired sessions even when late PUT bytes exist', async () => {
      const input = audioInput();
      const ticket = await service.create('admin', input);
      const intent = repository.intents.get(ticket.id)!;
      await service.cancel('admin', ticket.id);
      storage.objects.set(intent.pendingKey, { data, mime: mimeType });
      await expect(service.finalize('admin', ticket.id)).rejects.toMatchObject({
        code: 'UPLOAD_INVALID_INTENT',
      });
      const next = await service.create('admin', {
        ...input,
        requestId: randomUUID(),
      });
      const nextIntent = repository.intents.get(next.id)!;
      storage.objects.set(nextIntent.pendingKey, { data, mime: mimeType });
      nextIntent.expiresAt = new Date(0);
      await expect(service.finalize('admin', next.id)).rejects.toMatchObject({
        code: 'UPLOAD_EXPIRED',
      });
      expect(repository.assets.size).toBe(0);
    });
  });
  it.each([
    'fixture.svg',
    'fixture.jpg',
    'fixture',
    'png',
    '.png',
    'fixture.png.exe',
  ])(
    'rejects unsupported/mismatched extension %s before reserving keys',
    async (filename) => {
      await expect(
        service.create('admin', { ...uploadInput(), filename }),
      ).rejects.toMatchObject({ code: 'UPLOAD_UNSUPPORTED_TYPE' });
      expect(repository.intents.size).toBe(0);
    },
  );
  it('failed database registration retries the same sealed object without duplicate records', async () => {
    const { ticket, i } = await prepared();
    jest
      .spyOn(repository, 'finalize')
      .mockRejectedValueOnce(new Error('synthetic commit failure'));
    await expect(service.finalize('admin', ticket.id)).rejects.toThrow(
      'synthetic commit failure',
    );
    expect(repository.assets.size).toBe(0);
    expect(storage.objects.has(i.verifiedKey)).toBe(true);
    const seal = jest.spyOn(storage, 'seal');
    const asset = await service.finalize('admin', ticket.id);
    expect(seal).not.toHaveBeenCalled();
    expect(repository.assets.size).toBe(1);
    expect(asset.id).toBe(i.assetId);
    await expect(service.finalize('admin', 'malformed')).rejects.toMatchObject({
      code: 'UPLOAD_INVALID_INTENT',
    });
  });
  it('creates random owned keys, verifies bytes and seals immutable DRAFT; repeated/concurrent finalize has one asset', async () => {
    const { ticket, i } = await prepared();
    expect(storage.signed[0]).toMatchObject({
      mime: 'image/png',
      bytes: png.length,
    });
    expect(storage.signed[0].seconds).toBeGreaterThan(0);
    expect(storage.signed[0].seconds).toBeLessThanOrEqual(300);
    expect(i.pendingKey).toMatch(/^vocastep-media\/pending\/[a-f0-9]{64}$/);
    const [a, b] = await Promise.all([
      service.finalize('admin', ticket.id),
      service.finalize('admin', ticket.id),
    ]);
    expect(a.id).toBe(b.id);
    expect(repository.assets.size).toBe(1);
    expect(a).toMatchObject({
      status: 'DRAFT',
      publicUrl: null,
      reviewedAt: null,
    });
    storage.objects.set(i.pendingKey, {
      data: Buffer.from('changed after finalize'),
      mime: 'image/png',
    });
    expect(storage.objects.get(i.verifiedKey)?.data).toEqual(png);
    expect((await service.finalize('admin', ticket.id)).id).toBe(a.id);
    expect(
      new PublicationService().mediaIssues(a, 'media', true).length,
    ).toBeGreaterThan(0);
    await expect(service.publicDownload(a.id)).rejects.toThrow();
    expect((await service.preview(a.id)).url).toContain('signature=');
  });
  it('idempotent create reuses identical request; changed metadata conflicts', async () => {
    const input = uploadInput();
    const a = await service.create('admin', input);
    expect((await service.create('admin', input)).id).toBe(a.id);
    await expect(
      service.create('admin', { ...input, source: 'Changed' }),
    ).rejects.toMatchObject({ code: 'UPLOAD_CONFLICT' });
  });
  it.each([
    'mime',
    'size',
    'hash',
    'signature',
    'missing',
    'expired',
    'scope',
    'cancelled',
  ] as const)('rejects %s without creating media', async (kind) => {
    const { i, ticket } = await prepared();
    if (kind === 'mime')
      storage.objects.set(i.pendingKey, { data: png, mime: 'image/jpeg' });
    if (kind === 'size')
      storage.objects.set(i.pendingKey, {
        data: Buffer.concat([png, png]),
        mime: 'image/png',
      });
    if (kind === 'hash')
      storage.objects.set(i.pendingKey, {
        data: Buffer.alloc(png.length),
        mime: 'image/png',
      });
    if (kind === 'signature') {
      const data = Buffer.alloc(png.length);
      i.sha256 = createHash('sha256').update(data).digest('hex');
      storage.objects.set(i.pendingKey, { data, mime: 'image/png' });
    }
    if (kind === 'missing') storage.objects.clear();
    if (kind === 'expired') i.expiresAt = new Date(0);
    if (kind === 'scope') i.storageScope = '0'.repeat(64);
    if (kind === 'cancelled') await service.cancel('admin', ticket.id);
    await expect(service.finalize('admin', ticket.id)).rejects.toThrow();
    expect(repository.assets.size).toBe(0);
  });
  it('rejects cross-admin replay, cancellation and arbitrary key deletion', async () => {
    const { i, ticket } = await prepared();
    await expect(service.finalize('other', ticket.id)).rejects.toMatchObject({
      code: 'UPLOAD_INVALID_INTENT',
    });
    await expect(service.cancel('other', ticket.id)).rejects.toThrow();
    expect(() => storage.remove('../other')).toThrow();
    expect(storage.objects.has(i.pendingKey)).toBe(true);
  });
  it('fails closed with no config; handles provider failures without raw details', async () => {
    const disabled = new MediaService(
      new ConfigService(validateEnvironment({})),
      repository,
      storage,
    );
    await expect(disabled.create('admin', uploadInput())).rejects.toMatchObject(
      { code: 'STORAGE_NOT_CONFIGURED' },
    );
    storage.fail = true;
    await expect(service.create('admin', uploadInput())).rejects.toMatchObject({
      code: 'STORAGE_PROVIDER_FAILURE',
    });
  });
  it('enforces type/size/metadata/quota', async () => {
    await expect(
      service.create('admin', { ...uploadInput(), mimeType: 'image/svg+xml' }),
    ).rejects.toMatchObject({ code: 'UPLOAD_UNSUPPORTED_TYPE' });
    await expect(
      service.create('admin', { ...uploadInput(), byteSize: 0 }),
    ).rejects.toMatchObject({ code: 'UPLOAD_SIZE_EXCEEDED' });
    await expect(
      service.create('admin', { ...uploadInput(), byteSize: 5242881 }),
    ).rejects.toThrow();
    await expect(
      service.create('admin', { ...uploadInput(), source: ' ' }),
    ).rejects.toThrow();
    for (let n = 0; n < 10; n++) await service.create('admin', uploadInput());
    await expect(service.create('admin', uploadInput())).rejects.toMatchObject({
      code: 'UPLOAD_QUOTA_EXCEEDED',
    });
  });
  it('cancels exact owned keys, retries cleanup, and never deletes finalized media', async () => {
    const { ticket, i } = await prepared();
    storage.objects.set(i.verifiedKey, { data: png, mime: 'image/png' });
    await service.cancel('admin', ticket.id);
    expect(storage.objects.size).toBe(0);
    storage.objects.set(i.pendingKey, { data: png, mime: 'image/png' });
    await service.cancel('admin', ticket.id);
    expect(storage.objects.size).toBe(0);
    const next = await prepared();
    const m = await service.finalize('admin', next.ticket.id);
    await expect(service.cancel('admin', next.ticket.id)).rejects.toThrow();
    expect(storage.objects.has(m.storageKey!)).toBe(true);
  });
  it('cancellation that wins during sealing leaves no finalized or sealed asset', async () => {
    const { ticket, i } = await prepared();
    let release: () => void = () => undefined;
    let entered: () => void = () => undefined;
    const started = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const paused = new Promise<void>((resolve) => {
      release = resolve;
    });
    const seal = storage.seal.bind(storage);
    jest.spyOn(storage, 'seal').mockImplementation(async (key, data, mime) => {
      entered();
      await paused;
      return seal(key, data, mime);
    });
    const result = service.finalize('admin', ticket.id);
    const assertion = expect(result).rejects.toMatchObject({
      code: 'UPLOAD_INVALID_INTENT',
    });
    await started;
    await service.cancel('admin', ticket.id);
    release();
    await assertion;
    expect(repository.assets.size).toBe(0);
    expect(storage.objects.has(i.verifiedKey)).toBe(false);
  });
  it.each([
    ['image/png', png],
    ['image/jpeg', Buffer.from([255, 216, 255, 0])],
    ['image/webp', Buffer.from('RIFF0000WEBP')],
    ['audio/wav', Buffer.from('RIFF0000WAVE')],
    ['audio/ogg', Buffer.from('OggS')],
    ['audio/mpeg', Buffer.from('ID3')],
  ] as const)('recognizes the minimal %s signature', (mime, data) => {
    expect(matchesSignature(data, mime)).toBe(true);
    expect(matchesSignature(Buffer.from('no'), mime)).toBe(false);
  });
  it('only approved/reviewed assets have public delivery; archived stays private', async () => {
    const { ticket } = await prepared();
    const m = await service.finalize('admin', ticket.id);
    m.status = 'APPROVED';
    m.reviewedAt = new Date();
    m.reviewedById = 'admin';
    expect((await service.publicDownload(m.id)).data).toEqual(png);
    m.status = 'ARCHIVED';
    await expect(service.publicDownload(m.id)).rejects.toThrow();
  });
});

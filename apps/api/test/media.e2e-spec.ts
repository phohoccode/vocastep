import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { AppModule } from '../src/app.module';
import { AuthRepository } from '../src/auth/auth.repository';
import { configureApp } from '../src/config/configure-app';
import { authEnvironment } from './support/auth-app';
import { MemoryAuthRepository } from './support/memory-auth.repository';
import { MediaRepository } from '../src/media/media.repository';
import { StorageProvider } from '../src/media/storage.provider';
import {
  FakeStorageProvider,
  MemoryMediaRepository,
} from './support/memory-media';
import { MediaService } from '../src/media/media.service';
import type { Environment } from '../src/config/environment';
import {
  AdminRepository,
  AdminUnitOfWork,
} from '../src/admin/admin.repository';
import type { Prisma } from '../src/generated/prisma/client';
import { ContentRepository } from '../src/content/content.repository';
interface MediaBody {
  data: {
    id: string;
    status: string;
    publicUrl: string | null;
    reviewedById: string | null;
  };
  error: { code: string };
}
const body = (response: { body: unknown }) => response.body as MediaBody;

describe('Admin upload HTTP contracts (fake storage, no DB)', () => {
  let app: INestApplication<App>;
  const config = authEnvironment({
    MEDIA_STORAGE_PROVIDER: 's3',
    MEDIA_STORAGE_ENDPOINT: 'https://storage.example.invalid',
    MEDIA_STORAGE_REGION: 'auto',
    MEDIA_STORAGE_BUCKET: 'fixture-bucket',
    MEDIA_STORAGE_ACCESS_KEY_ID: randomBytes(16).toString('hex'),
    MEDIA_STORAGE_SECRET_ACCESS_KEY: randomBytes(32).toString('hex'),
    MEDIA_PUBLIC_BASE_URL: 'https://api.example.invalid/api/v1/media-assets',
  });
  const auth = new MemoryAuthRepository(),
    repository = new MemoryMediaRepository(),
    storage = new FakeStorageProvider();
  const tokens: Record<string, string> = {};
  const cover = () => {
    const media = [...repository.assets.values()][0] ?? null;
    return Promise.resolve({
      id: 'fixture-topic',
      slug: 'fixture-topic',
      title: 'Synthetic published fixture',
      description: null,
      cefrLevel: 'A1',
      publishedAt: new Date(0),
      coverMedia: media,
    });
  };
  const routes = [
    ['post', 'intents'],
    ['post', 'intents/intent/finalize'],
    ['post', 'intents/intent/cancel'],
    ['get', 'limits'],
    ['get', 'intents'],
    ['get', 'asset/preview'],
  ] as const;
  const send = (method: 'post' | 'get', path: string, token?: string) => {
    const r = request(app.getHttpServer())
      [method](`/api/v1/admin/media-uploads/${path}`)
      .set('Origin', config.WEB_ORIGIN);
    if (token) r.set('Authorization', `Bearer ${token}`);
    return r;
  };
  const input = () => ({
    requestId: randomUUID(),
    type: 'IMAGE',
    filename: 'fixture.png',
    mimeType: 'image/png',
    byteSize: 12,
    sha256: createHash('sha256')
      .update(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]))
      .digest('hex'),
    source: 'Synthetic test fixture',
    attribution: 'Test-only fixture author',
    license: 'Test-only assertion',
    altText: 'Test fixture',
  });
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService(config))
      .overrideProvider(AuthRepository)
      .useValue(auth)
      .overrideProvider(MediaRepository)
      .useValue(repository)
      .overrideProvider(StorageProvider)
      .useValue(storage)
      .overrideProvider(ContentRepository)
      .useValue({ detail: cover, countVocabulary: () => Promise.resolve(0) })
      .overrideProvider(AdminRepository)
      .useValue({
        transaction: (run: (unit: AdminUnitOfWork) => Promise<unknown>) =>
          run({
            media: (id: string) =>
              Promise.resolve(repository.assets.get(id) ?? null),
            updateMedia: (id: string, data: Prisma.MediaAssetUpdateInput) => {
              const current = repository.assets.get(id)!;
              Object.assign(current, data, {
                reviewedById:
                  typeof data.reviewedBy === 'object'
                    ? (data.reviewedBy.connect?.id ?? current.reviewedById)
                    : current.reviewedById,
              });
              return Promise.resolve(current);
            },
            publishedTopics: () => Promise.resolve([]),
            audit: () => Promise.resolve({ id: 'fake-audit' }),
          } as unknown as AdminUnitOfWork),
      })
      .compile();
    app = module.createNestApplication<INestApplication<App>>();
    configureApp(app, config);
    await app.init();
    for (const role of ['ADMIN', 'STUDENT', 'TEACHER'] as const) {
      const user = await auth.register(
        `${role.toLowerCase()}@example.test`,
        'disabled-hash',
        'Fixture',
      );
      auth.users.get(user.id)!.role = role;
      tokens[role] = await new JwtService().signAsync(
        { tokenUse: 'access', role: 'ADMIN' },
        {
          subject: user.id,
          secret: config.AUTH!.secret,
          issuer: config.AUTH!.issuer,
          audience: config.AUTH!.audience,
          expiresIn: 120,
        },
      );
    }
  });
  afterAll(() => app.close());
  it.each(routes)('anonymous %s %s is denied', async (method, path) => {
    await send(method, path).send({}).expect(401);
  });
  it.each(routes)(
    'STUDENT %s %s is denied despite forged JWT role',
    async (method, path) => {
      await send(method, path, tokens.STUDENT).send({}).expect(403);
    },
  );
  it.each(routes)('TEACHER %s %s is denied', async (method, path) => {
    await send(method, path, tokens.TEACHER).send({}).expect(403);
  });
  it('validates DTOs/Origin, verifies objects and returns only an unapproved asset; safe preview cache policy', async () => {
    await send('post', 'intents', tokens.ADMIN)
      .set('Origin', 'https://attacker.example.invalid')
      .send(input())
      .expect(403);
    const invalid = await send('post', 'intents', tokens.ADMIN)
      .send({ ...input(), storageKey: '../other', status: 'APPROVED' })
      .expect(400);
    expect(body(invalid).error.code).toBe('VALIDATION_ERROR');
    const created = await send('post', 'intents', tokens.ADMIN)
      .send(input())
      .expect(201);
    expect(created.headers['cache-control']).toBe('no-store');
    const id = body(created).data.id;
    await send('post', `intents/${id}/finalize`, tokens.ADMIN)
      .send({})
      .expect(409);
    const i = repository.intents.get(id)!;
    storage.objects.set(i.pendingKey, {
      data: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]),
      mime: 'image/png',
    });
    const finalized = await send('post', `intents/${id}/finalize`, tokens.ADMIN)
      .send({})
      .expect(200);
    expect(body(finalized).data).toMatchObject({
      status: 'DRAFT',
      publicUrl: null,
      reviewedById: null,
    });
    await request(app.getHttpServer())
      .get(`/api/v1/media-assets/${i.assetId}`)
      .expect(404);
    const publicCover = async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/topics/fixture-topic')
        .expect(200);
      return (response.body as { data: { cover: unknown } }).data.cover;
    };
    expect(await publicCover()).toBeNull();
    const preview = await send(
      'get',
      `${i.assetId}/preview`,
      tokens.ADMIN,
    ).expect(200);
    expect(preview.headers['cache-control']).toBe('no-store');
    const review = () =>
      request(app.getHttpServer())
        .post(`/api/v1/admin/media-assets/${i.assetId}/approve`)
        .set('Origin', config.WEB_ORIGIN)
        .set('Authorization', `Bearer ${tokens.ADMIN}`)
        .send({});
    const verified = storage.objects.get(i.verifiedKey)!;
    storage.objects.delete(i.verifiedKey);
    expect(body(await review().expect(409)).error.code).toBe(
      'UPLOAD_MISSING_OBJECT',
    );
    expect(repository.assets.get(i.assetId)!.status).toBe('DRAFT');
    storage.objects.set(i.verifiedKey, verified);
    await review().expect(200);
    expect(await publicCover()).toMatchObject({
      type: 'IMAGE',
      url: `https://api.example.invalid/api/v1/media-assets/${i.assetId}`,
    });
    const delivered = await request(app.getHttpServer())
      .get(`/api/v1/media-assets/${i.assetId}`)
      .expect(200);
    expect(delivered.headers['content-type']).toContain('image/png');
    expect(delivered.headers['cache-control']).toBe('no-store');
    expect(delivered.headers.location).toBeUndefined();
    expect(delivered.body as unknown).toEqual(
      storage.objects.get(i.verifiedKey)!.data,
    );
    await request(app.getHttpServer())
      .post(`/api/v1/admin/media-assets/${i.assetId}/reject`)
      .set('Origin', config.WEB_ORIGIN)
      .set('Authorization', `Bearer ${tokens.ADMIN}`)
      .send({ reason: 'Synthetic rejected fixture' })
      .expect(200);
    expect(await publicCover()).toBeNull();
    await request(app.getHttpServer())
      .get(`/api/v1/media-assets/${i.assetId}`)
      .expect(404);
  });
  it('rejects unsafe filename/MIME/size and redacts provider failure', async () => {
    await send('post', 'intents', tokens.ADMIN)
      .send({ ...input(), filename: '../image.png' })
      .expect(400);
    const bad = await send('post', 'intents', tokens.ADMIN)
      .send({ ...input(), mimeType: 'image/svg+xml' })
      .expect(415);
    expect(body(bad).error.code).toBe('UPLOAD_UNSUPPORTED_TYPE');
    storage.fail = true;
    try {
      const r = await send('post', 'intents', tokens.ADMIN)
        .send(input())
        .expect(503);
      expect(body(r).error.code).toBe('STORAGE_PROVIDER_FAILURE');
      expect(JSON.stringify(r.body)).not.toContain('signature=');
    } finally {
      storage.fail = false;
    }
  });
  it('approves and serves an extensionless local dev gateway without exposing the object key', async () => {
    const settings = app.get<ConfigService<Environment, true>>(ConfigService);
    const previousMode = settings.get('NODE_ENV', { infer: true });
    const previousMedia = settings.get('MEDIA', { infer: true });
    const base = 'http://localhost:3001/api/v1/media-assets';
    settings.set('NODE_ENV', 'development');
    settings.set('MEDIA', { ...previousMedia!, publicBaseUrl: base });
    try {
      const intentResponse = await send('post', 'intents', tokens.ADMIN)
        .send(input())
        .expect(201);
      const intent = repository.intents.get(body(intentResponse).data.id)!;
      storage.objects.set(intent.pendingKey, {
        data: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]),
        mime: 'image/png',
      });
      await send('post', `intents/${intent.id}/finalize`, tokens.ADMIN)
        .send({})
        .expect(200);
      const approved = await request(app.getHttpServer())
        .post(`/api/v1/admin/media-assets/${intent.assetId}/approve`)
        .set('Origin', config.WEB_ORIGIN)
        .set('Authorization', `Bearer ${tokens.ADMIN}`)
        .send({})
        .expect(200);
      expect(body(approved).data.publicUrl).toBe(`${base}/${intent.assetId}`);
      // Select this exact asset as cover; never return storage metadata publicly.
      const previous = [...repository.assets.entries()];
      repository.assets.clear();
      repository.assets.set(
        intent.assetId,
        previous.find(([id]) => id === intent.assetId)![1],
      );
      try {
        const preview = await request(app.getHttpServer())
          .get('/api/v1/topics/fixture-topic')
          .expect(200);
        expect(preview.body as unknown).toMatchObject({
          data: { cover: { url: `${base}/${intent.assetId}` } },
        });
        expect(JSON.stringify(preview.body)).not.toContain('storageProvider');
        expect(JSON.stringify(preview.body)).not.toContain(intent.verifiedKey);
      } finally {
        repository.assets.clear();
        for (const [id, asset] of previous) repository.assets.set(id, asset);
      }
      const response = await request(app.getHttpServer())
        .get(`/api/v1/media-assets/${intent.assetId}`)
        .expect(200);
      expect(response.headers['content-type']).toContain('image/png');
      expect(response.body as unknown).toEqual(
        storage.objects.get(intent.verifiedKey)!.data,
      );
      expect(intent.verifiedKey).not.toContain('.');
    } finally {
      settings.set('NODE_ENV', previousMode);
      settings.set('MEDIA', previousMedia);
    }
  });
  it('missing optional storage leaves health available and fails uploads closed', async () => {
    const configService =
      app.get<ConfigService<Environment, true>>(ConfigService);
    const prior = configService.get('MEDIA', { infer: true });
    configService.set('MEDIA', null);
    try {
      await request(app.getHttpServer()).get('/api/v1/health').expect(200);
      await expect(
        app
          .get(MediaService)
          .create('admin', input() as Parameters<MediaService['create']>[1]),
      ).rejects.toMatchObject({ code: 'STORAGE_NOT_CONFIGURED' });
      const r = await send('get', 'limits', tokens.ADMIN).expect(503);
      expect(body(r).error.code).toBe('STORAGE_NOT_CONFIGURED');
      const failed = await send('post', 'intents', tokens.ADMIN)
        .send(input())
        .expect(503);
      expect(body(failed).error.code).toBe('STORAGE_NOT_CONFIGURED');
    } finally {
      configService.set('MEDIA', prior);
    }
  });
  it('bounds authenticated read abuse using the existing throttler', async () => {
    let limited = false;
    for (let n = 0; n < 31; n++) {
      const r = await send('get', 'limits', tokens.ADMIN);
      if (r.status === 429) {
        limited = true;
        expect(body(r).error.code).toBe('TOO_MANY_REQUESTS');
        break;
      }
      expect(r.status).toBe(200);
    }
    expect(limited).toBe(true);
  });
});

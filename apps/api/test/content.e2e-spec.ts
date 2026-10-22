import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import {
  ContentRepository,
  type TopicRecord,
} from '../src/content/content.repository';
import { PrismaService } from '../src/prisma/prisma.service';
import { configureApp } from '../src/config/configure-app';
import { validateEnvironment } from '../src/config/environment';

describe('public content HTTP contract (offline)', () => {
  let app: INestApplication<App>;
  const repository = {
    list: jest.fn(),
    detail: jest.fn(),
    countVocabulary: jest.fn(),
    preview: jest.fn(),
  };
  const topic: TopicRecord = {
    id: 'topic',
    slug: 'published',
    title: 'Published',
    description: null,
    cefrLevel: 'B1',
    publishedAt: new Date('2026-01-01T00:00:00Z'),
    coverMedia: null,
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ContentRepository)
      .useValue(repository)
      .overrideProvider(PrismaService)
      .useValue({
        get client(): never {
          throw new Error('Unexpected DB access');
        },
      })
      .compile();
    app = module.createNestApplication<INestApplication<App>>();
    configureApp(app, validateEnvironment({ NODE_ENV: 'test' }));
    await app.init();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    repository.list.mockResolvedValue({ topics: [], total: 0 });
    repository.detail.mockResolvedValue(null);
  });
  afterAll(async () => {
    await app.close();
  });
  it('serves ordered static metadata without Prisma or authentication', async () => {
    const r = await request(app.getHttpServer())
      .get('/api/v1/cefr-levels')
      .set('X-Request-ID', 'catalogue-static')
      .expect(200);
    expect(r.body).toMatchObject({
      success: true,
      message: 'Target levels retrieved',
    });
    expect((r.body as { data: unknown[] }).data).toHaveLength(7);
    expect(r.headers['x-request-id']).toBe('catalogue-static');
  });
  it.each([
    'level=C3',
    'level=A1&level=B1',
    'page=0',
    'page=-1',
    'page=1.5',
    'page=',
    'limit=51',
    'limit=100',
    'limit=0',
    'page=100001',
    'search=' + 'a'.repeat(101),
    'status=PUBLISHED',
  ])('rejects invalid query %s', async (query) => {
    const r = await request(app.getHttpServer())
      .get('/api/v1/topics?' + query)
      .set('X-Request-ID', 'invalid-content')
      .expect(400);
    expect(r.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
      requestId: 'invalid-content',
    });
    expect(repository.list).not.toHaveBeenCalled();
  });
  it.each(['UPPER', 'bad_slug', 'a'.repeat(121)])(
    'rejects malformed slug %s',
    async (slug) => {
      await request(app.getHttpServer())
        .get('/api/v1/topics/' + slug)
        .expect(400);
      expect(repository.detail).not.toHaveBeenCalled();
    },
  );
  it('returns empty selected level without fallback and transforms bounded query', async () => {
    const r = await request(app.getHttpServer())
      .get('/api/v1/topics')
      .query({ level: 'C2', search: '  literal %_  ', page: '2', limit: '5' })
      .expect(200);
    expect(repository.list).toHaveBeenCalledWith({
      level: 'C2',
      search: 'literal %_',
      page: 2,
      limit: 5,
    });
    expect(r.body).toMatchObject({
      success: true,
      data: [],
      meta: { page: 2, limit: 5, total: 0, totalPages: 0 },
    });
  });
  it('allows an unfiltered topic picker and returns the persisted CEFR without an A1 default', async () => {
    repository.list.mockResolvedValue({ topics: [topic], total: 1 });
    const r = await request(app.getHttpServer())
      .get('/api/v1/topics?page=1&limit=50')
      .expect(200);
    expect(repository.list).toHaveBeenCalledWith({ page: 1, limit: 50 });
    expect(r.body).toMatchObject({
      success: true,
      data: [{ id: 'topic', title: 'Published', level: { code: 'B1' } }],
      meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
    });
  });
  it.each(['unknown', 'draft', 'archived'])(
    'returns the same safe404 for %s',
    async (slug) => {
      const r = await request(app.getHttpServer())
        .get('/api/v1/topics/' + slug)
        .expect(404);
      expect(r.body).toMatchObject({
        success: false,
        message: 'Resource not found',
        error: { code: 'NOT_FOUND', details: [] },
      });
    },
  );
  it('projects public details and consistent absent media', async () => {
    repository.detail.mockResolvedValue(topic);
    repository.countVocabulary.mockResolvedValue(2);
    const r = await request(app.getHttpServer())
      .get('/api/v1/topics/published')
      .expect(200);
    expect(r.body).toMatchObject({
      data: {
        slug: 'published',
        level: { code: 'B1' },
        vocabularyCount: 2,
        cover: null,
      },
    });
    expect(r.body).not.toHaveProperty('data.status');
  });
  it('returns safe errors on persistence failure', async () => {
    repository.list.mockRejectedValue(new Error('private-driver-secret'));
    const r = await request(app.getHttpServer())
      .get('/api/v1/topics')
      .expect(500);
    expect(JSON.stringify(r.body)).not.toContain('private-driver-secret');
  });
});

import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import type { OpenAPIObject } from '@nestjs/swagger';
import type { LearnerService } from '../src/learner/learner.service';
import { AppModule } from '../src/app.module';
import { AuthRepository } from '../src/auth/auth.repository';
import {
  LearnerRepository,
  type MetricsRow,
} from '../src/learner/learner.repository';
import { configureApp } from '../src/config/configure-app';
import { configureSwagger } from '../src/config/swagger';
import { MemoryAuthRepository } from './support/memory-auth.repository';
import { authEnvironment } from './support/auth-app';

type ProgressView = Awaited<ReturnType<LearnerService['progress']>>;
interface Envelope {
  success: boolean;
  error: { code: string };
  data: ProgressView['data'];
  meta: Record<string, unknown>;
}
const body = (r: request.Response) => r.body as Envelope;
const routes = ['dashboard', 'sessions', 'progress', 'review-words'];
const empty: MetricsRow = {
  startedSessions: 0,
  activeSessions: 0,
  completedSessions: 0,
  abandonedSessions: 0,
  completedActivities: 0,
  startedTopics: 0,
  completedTopics: 0,
  scoredCompletedSessions: 0,
  totalScore: null,
  maxScore: null,
  lastActivityAt: null,
};
describe('Learner HTTP authorization/validation/serialization (offline repository double)', () => {
  let app: INestApplication<App>;
  const auth = new MemoryAuthRepository();
  const config = authEnvironment();
  const tokens = new Map<string, string>();
  const identities = new Map<string, string>();
  const repository: jest.Mocked<
    Pick<
      LearnerRepository,
      'dashboard' | 'sessions' | 'progress' | 'reviewWords'
    >
  > = {
    dashboard: jest.fn().mockResolvedValue({ summary: empty, recent: [] }),
    sessions: jest.fn().mockResolvedValue({ rows: [], total: 0 }),
    progress: jest.fn().mockResolvedValue({ levels: [], topics: [], total: 0 }),
    reviewWords: jest
      .fn()
      .mockResolvedValue({ rows: [], topics: [], total: 0 }),
  };
  const call = (route: string, role = 'STUDENT') => {
    const r = request(app.getHttpServer())
      .get('/api/v1/learner/' + route)
      .set('X-Request-ID', 'learner-http');
    const token = tokens.get(role);
    return token ? r.set('Authorization', 'Bearer ' + token) : r;
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService(config))
      .overrideProvider(AuthRepository)
      .useValue(auth)
      .overrideProvider(LearnerRepository)
      .useValue(repository)
      .compile();
    app = module.createNestApplication<INestApplication<App>>();
    configureApp(app, config);
    configureSwagger(app, config);
    await app.init();
    for (const role of ['STUDENT', 'OTHER', 'TEACHER', 'ADMIN']) {
      const user = await auth.register(
        role.toLowerCase() + '@example.test',
        'disabled-test-hash',
        'Synthetic fixture',
      );
      auth.users.get(user.id)!.role =
        role === 'OTHER'
          ? 'STUDENT'
          : (role as 'STUDENT' | 'TEACHER' | 'ADMIN');
      identities.set(role, user.id);
      if (!config.AUTH) throw new Error('Test auth missing');
      tokens.set(
        role,
        await new JwtService().signAsync(
          { tokenUse: 'access', role: 'ADMIN' },
          {
            subject: user.id,
            secret: config.AUTH.secret,
            issuer: config.AUTH.issuer,
            audience: config.AUTH.audience,
            expiresIn: 300,
          },
        ),
      );
    }
  });
  beforeEach(() => jest.clearAllMocks());
  afterAll(async () => app.close());

  it.each(routes)(
    '%s requires authentication with standard error/request ID',
    async (route) => {
      const result = await call(route, 'ANONYMOUS').expect(401);
      expect(result.body).toMatchObject({
        success: false,
        error: { code: 'UNAUTHORIZED', details: [] },
        requestId: 'learner-http',
      });
      expect(result.headers['x-request-id']).toBe('learner-http');
      expect(repository.dashboard).not.toHaveBeenCalled();
    },
  );
  it.each(routes.flatMap((r) => ['TEACHER', 'ADMIN'].map((role) => [r, role])))(
    '%s forbids database role %s',
    async (route, role) => {
      await call(route, role).expect(403);
    },
  );
  it.each(routes)(
    '%s accepts only active database STUDENT identity, ignoring signed role claims',
    async (route) => {
      const result = await call(route).expect(200);
      expect(body(result).success).toBe(true);
      expect(result.headers['cache-control']).toBe('no-store');
      const method = {
        dashboard: 'dashboard',
        sessions: 'sessions',
        progress: 'progress',
        'review-words': 'reviewWords',
      }[route]! as keyof typeof repository;
      expect(repository[method].mock.calls[0][0]).toBe(
        identities.get('STUDENT'),
      );
    },
  );
  it.each(routes)('%s rejects caller-supplied ownership', async (route) => {
    const result = await call(route + '?userId=another-learner').expect(400);
    expect(body(result).error.code).toBe('VALIDATION_ERROR');
    expect(JSON.stringify(result.body)).not.toContain('another-learner');
  });
  it.each([
    'level=Pre-A1',
    'level=C3',
    'level=A1&level=A2',
    'page=0',
    'page=100001',
    'page=1.5',
    'limit=0',
    'limit=51',
    'limit=abc',
    'score=100',
    'role=ADMIN',
  ])('rejects invalid progress query %s', async (query) => {
    const result = await call('progress?' + query).expect(400);
    expect(body(result).error.code).toBe('VALIDATION_ERROR');
  });
  it.each(['sessions', 'review-words'])(
    '%s reuses shared pagination validation',
    async (route) => {
      await call(route + '?page=-1').expect(400);
      await call(route + '?limit=51').expect(400);
      await call(route + '?level=A1').expect(400);
    },
  );
  it('returns documented empty levels and metadata and canonical PRE_A1 filtering', async () => {
    const result = await call('progress?level=PRE_A1&page=2&limit=1').expect(
      200,
    );
    expect(
      body(result).data.levels.map(
        (l: { level: { code: string } }) => l.level.code,
      ),
    ).toEqual(['PRE_A1']);
    expect(body(result).data.topics).toEqual([]);
    expect(body(result).meta).toEqual({
      page: 2,
      limit: 1,
      total: 0,
      totalPages: 0,
    });
    expect(repository.progress.mock.calls[0][2]).toEqual({
      level: 'PRE_A1',
      page: 2,
      limit: 1,
    });
  });
  it('does not expose driver diagnostics and preserves safe error envelope', async () => {
    repository.dashboard.mockRejectedValueOnce(
      new Error('private database detail'),
    );
    const result = await call('dashboard').expect(500);
    expect(result.body).toMatchObject({
      error: { code: 'INTERNAL_SERVER_ERROR', details: [] },
      requestId: 'learner-http',
    });
    expect(JSON.stringify(result.body)).not.toContain('private database');
  });
  it('rechecks inactive identity on every endpoint', async () => {
    const user = auth.users.get(identities.get('OTHER')!)!;
    user.status = 'INACTIVE';
    try {
      for (const route of routes) await call(route, 'OTHER').expect(401);
    } finally {
      user.status = 'ACTIVE';
    }
  });
  it('documents all routes with JWT, success schemas, validation and pagination', async () => {
    const r = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    const doc = r.body as OpenAPIObject;
    for (const route of routes) {
      const operation = doc.paths['/api/v1/learner/' + route].get!;
      expect(operation.security).toEqual([{ accessToken: [] }]);
      expect(operation.responses['200']).toBeDefined();
      expect(operation.responses['400']).toBeDefined();
      expect(operation.responses['401']).toBeDefined();
      expect(operation.responses['403']).toBeDefined();
    }
    expect(doc.components?.schemas?.LearnerReviewWordDto).toBeDefined();
  });
});

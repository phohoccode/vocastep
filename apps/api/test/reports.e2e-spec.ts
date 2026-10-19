import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  NotFoundException,
  ServiceUnavailableException,
  type INestApplication,
} from '@nestjs/common';
import type { App } from 'supertest/types';
import type { OpenAPIObject } from '@nestjs/swagger';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuthRepository } from '../src/auth/auth.repository';
import { ReportService } from '../src/reports/report.service';
import { configureApp } from '../src/config/configure-app';
import { configureSwagger } from '../src/config/swagger';
import { MemoryAuthRepository } from './support/memory-auth.repository';
import { authEnvironment } from './support/auth-app';

const paths = [
  'teacher/reports/overview',
  ...[
    'summary',
    'students',
    'students/student1',
    'assignments',
    'attendance',
    'learning',
  ].map((p) => `classrooms/class1/reports/${p}`),
];
describe('Teacher Reports HTTP guards/DTO/Swagger (offline service double)', () => {
  const auth = new MemoryAuthRepository(),
    config = authEnvironment();
  const tokens = new Map<string, string>();
  const methods = {
    overview: jest.fn(),
    summary: jest.fn(),
    students: jest.fn(),
    student: jest.fn(),
    assignments: jest.fn(),
    attendance: jest.fn(),
    learning: jest.fn(),
  };
  let app: INestApplication<App>;
  const call = (path: string, role = 'TEACHER') => {
    const req = request(app.getHttpServer())
      .get('/api/v1/' + path)
      .set('X-Request-ID', 'reports-http');
    const token = tokens.get(role);
    return token ? req.set('Authorization', 'Bearer ' + token) : req;
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService(config))
      .overrideProvider(AuthRepository)
      .useValue(auth)
      .overrideProvider(ReportService)
      .useValue(methods)
      .compile();
    app = module.createNestApplication<INestApplication<App>>();
    configureApp(app, config);
    configureSwagger(app, config);
    await app.init();
    for (const role of ['TEACHER', 'STUDENT', 'ADMIN'] as const) {
      const user = await auth.register(
        `${role.toLowerCase()}@example.test`,
        'disabled-test-account',
        'Synthetic report fixture',
      );
      auth.users.get(user.id)!.role = role;
      tokens.set(
        role,
        await new JwtService().signAsync(
          { tokenUse: 'access', role: 'TEACHER' },
          {
            subject: user.id,
            secret: config.AUTH!.secret,
            issuer: config.AUTH!.issuer,
            audience: config.AUTH!.audience,
            expiresIn: 300,
          },
        ),
      );
    }
  });
  beforeEach(() => {
    jest.resetAllMocks();
    Object.values(methods).forEach((fn) => fn.mockResolvedValue({}));
  });
  afterAll(async () => app.close());
  it.each(paths)('requires auth for %s', async (p) => {
    const r = await call(p, 'anonymous').expect(401);
    expect(r.body).toMatchObject({
      success: false,
      error: { code: 'UNAUTHORIZED', details: [] },
      requestId: 'reports-http',
    });
  });
  it.each(paths)(
    'denies STUDENT and ADMIN despite forged teacher claim for %s',
    async (p) => {
      for (const role of ['STUDENT', 'ADMIN']) await call(p, role).expect(403);
    },
  );
  it.each(paths)('allows TEACHER and returns no-store for %s', async (p) => {
    const r = await call(p).expect(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.headers['x-request-id']).toBe('reports-http');
    expect(r.body).toMatchObject({ success: true });
  });
  it.each([
    '?teacherId=foreign',
    '?studentId=foreign',
    '?from=2026-02-30',
    '?from=2026-01-01T00:00:00%2B07:00',
    '?page=0',
    '?limit=51',
    '?level=C3',
    '?topicId=../private',
  ])('rejects invalid learning query %s', async (q) => {
    await call(paths[6] + q).expect(400);
    expect(methods.learning).not.toHaveBeenCalled();
  });
  it('rejects malformed IDs and returns the same safe not-found error', async () => {
    await call('classrooms/invalid!id/reports/summary').expect(400);
    methods.summary.mockRejectedValue(new NotFoundException());
    const r = await call(paths[1]).expect(404);
    expect(r.body).toMatchObject({
      error: { code: 'NOT_FOUND', details: [] },
      requestId: 'reports-http',
    });
  });
  it('returns unavailable errors rather than fabricated zero metrics', async () => {
    methods.overview.mockRejectedValue(
      new ServiceUnavailableException('private configuration'),
    );
    const r = await call(paths[0]).expect(503);
    expect(JSON.stringify(r.body)).not.toContain('private configuration');
  });
  it('documents all seven paths, typed responses, guards, filters and errors', async () => {
    const r = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    const doc = r.body as OpenAPIObject;
    const reportPaths = Object.keys(doc.paths).filter((p) =>
      p.includes('/reports/'),
    );
    expect(reportPaths).toHaveLength(7);
    for (const path of reportPaths) {
      const op = doc.paths[path].get!;
      expect(op.security).toEqual([{ accessToken: [] }]);
      expect(op.responses['200']).toHaveProperty(
        'content.application/json.schema.properties.data',
      );
      for (const code of ['400', '401', '403', '404', '500', '503'])
        expect(op.responses).toHaveProperty(code);
    }
    expect(doc.components?.schemas).toHaveProperty('ReportSummaryDto');
    expect(doc.components?.schemas).toHaveProperty('ReportLearningDto');
  });
});

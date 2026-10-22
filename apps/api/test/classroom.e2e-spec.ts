import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { NotFoundException, type INestApplication } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { App } from 'supertest/types';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuthRepository } from '../src/auth/auth.repository';
import { ClassroomRepository } from '../src/classrooms/classroom.repository';
import { hashJoinCode } from '../src/classrooms/classroom.service';
import { configureApp } from '../src/config/configure-app';
import { configureSwagger } from '../src/config/swagger';
import { MemoryAuthRepository } from './support/memory-auth.repository';
import { authEnvironment } from './support/auth-app';

export const teacherRoutes = [
  ['post', 'classrooms'],
  ['get', 'classrooms'],
  ['get', 'classrooms/class1'],
  ['get', 'classrooms/class1/members'],
  ['patch', 'classrooms/class1'],
  ['post', 'classrooms/class1/archive'],
  ['post', 'classrooms/class1/unarchive'],
  ['post', 'classrooms/class1/join-code/rotate'],
  ['post', 'classrooms/class1/join-code/disable'],
  ['post', 'classrooms/class1/members/member1/remove'],
] as const;
const studentRoutes = [
  ['post', 'student/classrooms/join'],
  ['get', 'student/classrooms'],
  ['get', 'student/classrooms/class1'],
] as const;
describe('Classroom real HTTP guards/DTOs/envelopes (offline repository double)', () => {
  let app: INestApplication<App>;
  const auth = new MemoryAuthRepository();
  const config = authEnvironment();
  const tokens = new Map<string, string>();
  const ids = new Map<string, string>();
  const tx = {
    owned: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    audit: jest.fn(),
    remove: jest.fn(),
    eligibleCode: jest.fn(),
    join: jest.fn(),
  };
  const repo = {
    transaction: (run: (value: typeof tx) => unknown) => run(tx),
    list: jest.fn().mockResolvedValue({ rows: [], total: 0 }),
    roster: jest.fn().mockResolvedValue({ rows: [], total: 0 }),
    studentList: jest.fn().mockResolvedValue({ rows: [], total: 0 }),
    studentDetail: jest.fn().mockRejectedValue(new NotFoundException()),
  };
  const call = (
    method: 'get' | 'post' | 'patch',
    path: string,
    role = 'TEACHER',
  ) => {
    const r = request(app.getHttpServer())
      [method]('/api/v1/' + path)
      .set('Origin', config.WEB_ORIGIN)
      .set('X-Request-ID', 'classroom-http');
    const token = tokens.get(role);
    return token ? r.set('Authorization', 'Bearer ' + token) : r;
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService(config))
      .overrideProvider(AuthRepository)
      .useValue(auth)
      .overrideProvider(ClassroomRepository)
      .useValue(repo)
      .compile();
    app = module.createNestApplication<INestApplication<App>>();
    configureApp(app, config);
    configureSwagger(app, config);
    await app.init();
    for (const role of ['TEACHER', 'STUDENT', 'ADMIN'] as const) {
      const user = await auth.register(
        role.toLowerCase() + '@example.test',
        'disabled-test-hash',
        'Synthetic classroom fixture',
      );
      auth.users.get(user.id)!.role = role;
      ids.set(role, user.id);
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
    jest.clearAllMocks();
    tx.owned.mockReset().mockResolvedValue({ id: 'class1', status: 'ACTIVE' });
  });
  afterAll(async () => app.close());
  it.each([...teacherRoutes, ...studentRoutes])(
    '%s %s rejects anonymous',
    async (method, route) => {
      const r = await call(method, route, 'anonymous').expect(401);
      expect(r.body).toMatchObject({
        success: false,
        error: { code: 'UNAUTHORIZED', details: [] },
        requestId: 'classroom-http',
      });
    },
  );
  it.each(teacherRoutes)(
    '%s %s forbids STUDENT/ADMIN even with signed TEACHER claim',
    async (method, route) => {
      for (const role of ['STUDENT', 'ADMIN'])
        await call(method, route, role).expect(403);
    },
  );
  it.each(studentRoutes)(
    '%s %s forbids staff self enrollment or student reads',
    async (method, route) => {
      for (const role of ['TEACHER', 'ADMIN'])
        await call(method, route, role).expect(403);
    },
  );
  it('uses authenticated owner for creation and paginated list, excluding caller privileges', async () => {
    tx.create.mockResolvedValueOnce({ id: 'class1' });
    await call('post', 'classrooms')
      .send({ name: ' Test ', targetCefrLevel: 'PRE_A1' })
      .expect(201);
    expect(tx.create).toHaveBeenCalledWith(ids.get('TEACHER'), {
      name: 'Test',
      targetCefrLevel: 'PRE_A1',
    });
    const r = await call(
      'get',
      'classrooms?page=2&limit=1&status=ARCHIVED',
    ).expect(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body).toMatchObject({
      success: true,
      data: [],
      meta: { page: 2, limit: 1, total: 0, totalPages: 0 },
    });
    expect(repo.list).toHaveBeenCalledWith(ids.get('TEACHER'), {
      page: 2,
      limit: 1,
      status: 'ARCHIVED',
    });
  });
  it.each([
    { teacherId: 'foreign' },
    { role: 'ADMIN' },
    { name: '' },
    { name: null },
    { name: ' '.repeat(2) },
    { name: 'x'.repeat(161) },
    { targetCefrLevel: 'C3' },
    { description: 'x'.repeat(1001) },
  ])('rejects invalid create data %#', async (extra) => {
    await call('post', 'classrooms')
      .send({ name: 'Class', ...extra })
      .expect(400);
    expect(tx.create).not.toHaveBeenCalled();
  });
  it.each([
    'page=0',
    'page=100001',
    'limit=51',
    'limit=x',
    'status=INVALID',
    'teacherId=foreign',
    'role=ADMIN',
  ])('rejects pagination/query %s', async (query) => {
    await call('get', 'classrooms?' + query).expect(400);
  });
  it('validates update and empty action bodies; trusted Origin remains required', async () => {
    await call('patch', 'classrooms/class1').send({ name: null }).expect(400);
    await call('patch', 'classrooms/class1')
      .send({ teacherId: 'foreign' })
      .expect(400);
    await call('post', 'classrooms/class1/archive')
      .send({ role: 'ADMIN' })
      .expect(400);
    await call('post', 'classrooms')
      .set('Origin', 'https://foreign.example.invalid')
      .send({ name: 'Class' })
      .expect(403);
    await call('post', 'classrooms')
      .set('Sec-Fetch-Site', 'cross-site')
      .send({ name: 'Class' })
      .expect(403);
  });
  it('returns a stable empty roster envelope without invoking mutation transactions', async () => {
    const body = {
      success: true,
      message: 'Request completed successfully',
      data: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    };
    for (let i = 0; i < 5; i++) {
      const response = await call(
        'get',
        'classrooms/class1/members?page=1&limit=20',
      ).expect(200);
      expect(response.body).toEqual(body);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.headers.location).toBeUndefined();
    }
    expect(repo.roster).toHaveBeenCalledTimes(5);
    expect(repo.roster).toHaveBeenLastCalledWith(ids.get('TEACHER'), 'class1', {
      page: 1,
      limit: 20,
    });
    expect(tx.owned).not.toHaveBeenCalled();
    expect(tx.update).not.toHaveBeenCalled();
    expect(tx.audit).not.toHaveBeenCalled();
    expect(tx.eligibleCode).not.toHaveBeenCalled();
  });
  it.each(['limit=100', 'page=0', 'status=ACTIVE'])(
    'rejects invalid roster query %s before reading persistence',
    async (query) => {
      await call('get', `classrooms/class1/members?${query}`).expect(400);
      expect(repo.roster).not.toHaveBeenCalled();
    },
  );
  it('preserves a database failure as sanitized500 instead of a successful empty roster', async () => {
    repo.roster.mockRejectedValueOnce(
      new Error('private-roster-driver-marker'),
    );
    const response = await call(
      'get',
      'classrooms/class1/members?page=1&limit=20',
    ).expect(500);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'INTERNAL_SERVER_ERROR' },
      requestId: 'classroom-http',
    });
    expect(JSON.stringify(response.body)).not.toContain(
      'private-roster-driver-marker',
    );
    expect(response.body).not.toHaveProperty('meta');
    expect(tx.update).not.toHaveBeenCalled();
    expect(tx.audit).not.toHaveBeenCalled();
  });
  it.each(['rotate', 'disable'])(
    'protects join-code %s from untrusted Origin and Fetch Metadata',
    async (action) => {
      await call('post', `classrooms/class1/join-code/${action}`)
        .set('Origin', 'https://foreign.example.invalid')
        .send({})
        .expect(403);
      await call('post', `classrooms/class1/join-code/${action}`)
        .set('Sec-Fetch-Site', 'cross-site')
        .send({})
        .expect(403);
      expect(tx.update).not.toHaveBeenCalled();
      expect(tx.audit).not.toHaveBeenCalled();
    },
  );
  it.each(
    teacherRoutes.filter(
      ([, path]) => path.includes('/class1') && !path.endsWith('/members'),
    ),
  )(
    '%s %s stops at privacy-safe foreign-class lookup',
    async (method, path) => {
      tx.owned.mockRejectedValueOnce(new NotFoundException());
      const r = await call(method, path).send({}).expect(404);
      expect(r.body).toMatchObject({
        error: { code: 'NOT_FOUND', details: [] },
      });
      expect(tx.update).not.toHaveBeenCalled();
      expect(tx.remove).not.toHaveBeenCalled();
    },
  );
  it('documents all protected classroom operations and success envelopes', async () => {
    const r = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    const doc = r.body as {
      paths: Record<
        string,
        Record<
          string,
          { security: unknown; responses: Record<string, unknown> }
        >
      >;
    };
    expect(doc.paths['/api/v1/classrooms'].get.security).toEqual([
      { accessToken: [] },
    ]);
    expect(doc.paths['/api/v1/classrooms'].post.responses['201']).toBeDefined();
    expect(JSON.stringify(doc)).not.toContain('joinCodeHash');
  });
  it('normalizes body code and rate limits join attempts, including invalid input; no raw-code logs', async () => {
    const code = randomBytes(16).toString('hex');
    tx.eligibleCode.mockResolvedValue(null);
    const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    const error = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    try {
      await call('post', 'student/classrooms/join', 'STUDENT')
        .send({ code: ` ${code.toUpperCase()} ` })
        .expect(404);
      expect(tx.eligibleCode).toHaveBeenCalledWith(
        hashJoinCode(code),
        expect.any(Date),
      );
      await call('post', 'student/classrooms/join', 'STUDENT')
        .send({ code, studentId: 'foreign' })
        .expect(400);
      for (let i = 0; i < 8; i++)
        await call('post', 'student/classrooms/join', 'STUDENT')
          .send({ code })
          .expect(404);
      await call('post', 'student/classrooms/join', 'STUDENT')
        .send({ code })
        .expect(429);
      expect(
        JSON.stringify([...log.mock.calls, ...error.mock.calls]),
      ).not.toContain(code);
    } finally {
      log.mockRestore();
      error.mockRestore();
    }
  });
});

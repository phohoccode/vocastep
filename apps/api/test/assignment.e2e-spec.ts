import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { NotFoundException, type INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import type { OpenAPIObject } from '@nestjs/swagger';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuthRepository } from '../src/auth/auth.repository';
import { AssignmentService } from '../src/assignments/assignment.service';
import { configureApp } from '../src/config/configure-app';
import { configureSwagger } from '../src/config/swagger';
import { MemoryAuthRepository } from './support/memory-auth.repository';
import { authEnvironment } from './support/auth-app';

const routes = [
  ['get', 'teacher/assignments'],
  ['post', 'teacher/assignments'],
  ['get', 'teacher/assignments/assignment1'],
  ['patch', 'teacher/assignments/assignment1'],
  ['post', 'teacher/assignments/assignment1/publish'],
  ['post', 'teacher/assignments/assignment1/archive'],
  ['get', 'teacher/assignments/assignment1/results'],
] as const;
const learnerRoutes = [
  ['get', 'learner/assignments'],
  ['get', 'learner/assignments/assignment1'],
  ['post', 'learner/assignments/assignment1/start'],
] as const;
describe('Assignments HTTP auth/validation/Swagger (offline service double)', () => {
  let app: INestApplication<App>;
  const auth = new MemoryAuthRepository(),
    config = authEnvironment();
  const tokens = new Map<string, string>(),
    ids = new Map<string, string>();
  const methods = {
    create: jest.fn(),
    list: jest.fn(),
    detail: jest.fn(),
    update: jest.fn(),
    publish: jest.fn(),
    archive: jest.fn(),
    results: jest.fn(),
    learnerList: jest.fn(),
    learnerDetail: jest.fn(),
    start: jest.fn(),
  };
  const call = (
    method: 'get' | 'post' | 'patch',
    route: string,
    role = 'TEACHER',
  ) => {
    const r = request(app.getHttpServer())
      [method]('/api/v1/' + route)
      .set('Origin', config.WEB_ORIGIN)
      .set('X-Request-ID', 'assignment-http');
    const token = tokens.get(role);
    return token ? r.set('Authorization', 'Bearer ' + token) : r;
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService(config))
      .overrideProvider(AuthRepository)
      .useValue(auth)
      .overrideProvider(AssignmentService)
      .useValue(methods)
      .compile();
    app = module.createNestApplication<INestApplication<App>>();
    configureApp(app, config);
    configureSwagger(app, config);
    await app.init();
    for (const role of ['TEACHER', 'STUDENT', 'ADMIN'] as const) {
      const user = await auth.register(
        role.toLowerCase() + '@example.test',
        'disabled-test-account',
        'Synthetic fixture',
      );
      auth.users.get(user.id)!.role = role;
      ids.set(role, user.id);
      tokens.set(
        role,
        await new JwtService().signAsync(
          { tokenUse: 'access', role: 'ADMIN' },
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
  beforeEach(() => jest.clearAllMocks());
  afterAll(async () => app.close());
  it.each([...routes, ...learnerRoutes])(
    '%s %s requires authenticated identity',
    async (method, path) => {
      const r = await call(method, path, 'anonymous').expect(401);
      expect(r.body).toMatchObject({
        success: false,
        error: { code: 'UNAUTHORIZED', details: [] },
        requestId: 'assignment-http',
      });
    },
  );
  it.each(routes)('%s %s forbids STUDENT and ADMIN', async (method, path) => {
    for (const role of ['STUDENT', 'ADMIN'])
      await call(method, path, role).expect(403);
  });
  it.each(learnerRoutes)('%s %s forbids staff', async (method, path) => {
    for (const role of ['TEACHER', 'ADMIN'])
      await call(method, path, role).expect(403);
  });
  it.each(['inactive', 'deleted'] as const)(
    'rejects a %s Teacher even with a signed access token',
    async (state) => {
      const id = ids.get('TEACHER')!;
      const user = auth.users.get(id)!;
      try {
        if (state === 'inactive') user.status = 'INACTIVE';
        else auth.users.delete(id);
        await call('get', 'teacher/assignments').expect(401);
        await call('post', 'teacher/assignments').send({}).expect(401);
        expect(methods.list).not.toHaveBeenCalled();
        expect(methods.create).not.toHaveBeenCalled();
      } finally {
        user.status = 'ACTIVE';
        auth.users.set(id, user);
      }
    },
  );
  it.each(['title', 'topicId', 'targetCefrLevel'])(
    'requires create field %s',
    async (field) => {
      const body: Record<string, unknown> = {
        title: 'Task',
        topicId: 'topic1',
        targetCefrLevel: 'A1',
      };
      delete body[field];
      await call('post', 'teacher/assignments').send(body).expect(400);
      expect(methods.create).not.toHaveBeenCalled();
    },
  );
  it.each([
    { title: '' },
    { title: ' '.repeat(2) },
    { title: null },
    { title: 'a'.repeat(161) },
    { instructions: 'a'.repeat(2001) },
    { targetCefrLevel: 'C3' },
    { topicId: '../unsafe' },
    { dueAt: 'not-a-date' },
    { dueAt: '2027-01-01' },
    { dueAt: '2027-01-01T00:00:00+07:00' },
    { maxRuns: 0 },
    { maxRuns: 6 },
    { maxRuns: null },
    { maxRuns: 1.1 },
    { passPercent: 101 },
    { passPercent: -1 },
    { classroomIds: ['same', 'same'] },
    { studentIds: ['same', 'same'] },
    { classroomIds: null },
    { studentIds: [123] },
    { teacherId: 'foreign' },
    { score: 100 },
    { status: 'PUBLISHED' },
    { role: 'ADMIN' },
  ])('rejects malformed/trust-sensitive create %#', async (extra) => {
    await call('post', 'teacher/assignments')
      .send({
        title: 'Task',
        topicId: 'topic1',
        targetCefrLevel: 'A1',
        ...extra,
      })
      .expect(400);
    expect(methods.create).not.toHaveBeenCalled();
  });
  it.each([
    'page=0',
    'page=100001',
    'limit=51',
    'limit=1.5',
    'status=INVALID',
    'search=' + 'x'.repeat(101),
    'teacherId=foreign',
    'classroomId=../bad',
  ])('rejects list query %s', async (q) => {
    await call('get', 'teacher/assignments?' + q).expect(400);
  });
  it('accepts canonical filters, passes only DB identity and emits no-store success', async () => {
    methods.list.mockResolvedValueOnce([]);
    const r = await call(
      'get',
      'teacher/assignments?status=DRAFT&page=2&limit=1&classroomId=class1&topicId=topic1&search=Task',
    ).expect(200);
    expect(methods.list).toHaveBeenCalledWith(ids.get('TEACHER'), {
      status: 'DRAFT',
      page: 2,
      limit: 1,
      classroomId: 'class1',
      topicId: 'topic1',
      search: 'Task',
    });
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body).toMatchObject({ success: true, data: [] });
  });
  it('validates patch and empty action DTOs, preserves origin protection', async () => {
    await call('patch', 'teacher/assignments/assignment1')
      .send({ title: null })
      .expect(400);
    await call('post', 'teacher/assignments/assignment1/publish')
      .send({ score: 100 })
      .expect(400);
    await call('post', 'teacher/assignments/assignment1/archive')
      .set('Origin', 'https://foreign.example.invalid')
      .send({})
      .expect(403);
    await call('post', 'teacher/assignments/assignment1/archive')
      .set('Sec-Fetch-Site', 'cross-site')
      .send({})
      .expect(403);
  });
  it('cannot send score, identity, arbitrary session or completion to start', async () => {
    for (const data of [
      { score: 100 },
      { studentId: 'other' },
      { assignmentId: 'other' },
      { status: 'COMPLETED' },
      { sessionId: 'other' },
      { retry: 'true' },
    ])
      await call('post', 'learner/assignments/assignment1/start', 'STUDENT')
        .send(data)
        .expect(400);
    await call('post', 'learner/assignments/assignment1/start', 'STUDENT')
      .send({ retry: true })
      .expect(200);
    expect(methods.start).toHaveBeenCalledWith(
      ids.get('STUDENT'),
      'assignment1',
      true,
    );
  });
  it('uses safe 404 response for inaccessible assignment without leaking internals', async () => {
    methods.learnerDetail.mockRejectedValueOnce(
      new NotFoundException('private resource detail'),
    );
    const r = await call(
      'get',
      'learner/assignments/assignment1',
      'STUDENT',
    ).expect(404);
    expect(r.body).toMatchObject({
      error: { code: 'NOT_FOUND', details: [] },
      requestId: 'assignment-http',
    });
    expect(JSON.stringify(r.body)).not.toContain('private resource');
  });
  it('documents all canonical routes, typed envelopes and no assignment score-write contract', async () => {
    const r = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    const doc = r.body as OpenAPIObject;
    for (const [method, route] of [...routes, ...learnerRoutes]) {
      const op =
        doc.paths['/api/v1/' + route.replace('assignment1', '{assignmentId}')][
          method
        ]!;
      expect(op.security).toEqual([{ accessToken: [] }]);
      expect(op.responses['401']).toBeDefined();
    }
    expect(doc.components?.schemas).toHaveProperty('AssignmentProgressDto');
    expect(doc.components?.schemas).toHaveProperty('CreateAssignmentDto');
  });
});

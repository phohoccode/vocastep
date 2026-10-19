import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { NotFoundException, type INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import type { OpenAPIObject } from '@nestjs/swagger';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuthRepository } from '../src/auth/auth.repository';
import { AttendanceService } from '../src/attendance/attendance.service';
import { configureApp } from '../src/config/configure-app';
import { configureSwagger } from '../src/config/swagger';
import { MemoryAuthRepository } from './support/memory-auth.repository';
import { authEnvironment } from './support/auth-app';

const teacherRoutes = [
  ['post', 'classrooms/class1/attendance-sessions'],
  ['get', 'classrooms/class1/attendance-sessions'],
  ['get', 'attendance-sessions'],
  ['get', 'attendance-sessions/meeting1'],
  ['patch', 'attendance-sessions/meeting1/records/student1'],
  ['patch', 'attendance-sessions/meeting1/close'],
] as const;
describe('Attendance HTTP auth/DTO/Swagger (offline service double)', () => {
  const auth = new MemoryAuthRepository(),
    config = authEnvironment();
  const tokens = new Map<string, string>(),
    ids = new Map<string, string>();
  const methods = {
    create: jest.fn(),
    list: jest.fn(),
    detail: jest.fn(),
    mark: jest.fn(),
    close: jest.fn(),
    history: jest.fn(),
  };
  let app: INestApplication<App>;
  const call = (
    method: 'get' | 'post' | 'patch',
    route: string,
    role = 'TEACHER',
  ) => {
    const r = request(app.getHttpServer())
      [method]('/api/v1/' + route)
      .set('Origin', config.WEB_ORIGIN)
      .set('X-Request-ID', 'attendance-http');
    const token = tokens.get(role);
    return token ? r.set('Authorization', 'Bearer ' + token) : r;
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService(config))
      .overrideProvider(AuthRepository)
      .useValue(auth)
      .overrideProvider(AttendanceService)
      .useValue(methods)
      .compile();
    app = module.createNestApplication<INestApplication<App>>();
    configureApp(app, config);
    configureSwagger(app, config);
    await app.init();
    for (const role of ['TEACHER', 'STUDENT', 'ADMIN'] as const) {
      const u = await auth.register(
        role.toLowerCase() + '@example.test',
        'disabled-test-account',
        'Synthetic fixture',
      );
      auth.users.get(u.id)!.role = role;
      ids.set(role, u.id);
      tokens.set(
        role,
        await new JwtService().signAsync(
          { tokenUse: 'access', role: 'ADMIN' },
          {
            subject: u.id,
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
    methods.create.mockResolvedValue({ id: 'meeting1' });
    methods.mark.mockResolvedValue({ status: 'PRESENT' });
    methods.close.mockResolvedValue({ status: 'CLOSED' });
  });
  afterAll(async () => app.close());
  it.each([...teacherRoutes, ['get', 'student/attendance'] as const])(
    '%s %s requires authenticated identity',
    async (m, p) => {
      const r = await call(m, p, 'anonymous').expect(401);
      expect(r.body).toMatchObject({
        success: false,
        error: { code: 'UNAUTHORIZED', details: [] },
        requestId: 'attendance-http',
      });
    },
  );
  it.each(teacherRoutes)('%s %s denies STUDENT and ADMIN', async (m, p) => {
    for (const role of ['STUDENT', 'ADMIN']) await call(m, p, role).expect(403);
  });
  it.each(['TEACHER', 'ADMIN'])('student history denies %s', async (role) => {
    await call('get', 'student/attendance', role).expect(403);
  });
  it('normalizes title, uses authenticated identity, safe envelope and no-store', async () => {
    const body = { title: ' Meeting ', startsAt: '2026-10-19T08:00:00.123Z' };
    const r = await call('post', teacherRoutes[0][1]).send(body).expect(201);
    expect(methods.create).toHaveBeenCalledWith(ids.get('TEACHER'), 'class1', {
      ...body,
      title: 'Meeting',
    });
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.headers['x-request-id']).toBe('attendance-http');
    expect(r.body).toMatchObject({ success: true, data: { id: 'meeting1' } });
  });
  it.each([
    { title: '' },
    { title: null },
    { title: 'x'.repeat(161) },
    { startsAt: '2026-02-30T08:00:00Z' },
    { startsAt: '2026-10-19' },
    { startsAt: '2026-10-19T08:00:00+07:00' },
    { startsAt: '2026-10-19T08:00:00.1234Z' },
    { startsAt: '0001-01-01T00:00:00Z' },
    { teacherId: 'foreign' },
    { status: 'CLOSED' },
  ])('rejects malformed or untrusted creation fields %j', async (fields) => {
    await call('post', teacherRoutes[0][1])
      .send({ title: 'Meeting', startsAt: '2026-10-19T08:00:00Z', ...fields })
      .expect(400);
    expect(methods.create).not.toHaveBeenCalled();
  });
  it.each(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'])(
    'accepts explicit %s and trims note',
    async (status) => {
      await call('patch', teacherRoutes[4][1])
        .send({ status, note: ' Note ' })
        .expect(200);
      expect(methods.mark).toHaveBeenCalledWith(
        ids.get('TEACHER'),
        'meeting1',
        'student1',
        { status, note: 'Note' },
      );
    },
  );
  it.each([
    { status: 'UNMARKED' },
    { status: null },
    { status: 'present' },
    { note: 'Only note' },
    { status: 'ABSENT', note: 'x'.repeat(501) },
    { status: 'PRESENT', studentId: 'foreign' },
    { status: 'PRESENT', markedById: 'admin' },
    { status: 'PRESENT', role: 'ADMIN' },
  ])('rejects invalid record input %j', async (body) => {
    await call('patch', teacherRoutes[4][1]).send(body).expect(400);
    expect(methods.mark).not.toHaveBeenCalled();
  });
  it('accepts null note but never bulk close marking', async () => {
    await call('patch', teacherRoutes[4][1])
      .send({ status: 'PRESENT', note: null })
      .expect(200);
    await call('patch', teacherRoutes[5][1])
      .send({ markUnmarkedAbsent: true })
      .expect(400);
    expect(methods.close).not.toHaveBeenCalled();
    await call('patch', teacherRoutes[5][1]).send({}).expect(200);
  });
  it('rejects untrusted origin and cross-site writes', async () => {
    await call('patch', teacherRoutes[5][1])
      .set('Origin', 'https://foreign.example.invalid')
      .send({})
      .expect(403);
    await call('patch', teacherRoutes[5][1])
      .set('Sec-Fetch-Site', 'cross-site')
      .send({})
      .expect(403);
    await call('patch', teacherRoutes[5][1])
      .unset('Origin')
      .send({})
      .expect(403);
    expect(methods.close).not.toHaveBeenCalled();
  });
  it.each(['?page=0', '?limit=51', '?status=INVALID', '?studentId=foreign'])(
    'rejects invalid overview query %s',
    async (q) => {
      await call('get', 'attendance-sessions' + q).expect(400);
    },
  );
  it('validates IDs and student-history query; uses principal student only', async () => {
    await call('get', 'attendance-sessions/' + 'x'.repeat(31)).expect(400);
    await call('get', 'student/attendance?studentId=foreign', 'STUDENT').expect(
      400,
    );
    await call('get', 'student/attendance?page=2&limit=1', 'STUDENT').expect(
      200,
    );
    expect(methods.history).toHaveBeenCalledWith(ids.get('STUDENT'), {
      page: 2,
      limit: 1,
    });
  });
  it('preserves safe foreign-resource 404', async () => {
    methods.detail.mockRejectedValueOnce(new NotFoundException());
    const r = await call('get', 'attendance-sessions/foreign').expect(404);
    expect(r.body).toMatchObject({
      success: false,
      error: { code: 'NOT_FOUND', details: [] },
      requestId: 'attendance-http',
    });
  });
  it('documents canonical routes, status enums, nullable records and own-history schema', async () => {
    const r = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    const d = r.body as OpenAPIObject;
    for (const [m, p] of teacherRoutes) {
      const path = p
        .replace('class1', '{classroomId}')
        .replace('meeting1', '{sessionId}')
        .replace('student1', '{studentId}');
      expect(d.paths['/api/v1/' + path][m]?.security).toEqual([
        { accessToken: [] },
      ]);
    }
    expect(d.components?.schemas?.MarkAttendanceDto).toMatchObject({
      required: ['status'],
      properties: {
        status: { enum: ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] },
      },
    });
    expect(d.components?.schemas?.AttendanceRosterItemDto).toMatchObject({
      properties: { record: { nullable: true } },
    });
    expect(
      JSON.stringify(d.components?.schemas?.AttendanceHistoryDto),
    ).not.toContain('studentId');
  });
});

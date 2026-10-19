import assert from 'node:assert/strict';
import { it } from 'node:test';
import { randomBytes } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { verifiedTestDatabaseService } from './support/database-client';
import { authApp, authEnvironment } from './support/auth-app';
import { hashJoinCode } from '../src/classrooms/classroom.service';
import { ClassroomRepository } from '../src/classrooms/classroom.repository';

interface ClassroomBody {
  success: boolean;
  data: {
    id: string;
    code: string;
    classroomId: string;
    name: string;
    status: string;
    joinCodeEnabled: boolean;
    _count: { memberships: number };
    classroom: { id: string; status: string };
  };
  error: { code: string };
  meta: { total: number };
}
const body = (r: request.Response) => r.body as ClassroomBody;

void it('Classroom real HTTP/Prisma: tenant isolation, code lifecycle, persistence, constraints and concurrent membership integrity', async () => {
  const service = await verifiedTestDatabaseService();
  const db = service.client;
  const config = authEnvironment();
  const app = await authApp(config, undefined, service);
  const namespace = 'cls-' + randomBytes(6).toString('hex');
  const users: string[] = [];
  const classes: string[] = [];
  const tokens = new Map<string, string>();
  let stage = 'setup';
  const call = (
    method: 'get' | 'post' | 'patch',
    path: string,
    role = 'teacherA',
    data?: object,
  ) => {
    const r = request(app.getHttpServer())
      [method]('/api/v1/' + path)
      .set('Origin', config.WEB_ORIGIN)
      .set('X-Request-ID', 'classroom-db');
    const token = tokens.get(role);
    if (token) r.set('Authorization', 'Bearer ' + token);
    if (data) r.send(data);
    return r;
  };
  const expectStatus = async (r: request.Test, status: number) => {
    const response = await r;
    assert.equal(response.status, status, `status at ${stage}`);
    return response;
  };
  const rotate = async (id: string) =>
    body(
      await expectStatus(
        call('post', `classrooms/${id}/join-code/rotate`),
        200,
      ),
    ).data.code;
  const join = (code: string, role = 'studentA') =>
    call('post', 'student/classrooms/join', role, { code });
  const safe = (r: request.Response, code?: string) => {
    const serialized = JSON.stringify(r.body);
    assert.equal(
      /joinCodeHash|passwordHash|refreshToken|tokenHash|@example/.test(
        serialized,
      ),
      false,
    );
    if (code) assert.equal(serialized.includes(code), false);
  };
  try {
    for (const [alias, role] of [
      ['teacherA', 'TEACHER'],
      ['teacherB', 'TEACHER'],
      ['studentA', 'STUDENT'],
      ['studentB', 'STUDENT'],
      ['admin', 'ADMIN'],
    ] as const) {
      const id = randomBytes(12).toString('hex');
      users.push(id);
      await db.user.create({
        data: {
          id,
          email: `${namespace}-${alias.toLowerCase()}@example.test`,
          displayName: 'Synthetic classroom fixture',
          passwordHash: 'disabled-test-account',
          role,
        },
      });
      tokens.set(
        alias,
        await new JwtService().signAsync(
          { tokenUse: 'access', role: 'ADMIN' },
          {
            subject: id,
            secret: config.AUTH!.secret,
            issuer: config.AUTH!.issuer,
            audience: config.AUTH!.audience,
            expiresIn: 300,
          },
        ),
      );
    }
    stage = 'create';
    for (const [role, name] of [
      ['teacherA', 'First class'],
      ['teacherB', 'Other class'],
    ] as const) {
      const r = await expectStatus(
        call('post', 'classrooms', role, { name, targetCefrLevel: 'PRE_A1' }),
        201,
      );
      classes.push(body(r).data.id);
      safe(r);
      assert.equal(body(r).data.joinCodeEnabled, false);
    }
    const [id, foreign] = classes;
    stage = 'atomic audit rollback';
    let rolledBackId = '';
    await assert.rejects(
      new ClassroomRepository(service).transaction(async (tx) => {
        const classroom = await tx.create(users[0], {
          name: 'Rollback fixture',
        });
        rolledBackId = classroom.id;
        classes.push(classroom.id);
        await tx.audit(
          'missing-fixture-actor',
          'classroom.create',
          classroom.id,
        );
      }),
    );
    assert.equal(await db.classroom.count({ where: { id: rolledBackId } }), 0);
    stage = 'owner CRUD and pagination';
    const list = await expectStatus(
      call('get', 'classrooms?page=1&limit=1'),
      200,
    );
    assert.equal(body(list).meta.total, 1);
    safe(list);
    await expectStatus(call('get', `classrooms/${id}`), 200);
    const updated = await expectStatus(
      call('patch', `classrooms/${id}`, 'teacherA', {
        name: 'Renamed',
        description: 'Owned class',
        targetCefrLevel: 'B1',
      }),
      200,
    );
    assert.equal(body(updated).data.name, 'Renamed');
    await expectStatus(
      call('post', 'classrooms', 'anonymous', { name: 'No' }),
      401,
    );
    await expectStatus(
      call('post', 'classrooms', 'studentA', { name: 'No' }),
      403,
    );
    await expectStatus(
      call('post', 'classrooms', 'admin', { name: 'No' }),
      403,
    );
    await expectStatus(
      call('patch', `classrooms/${id}`, 'teacherA', { teacherId: users[1] }),
      400,
    );
    await expectStatus(call('get', 'classrooms?limit=51'), 400);
    await expectStatus(
      call('get', `student/classrooms/${id}`, 'studentB'),
      404,
    );

    stage = 'cross-tenant read/mutations';
    for (const [method, suffix, data] of [
      ['get', '', undefined],
      ['get', '/members', undefined],
      ['patch', '', { name: 'Hijack' }],
      ['post', '/archive', {}],
      ['post', '/unarchive', {}],
      ['post', '/join-code/rotate', {}],
      ['post', '/join-code/disable', {}],
    ] as const)
      await expectStatus(
        call(method, `classrooms/${foreign}${suffix}`, 'teacherA', data),
        404,
      );
    assert.equal(
      (await db.classroom.findUniqueOrThrow({ where: { id: foreign } })).name,
      'Other class',
    );

    stage = 'join valid, normalization and concurrent duplicate';
    const firstCode = await rotate(id);
    assert.equal(/^[a-f0-9]{32}$/.test(firstCode), true);
    const stored = await db.classroom.findUniqueOrThrow({ where: { id } });
    assert.equal(stored.joinCodeHash === hashJoinCode(firstCode), true);
    assert.equal(JSON.stringify(stored).includes(firstCode), false);
    const firstJoins = await Promise.all([
      join(` ${firstCode.toUpperCase()} `),
      join(firstCode),
    ]);
    for (const r of firstJoins) assert.equal(r.status, 200);
    const joined = firstJoins[0];
    assert.equal(body(joined).data.id, body(firstJoins[1]).data.id);
    const membershipId = body(joined).data.id;
    safe(joined, firstCode);
    const duplicates = await Promise.all([join(firstCode), join(firstCode)]);
    for (const result of duplicates) {
      assert.equal(result.status, 200);
      assert.equal(body(result).data.id, membershipId);
    }
    assert.equal(
      await db.classroomMembership.count({
        where: { classroomId: id, studentId: users[2] },
      }),
      1,
    );
    const studentList = await expectStatus(
      call('get', 'student/classrooms', 'studentA'),
      200,
    );
    assert.equal(body(studentList).meta.total, 1);
    safe(studentList, firstCode);
    assert.equal(
      body(
        await expectStatus(call('get', 'student/classrooms', 'studentB'), 200),
      ).meta.total,
      0,
    );
    safe(
      await expectStatus(
        call('get', `student/classrooms/${id}`, 'studentA'),
        200,
      ),
      firstCode,
    );
    await expectStatus(
      call('get', `classrooms/${id}/members`, 'studentA'),
      403,
    );
    const roster = await expectStatus(
      call('get', `classrooms/${id}/members`),
      200,
    );
    safe(roster, firstCode);
    assert.equal(body(roster).meta.total, 1);
    await expectStatus(
      call(
        'post',
        `classrooms/${id}/members/${membershipId}/remove`,
        'teacherB',
        {},
      ),
      404,
    );
    await expectStatus(
      call(
        'post',
        `classrooms/${foreign}/members/${membershipId}/remove`,
        'teacherB',
        {},
      ),
      404,
    );

    stage = 'invalid/rotated/disabled/expired/archived code';
    const invalid = await expectStatus(join('0'.repeat(32), 'studentB'), 404);
    const secondCode = await rotate(id);
    const rotated = await expectStatus(join(firstCode, 'studentB'), 404);
    assert.deepEqual(body(invalid).error, body(rotated).error);
    await expectStatus(call('post', `classrooms/${id}/join-code/disable`), 200);
    await expectStatus(join(secondCode, 'studentB'), 404);
    const expiredCode = await rotate(id);
    await db.classroom.update({
      where: { id },
      data: { joinCodeExpiresAt: new Date('2000-01-01Z') },
    });
    await expectStatus(join(expiredCode, 'studentB'), 404);
    const archivedCode = await rotate(id);
    await expectStatus(call('post', `classrooms/${id}/archive`), 200);
    await expectStatus(join(archivedCode, 'studentB'), 404);
    await expectStatus(call('post', `classrooms/${id}/join-code/rotate`), 409);
    assert.equal(
      await db.classroomMembership.count({ where: { classroomId: id } }),
      1,
    );
    assert.equal(
      body(
        await expectStatus(call('get', 'student/classrooms', 'studentA'), 200),
      ).meta.total,
      0,
    );
    const archivedDetails = await expectStatus(
      call('get', `student/classrooms/${id}`, 'studentA'),
      200,
    );
    assert.equal(body(archivedDetails).data.classroom.status, 'ARCHIVED');
    await expectStatus(call('post', `classrooms/${id}/unarchive`), 200);
    assert.equal(
      (await db.classroom.findUniqueOrThrow({ where: { id } })).joinCodeEnabled,
      false,
    );
    await expectStatus(join(archivedCode, 'studentB'), 404);

    stage = 'remove, retain history and reject re-enrollment';
    await expectStatus(
      call('post', `classrooms/${id}/members/${membershipId}/remove`),
      200,
    );
    await expectStatus(
      call('post', `classrooms/${id}/members/${membershipId}/remove`),
      200,
    );
    assert.equal(
      (
        await db.classroomMembership.findUniqueOrThrow({
          where: { id: membershipId },
        })
      ).status,
      'REMOVED',
    );
    await expectStatus(
      call('get', `student/classrooms/${id}`, 'studentA'),
      404,
    );
    const thirdCode = await rotate(id);
    // Reset only the test application's in-memory throttle storage by using a fresh app;
    // the actual Prisma database, identity and middleware remain real.
    const freshService = await verifiedTestDatabaseService();
    const fresh = await authApp(config, undefined, freshService);
    try {
      const r = await request(fresh.getHttpServer())
        .post('/api/v1/student/classrooms/join')
        .set('Origin', config.WEB_ORIGIN)
        .set('Authorization', 'Bearer ' + tokens.get('studentA')!)
        .send({ code: thirdCode });
      assert.equal(r.status, 409);
    } finally {
      await fresh.close();
    }
    assert.equal(
      await db.classroomMembership.count({ where: { classroomId: id } }),
      1,
    );
    stage =
      'unique/restrict constraints, independent-client persistence and safe audits';
    await assert.rejects(
      db.classroomMembership.create({
        data: { classroomId: id, studentId: users[2] },
      }),
    );
    await assert.rejects(db.classroom.delete({ where: { id } }));
    const independent = await verifiedTestDatabaseService();
    try {
      assert.equal(
        await independent.client.classroomMembership.count({
          where: { id: membershipId, status: 'REMOVED' },
        }),
        1,
      );
    } finally {
      await independent.onModuleDestroy();
    }
    const audits = await db.auditLog.findMany({
      where: { actorId: { in: users } },
    });
    assert.equal(audits.length > 0, true);
    assert.equal(JSON.stringify(audits).includes(thirdCode), false);
    assert.equal(
      JSON.stringify(audits).includes(hashJoinCode(thirdCode)),
      false,
    );
  } catch {
    // Never emit driver SQL, join codes, tokens or response body values on failure.
    throw new Error(
      `Classroom isolated DB verification failed at ${stage}; details suppressed.`,
    );
  } finally {
    try {
      await db
        .$transaction([
          db.classroomMembership.deleteMany({
            where: { classroomId: { in: classes }, studentId: { in: users } },
          }),
          db.classroom.deleteMany({
            where: { id: { in: classes }, teacherId: { in: users } },
          }),
          db.auditLog.deleteMany({
            where: { actorId: { in: users }, targetType: 'Classroom' },
          }),
          db.user.deleteMany({ where: { id: { in: users } } }),
        ])
        .catch(() => {
          throw new Error(
            'Classroom fixture exact-ID cleanup failed; details suppressed.',
          );
        });
    } finally {
      await app.close();
      await service.onModuleDestroy();
    }
  }
});

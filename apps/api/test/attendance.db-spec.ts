import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { randomBytes } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { adminFixture } from './support/admin-fixture';
import { verifiedTestDatabaseService } from './support/database-client';
import { AttendanceRepository } from '../src/attendance/attendance.repository';
import type { Environment } from '../src/config/environment';
import type { AttendanceService } from '../src/attendance/attendance.service';
import type { AttendanceStatus } from '../src/generated/prisma/enums';

type Fixture = Parameters<Parameters<typeof adminFixture>[0]>[0];
type Detail = Awaited<ReturnType<AttendanceService['detail']>>;
type Meeting = Awaited<ReturnType<AttendanceService['create']>>;
const data = <T>(r: { body: unknown }) => (r.body as { data: T }).data;
const total = (r: { body: unknown }) =>
  (r.body as { meta: { total: number } }).meta.total;
async function extra(f: Fixture, alias: string, role: 'STUDENT' | 'TEACHER') {
  const id = randomBytes(12).toString('hex');
  f.owned.users.push(id);
  await f.service.client.user.create({
    data: {
      id,
      email: `${f.namespace}-${alias}@example.test`,
      displayName: 'Synthetic attendance fixture',
      passwordHash: 'disabled-test-account',
      role,
    },
  });
  const auth = f.app
    .get(ConfigService<Environment, true>)
    .get('AUTH', { infer: true });
  assert(auth);
  f.principals.set(
    alias,
    await new JwtService().signAsync(
      { tokenUse: 'access', role: 'ADMIN' },
      {
        subject: id,
        secret: auth.secret,
        issuer: auth.issuer,
        audience: auth.audience,
        expiresIn: 300,
      },
    ),
  );
  return id;
}
async function classroom(f: Fixture, role = 'TEACHER') {
  const r = await f.call(
    'post',
    'classrooms',
    { name: 'Attendance fixture' },
    role,
  );
  assert.equal(r.status, 201);
  return data<{ id: string }>(r).id;
}
async function meeting(
  f: Fixture,
  classroomId: string,
  startsAt = '2026-10-19T08:00:00.123Z',
) {
  const r = await f.call(
    'post',
    `classrooms/${classroomId}/attendance-sessions`,
    { title: 'Class meeting', startsAt },
    'TEACHER',
  );
  assert.equal(r.status, 201);
  return data<Meeting>(r);
}
async function detail(f: Fixture, id: string, suffix = '') {
  const r = await f.call(
    'get',
    `attendance-sessions/${id}${suffix}`,
    undefined,
    'TEACHER',
  );
  assert.equal(r.status, 200);
  return data<Detail>(r);
}
async function mark(
  f: Fixture,
  id: string,
  studentId: string,
  status: AttendanceStatus,
  note?: string | null,
) {
  const r = await f.call(
    'patch',
    `attendance-sessions/${id}/records/${studentId}`,
    { status, ...(note !== undefined ? { note } : {}) },
    'TEACHER',
  );
  assert.equal(r.status, 200);
  return r;
}
void describe('Attendance actual HTTP/auth/Prisma on verified isolated database', () => {
  void it('enforces ownership and roles, current eligible roster and private own history', async () => {
    await adminFixture(async (f) => {
      const db = f.service.client,
        c = await classroom(f),
        student = f.owned.users[1];
      await db.classroomMembership.create({
        data: { classroomId: c, studentId: student },
      });
      const second = await extra(f, 'second', 'STUDENT'),
        removed = await extra(f, 'removed', 'STUDENT'),
        inactive = await extra(f, 'inactive', 'STUDENT');
      await db.classroomMembership.createMany({
        data: [
          { classroomId: c, studentId: second },
          {
            classroomId: c,
            studentId: removed,
            status: 'REMOVED',
            removedAt: new Date(),
          },
          { classroomId: c, studentId: inactive },
        ],
      });
      await db.user.update({
        where: { id: inactive },
        data: { status: 'INACTIVE' },
      });
      const outsider = await extra(f, 'outsider', 'STUDENT');
      await extra(f, 'other-teacher', 'TEACHER');
      const otherClass = await classroom(f, 'other-teacher');
      const s = await meeting(f, c);
      assert.equal(s.startsAt, '2026-10-19T08:00:00.123Z');
      const d = await detail(f, s.id, '?page=1&limit=1');
      assert.deepEqual(d.summary, {
        total: 2,
        unmarked: 2,
        present: 0,
        absent: 0,
        late: 0,
        excused: 0,
      });
      assert.equal(d.roster.items.length, 1);
      assert.equal(d.roster.meta.total, 2);
      assert.equal(d.roster.items[0].record, null);
      assert.equal(
        await db.attendanceRecord.count({ where: { sessionId: s.id } }),
        0,
      );
      for (const [m, p, b] of [
        [
          'post',
          `classrooms/${c}/attendance-sessions`,
          { title: 'Forbidden', startsAt: '2026-10-20T08:00:00Z' },
        ],
        ['get', `classrooms/${c}/attendance-sessions`, undefined],
        ['get', `attendance-sessions/${s.id}`, undefined],
        [
          'patch',
          `attendance-sessions/${s.id}/records/${student}`,
          { status: 'PRESENT' },
        ],
        ['patch', `attendance-sessions/${s.id}/close`, {}],
      ] as const) {
        for (const role of ['anonymous', 'STUDENT', 'ADMIN', 'other-teacher']) {
          const r = await f.call(m, p, b, role);
          assert.equal(
            r.status,
            role === 'anonymous' ? 401 : role === 'other-teacher' ? 404 : 403,
          );
          assert.equal((r.body as { requestId: string }).requestId, 'admin-db');
        }
      }
      assert.equal(
        total(
          await f.call(
            'get',
            'attendance-sessions',
            undefined,
            'other-teacher',
          ),
        ),
        0,
      );
      assert.equal(
        (
          await f.call(
            'get',
            `classrooms/${otherClass}/attendance-sessions`,
            undefined,
            'TEACHER',
          )
        ).status,
        404,
      );
      for (const id of [removed, inactive, outsider])
        assert.equal(
          (
            await f.call(
              'patch',
              `attendance-sessions/${s.id}/records/${id}`,
              { status: 'ABSENT' },
              'TEACHER',
            )
          ).status,
          404,
        );
      await mark(f, s.id, student, 'LATE', 'Visible to this student');
      await mark(f, s.id, second, 'EXCUSED', 'Second learner note');
      const history = await f.call(
        'get',
        'student/attendance',
        undefined,
        'STUDENT',
      );
      assert.equal(history.status, 200);
      assert.equal(total(history), 1);
      const serialized = JSON.stringify(data<unknown>(history));
      assert.equal(serialized.includes('Visible to this student'), true);
      for (const forbidden of [
        'Second learner note',
        second,
        'markedById',
        'studentId',
        'passwordHash',
        'email',
        'createdById',
      ])
        assert.equal(serialized.includes(forbidden), false);
      assert.equal(
        total(await f.call('get', 'student/attendance', undefined, 'outsider')),
        0,
      );
      assert.equal(
        (
          await f.call(
            'get',
            `student/attendance?studentId=${second}`,
            undefined,
            'STUDENT',
          )
        ).status,
        400,
      );
      assert.equal(
        (
          await f.call(
            'get',
            'attendance-sessions/' + 'x'.repeat(31),
            undefined,
            'TEACHER',
          )
        ).status,
        400,
      );
      assert.equal(
        (
          await f.call(
            'get',
            'attendance-sessions/missing',
            undefined,
            'TEACHER',
          )
        ).status,
        404,
      );
      const membership = await db.classroomMembership.findUniqueOrThrow({
        where: {
          classroomId_studentId: { classroomId: c, studentId: student },
        },
      });
      assert.equal(
        (
          await f.call(
            'post',
            `classrooms/${c}/members/${membership.id}/remove`,
            {},
            'TEACHER',
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await f.call(
            'patch',
            `attendance-sessions/${s.id}/records/${student}`,
            { status: 'ABSENT' },
            'TEACHER',
          )
        ).status,
        404,
      );
      assert.equal((await detail(f, s.id)).summary.total, 1);
      assert.equal(
        total(await f.call('get', 'student/attendance', undefined, 'STUDENT')),
        1,
      );
      assert.equal(
        await db.attendanceRecord.count({
          where: { sessionId: s.id, studentId: student },
        }),
        1,
      );
    });
  });
  void it('upserts explicit statuses without implicit absences, closes read-only, retains history on archive', async () => {
    await adminFixture(async (f) => {
      const db = f.service.client,
        c = await classroom(f),
        student = f.owned.users[1],
        second = await extra(f, 'second', 'STUDENT');
      await db.classroomMembership.createMany({
        data: [
          { classroomId: c, studentId: student },
          { classroomId: c, studentId: second },
        ],
      });
      const s = await meeting(f, c);
      const statuses = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const;
      const keys = ['present', 'absent', 'late', 'excused'] as const;
      for (let i = 0; i < statuses.length; i++) {
        await mark(
          f,
          s.id,
          student,
          statuses[i],
          i === 0 ? 'Initial note' : undefined,
        );
        const d = await detail(f, s.id);
        assert.equal(d.summary[keys[i]], 1);
        assert.equal(d.summary.unmarked, 1);
        assert.equal(d.summary.absent, statuses[i] === 'ABSENT' ? 1 : 0);
        assert.equal(
          await db.attendanceRecord.count({ where: { sessionId: s.id } }),
          1,
        );
      }
      let record = await db.attendanceRecord.findUniqueOrThrow({
        where: { sessionId_studentId: { sessionId: s.id, studentId: student } },
      });
      assert.equal(record.note, 'Initial note');
      assert.equal(record.markedById, f.owned.users[2]);
      await mark(f, s.id, student, 'PRESENT', null);
      record = await db.attendanceRecord.findUniqueOrThrow({
        where: { sessionId_studentId: { sessionId: s.id, studentId: student } },
      });
      assert.equal(record.note, null);
      const before = await db.auditLog.count({
        where: { targetId: s.id, action: 'attendance.close' },
      });
      assert.equal(
        (
          await f.call(
            'patch',
            `attendance-sessions/${s.id}/close`,
            { markUnmarkedAbsent: true },
            'TEACHER',
          )
        ).status,
        400,
      );
      const closed = await f.call(
        'patch',
        `attendance-sessions/${s.id}/close`,
        {},
        'TEACHER',
      );
      assert.equal(closed.status, 200);
      assert.equal(data<Meeting>(closed).status, 'CLOSED');
      assert(data<Meeting>(closed).closedAt);
      const again = await f.call(
        'patch',
        `attendance-sessions/${s.id}/close`,
        {},
        'TEACHER',
      );
      assert.equal(
        data<Meeting>(again).closedAt,
        data<Meeting>(closed).closedAt,
      );
      assert.equal(
        await db.auditLog.count({
          where: { targetId: s.id, action: 'attendance.close' },
        }),
        before + 1,
      );
      assert.equal(
        (
          await f.call(
            'patch',
            `attendance-sessions/${s.id}/records/${second}`,
            { status: 'ABSENT' },
            'TEACHER',
          )
        ).status,
        409,
      );
      const d = await detail(f, s.id);
      assert.equal(d.summary.unmarked, 1);
      assert.equal(d.summary.absent, 0);
      assert.equal(
        await db.attendanceRecord.count({ where: { sessionId: s.id } }),
        1,
      );
      const open = await meeting(f, c, '2026-10-20T08:00:00Z');
      assert.equal(
        (await f.call('post', `classrooms/${c}/archive`, {}, 'TEACHER')).status,
        200,
      );
      assert.equal(
        (
          await f.call(
            'post',
            `classrooms/${c}/attendance-sessions`,
            { title: 'Archived', startsAt: '2026-10-21T08:00:00Z' },
            'TEACHER',
          )
        ).status,
        409,
      );
      assert.equal(
        (
          await f.call(
            'patch',
            `attendance-sessions/${open.id}/records/${student}`,
            { status: 'PRESENT' },
            'TEACHER',
          )
        ).status,
        409,
      );
      assert.equal(
        (
          await f.call(
            'patch',
            `attendance-sessions/${open.id}/close`,
            {},
            'TEACHER',
          )
        ).status,
        200,
      );
      assert.equal(
        total(
          await f.call(
            'get',
            `classrooms/${c}/attendance-sessions?status=CLOSED&limit=1`,
            undefined,
            'TEACHER',
          ),
        ),
        2,
      );
      const empty = await f.call(
        'get',
        `classrooms/${c}/attendance-sessions?page=100&limit=1`,
        undefined,
        'TEACHER',
      );
      assert.equal(total(empty), 2);
      assert.deepEqual(data(empty), []);
      assert.equal(
        total(await f.call('get', 'student/attendance', undefined, 'STUDENT')),
        1,
      );
      assert.equal(
        total(await f.call('get', 'student/attendance', undefined, 'second')),
        0,
      );
    });
  });
  void it('serializes duplicate create/mark and close races, enforces database uniqueness and audit rollback', async () => {
    await adminFixture(async (f) => {
      const db = f.service.client,
        c = await classroom(f),
        student = f.owned.users[1];
      await db.classroomMembership.create({
        data: { classroomId: c, studentId: student },
      });
      const created = await Promise.all([meeting(f, c), meeting(f, c)]);
      assert.equal(created[0].id, created[1].id);
      const s = created[0];
      assert.equal(
        await db.attendanceSession.count({ where: { classroomId: c } }),
        1,
      );
      assert.equal(
        await db.auditLog.count({
          where: { targetId: s.id, action: 'attendance.create' },
        }),
        1,
      );
      assert.equal(
        (
          await f.call(
            'post',
            `classrooms/${c}/attendance-sessions`,
            {
              title: 'Conflicting label',
              startsAt: '2026-10-19T08:00:00.123Z',
            },
            'TEACHER',
          )
        ).status,
        409,
      );
      await Promise.all([
        mark(f, s.id, student, 'PRESENT'),
        mark(f, s.id, student, 'LATE'),
      ]);
      assert.equal(
        await db.attendanceRecord.count({ where: { sessionId: s.id } }),
        1,
      );
      await mark(f, s.id, student, 'PRESENT', 'Stable note');
      const repo = new AttendanceRepository(f.service);
      await assert.rejects(
        repo.transaction(async (unit) => {
          await unit.mark(
            f.owned.users[2],
            {
              ...s,
              startsAt: new Date(s.startsAt),
              createdAt: new Date(s.createdAt),
              updatedAt: new Date(s.updatedAt),
            },
            student,
            { status: 'ABSENT', note: 'Must rollback' },
          );
          await unit.audit('missing-actor', 'attendance.mark', s.id);
        }),
      );
      const row = await db.attendanceRecord.findUniqueOrThrow({
        where: { sessionId_studentId: { sessionId: s.id, studentId: student } },
      });
      assert.equal(row.status, 'PRESENT');
      assert.equal(row.note, 'Stable note');
      await assert.rejects(
        repo.transaction(async (unit) => {
          await unit.close(f.owned.users[2], s.id);
          await unit.audit('missing-actor', 'attendance.close', s.id);
        }),
      );
      assert.equal(
        (await db.attendanceSession.findUniqueOrThrow({ where: { id: s.id } }))
          .status,
        'OPEN',
      );
      await assert.rejects(
        db.attendanceSession.create({
          data: {
            classroomId: c,
            createdById: f.owned.users[2],
            title: 'Duplicate',
            startsAt: new Date(s.startsAt),
          },
        }),
      );
      await assert.rejects(
        db.attendanceRecord.create({
          data: {
            sessionId: s.id,
            studentId: student,
            status: 'ABSENT',
            markedById: f.owned.users[2],
          },
        }),
      );
      await assert.rejects(
        db.attendanceSession.delete({ where: { id: s.id } }),
      );
      const race = await Promise.all([
        f.call('patch', `attendance-sessions/${s.id}/close`, {}, 'TEACHER'),
        f.call(
          'patch',
          `attendance-sessions/${s.id}/records/${student}`,
          { status: 'EXCUSED' },
          'TEACHER',
        ),
      ]);
      assert.equal(race[0].status, 200);
      assert([200, 409].includes(race[1].status));
      const frozen = await db.attendanceRecord.findUniqueOrThrow({
        where: { sessionId_studentId: { sessionId: s.id, studentId: student } },
      });
      assert.equal(
        (
          await f.call(
            'patch',
            `attendance-sessions/${s.id}/records/${student}`,
            { status: 'ABSENT' },
            'TEACHER',
          )
        ).status,
        409,
      );
      assert.equal(
        (
          await db.attendanceRecord.findUniqueOrThrow({
            where: {
              sessionId_studentId: { sessionId: s.id, studentId: student },
            },
          })
        ).status,
        frozen.status,
      );
      const fresh = await verifiedTestDatabaseService();
      try {
        assert.equal(
          (
            await fresh.client.attendanceSession.findUniqueOrThrow({
              where: { id: s.id },
            })
          ).status,
          'CLOSED',
        );
      } finally {
        await fresh.onModuleDestroy();
      }
      const audits = await db.auditLog.findMany({ where: { targetId: s.id } });
      for (const forbidden of ['Stable note', 'Must rollback', 'passwordHash'])
        assert.equal(JSON.stringify(audits).includes(forbidden), false);
      assert.equal(
        await db.learningSession.count({
          where: { userId: { in: f.owned.users } },
        }),
        0,
      );
    });
  });
});

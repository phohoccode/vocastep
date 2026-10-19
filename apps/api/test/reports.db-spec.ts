import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { randomBytes } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { adminFixture } from './support/admin-fixture';
import { verifiedTestDatabaseService } from './support/database-client';
import { ReportRepository } from '../src/reports/report.repository';
import { ReportService } from '../src/reports/report.service';
import type { Environment } from '../src/config/environment';
import type { LearningActivityType } from '../src/generated/prisma/enums';

type Fixture = Parameters<Parameters<typeof adminFixture>[0]>[0];
type Summary = Awaited<ReturnType<ReportService['summary']>>;
type Learner = Awaited<ReturnType<ReportService['student']>>;
type Activities = Awaited<ReturnType<ReportService['learning']>>['data'];
const data = <T>(r: { body: unknown }) => (r.body as { data: T }).data;
const total = (r: { body: unknown }) =>
  (r.body as { meta: { total: number } }).meta.total;
const at = (v: string) => new Date(v);
const period = '?from=2026-01-01&to=2026-01-31';
const types: LearningActivityType[] = [
  'AUDIO_TO_WORD',
  'WORD_TO_IMAGE',
  'AUDIO_TO_IMAGE',
  'FILL_IN',
  'DICTATION',
];
async function extra(f: Fixture, alias: string, role: 'STUDENT' | 'TEACHER') {
  const id = randomBytes(12).toString('hex');
  f.owned.users.push(id);
  await f.service.client.user.create({
    data: {
      id,
      email: `${f.namespace}-${alias}@example.test`,
      displayName: 'Synthetic report fixture',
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
async function classroom(f: Fixture, teacherId = f.owned.users[2]) {
  const id = randomBytes(12).toString('hex');
  f.owned.classrooms.push(id);
  await f.service.client.classroom.create({
    data: { id, teacherId, name: 'Report fixture' },
  });
  return id;
}
async function assignment(
  f: Fixture,
  topicId: string,
  c: string,
  teacherId = f.owned.users[2],
  publishedAt = '2026-01-01T00:00:00.000Z',
) {
  const id = randomBytes(12).toString('hex');
  f.owned.assignments.push(id);
  await f.service.client.assignment.create({
    data: {
      id,
      teacherId,
      topicId,
      title: 'Report assignment',
      targetCefrLevel: 'A1',
      status: 'PUBLISHED',
      publishedAt: at(publishedAt),
      dueAt: at('2026-01-20T00:00:00Z'),
      maxRuns: 5,
      classroomTargets: { create: { classroomId: c } },
    },
  });
  return id;
}
async function run(
  f: Fixture,
  topicId: string,
  assignmentId: string | null,
  userId: string,
  scores: number[],
  options: {
    frozen?: number;
    retry?: boolean;
    startedAt?: string;
    completed?: boolean;
    denominator?: number;
  } = {},
) {
  const completed = options.completed ?? scores.length === 5;
  const s = await f.service.client.learningSession.create({
    data: {
      userId,
      topicId,
      assignmentId,
      targetCefrLevel: 'A1',
      contentSnapshot: { fixture: true },
      status: completed ? 'COMPLETED' : 'ACTIVE',
      startedAt: at(options.startedAt ?? '2026-01-10T00:00:00Z'),
      completedAt: completed ? at('2026-02-02T00:00:00Z') : null,
      completedActivities: scores.length,
      totalScore: completed
        ? (options.frozen ?? scores.reduce((a, b) => a + b, 0))
        : null,
    },
  });
  for (let i = 0; i < scores.length; i++) {
    await f.service.client.learningActivityAttempt.create({
      data: {
        sessionId: s.id,
        activityType: types[i],
        sequenceOrder: i + 1,
        attemptNumber: 1,
        status: 'ABANDONED',
      },
    });
    await f.service.client.learningActivityAttempt.create({
      data: {
        sessionId: s.id,
        activityType: types[i],
        sequenceOrder: i + 1,
        attemptNumber: 2,
        status: 'COMPLETED',
        completedAt: at('2026-02-01T00:00:00Z'),
        score: scores[i],
        maxScore: options.denominator ?? 5,
      },
    });
    if (options.retry)
      await f.service.client.learningActivityAttempt.create({
        data: {
          sessionId: s.id,
          activityType: types[i],
          sequenceOrder: i + 1,
          attemptNumber: 3,
          status: 'COMPLETED',
          completedAt: at('2026-02-03T00:00:00Z'),
          score: 5,
          maxScore: 5,
        },
      });
  }
  return s.id;
}
async function get(f: Fixture, route: string) {
  const r = await f.call('get', route, undefined, 'TEACHER');
  assert.equal(r.status, 200, 'report HTTP status');
  return r;
}
// Preserve sanitized workflow errors while making controlled numeric assertions diagnosable.
async function fixture(runFixture: (f: Fixture) => Promise<void>) {
  await adminFixture(async (f) => {
    try {
      await runFixture(f);
    } catch (error) {
      if (error instanceof assert.AssertionError) console.error(error.message);
      throw error;
    }
  });
}

void describe('Teacher reports actual HTTP/auth/Prisma on guarded isolated database', () => {
  void it('enforces roles, ownership, member eligibility and safe empty states on all seven routes', async () => {
    await fixture(async (f) => {
      const db = f.service.client,
        c = await classroom(f),
        student = f.owned.users[1];
      const otherTeacher = await extra(f, 'other-teacher', 'TEACHER');
      const foreign = await classroom(f, otherTeacher);
      const routes = [
        'teacher/reports/overview',
        ...['summary', 'students', 'assignments', 'attendance', 'learning'].map(
          (s) => `classrooms/${c}/reports/${s}`,
        ),
      ];
      for (const route of routes) {
        for (const role of ['anonymous', 'STUDENT', 'ADMIN']) {
          const r = await f.call('get', route + period, undefined, role);
          assert.equal(r.status, role === 'anonymous' ? 401 : 403);
          assert.equal((r.body as { requestId: string }).requestId, 'admin-db');
        }
        const r = await get(f, route + period);
        assert.equal(r.headers['cache-control'], 'no-store');
      }
      const empty = data<Summary>(
        await get(f, `classrooms/${c}/reports/summary${period}`),
      );
      assert.equal(empty.learnerCount, 0);
      assert.equal(empty.assignments.recipients, 0);
      assert.equal(empty.assignments.averageBestPercent, null);
      assert.equal(empty.learning.totalScore, null);
      assert.equal(empty.attendance.attendancePercent, null);
      assert.equal(empty.selfStudy.availability, 'UNAVAILABLE');
      for (const id of [foreign, 'missing'])
        for (const suffix of [
          'summary',
          'students',
          'assignments',
          'attendance',
          'learning',
        ])
          assert.equal(
            (
              await f.call(
                'get',
                `classrooms/${id}/reports/${suffix}`,
                undefined,
                'TEACHER',
              )
            ).status,
            404,
          );
      await db.classroomMembership.create({
        data: { classroomId: c, studentId: student },
      });
      const removed = await extra(f, 'removed', 'STUDENT'),
        inactive = await extra(f, 'inactive', 'STUDENT');
      await db.classroomMembership.createMany({
        data: [
          { classroomId: c, studentId: removed, status: 'REMOVED' },
          { classroomId: c, studentId: inactive },
        ],
      });
      await db.user.update({
        where: { id: inactive },
        data: { status: 'INACTIVE' },
      });
      for (const id of [removed, inactive, 'missing'])
        assert.equal(
          (
            await f.call(
              'get',
              `classrooms/${c}/reports/students/${id}`,
              undefined,
              'TEACHER',
            )
          ).status,
          404,
        );
      const studentRoute = `classrooms/${c}/reports/students/${student}`;
      for (const role of ['anonymous', 'STUDENT', 'ADMIN', 'other-teacher'])
        assert.equal(
          (await f.call('get', studentRoute, undefined, role)).status,
          role === 'anonymous' ? 401 : role === 'other-teacher' ? 404 : 403,
        );
      assert.equal(
        data<Learner>(await get(f, studentRoute + period)).student.id,
        student,
      );
      assert.equal(
        total(await get(f, `classrooms/${c}/reports/students${period}`)),
        1,
      );
      for (const q of [
        'from=2026-02-30',
        'from=2026-01-01&to=2028-01-01',
        'page=0',
        'limit=51',
        'teacherId=forged',
      ])
        assert.equal(
          (
            await f.call(
              'get',
              `classrooms/${c}/reports/students?${q}`,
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
            `classrooms/${'x'.repeat(31)}/reports/summary`,
            undefined,
            'TEACHER',
          )
        ).status,
        400,
      );
      const topic = await f.createTopic();
      const emptyClass = await classroom(f);
      await assignment(f, topic.id, emptyClass);
      const zero = await get(
        f,
        `classrooms/${emptyClass}/reports/assignments${period}`,
      );
      assert.equal(total(zero), 1);
      assert.equal(data<{ recipients: number }[]>(zero)[0].recipients, 0);
    });
  });

  void it('aggregates persisted first-completed attempts, retry runs, overdue and deduplicated recipients without leaking self-study', async () => {
    await fixture(async (f) => {
      const db = f.service.client,
        c = await classroom(f),
        secondClass = await classroom(f);
      const student = f.owned.users[1],
        second = await extra(f, 'second', 'STUDENT'),
        topic = await f.createTopic();
      await db.classroomMembership.createMany({
        data: [
          { classroomId: c, studentId: student },
          { classroomId: c, studentId: second },
          { classroomId: secondClass, studentId: student },
        ],
      });
      const a = await assignment(f, topic.id, c);
      await db.assignmentClassroomTarget.create({
        data: { assignmentId: a, classroomId: secondClass },
      });
      await db.assignmentStudentTarget.create({
        data: { assignmentId: a, studentId: student },
      });
      await run(f, topic.id, a, student, [1, 1, 1, 1, 1], { retry: true });
      await run(f, topic.id, a, student, [4, 4, 4, 4, 4]);
      await run(f, topic.id, a, second, [2]);
      await run(f, topic.id, null, student, [5, 5, 5, 5, 5]);
      const foreignTeacher = await extra(f, 'foreign-teacher', 'TEACHER');
      const foreignAssignment = await assignment(
        f,
        topic.id,
        c,
        foreignTeacher,
      );
      await run(f, topic.id, foreignAssignment, student, [5, 5, 5, 5, 5]);
      const before = await db.auditLog.count();
      const summary = data<Summary>(
        await get(f, `classrooms/${c}/reports/summary${period}`),
      );
      assert.equal(summary.learnerCount, 2);
      assert.deepEqual(summary.assignments, {
        availability: 'AVAILABLE',
        recipients: 2,
        completed: 1,
        overdue: 1,
        scoredRecipients: 1,
        completionPercent: 50,
        averageBestPercent: 80,
      });
      assert.deepEqual(summary.learning, {
        availability: 'AVAILABLE',
        startedRuns: 3,
        completedRuns: 2,
        scoredRuns: 2,
        totalScore: 25,
        maxScore: 50,
        accuracyPercent: 50,
      });
      const overview = data<Summary>(
        await get(f, 'teacher/reports/overview' + period),
      );
      assert.equal(overview.classroomCount, 2);
      assert.equal(overview.learnerCount, 2);
      assert.equal(overview.assignments.recipients, 2);
      assert.equal(overview.learning.startedRuns, 3);
      const page = await get(
        f,
        `classrooms/${c}/reports/assignments${period}&limit=1`,
      );
      assert.equal(total(page), 1);
      assert.equal(
        data<{ assignment: { id: string } }[]>(page)[0].assignment.id,
        a,
      );
      const s1 = await get(
        f,
        `classrooms/${c}/reports/students${period}&limit=1`,
      );
      const s2 = await get(
        f,
        `classrooms/${c}/reports/students${period}&limit=1&page=2`,
      );
      assert.equal(total(s1), 2);
      const ids = [
        data<Learner[]>(s1)[0].student.id,
        data<Learner[]>(s2)[0].student.id,
      ];
      assert.deepEqual(ids, [student, second].sort());
      const learning = await get(
        f,
        `classrooms/${c}/reports/learning${period}&level=A1&topicId=${topic.id}`,
      );
      assert.equal(total(learning), 5);
      const rows = data<Activities>(learning);
      assert.deepEqual(
        rows.map((r) => r.activityType),
        types,
      );
      assert.equal(rows[0].completedAttempts, 3);
      assert.equal(rows[0].totalScore, 7);
      assert.equal(rows[0].maxScore, 15);
      assert.equal(rows[1].completedAttempts, 2);
      assert.equal(
        total(
          await get(f, `classrooms/${c}/reports/learning${period}&level=C2`),
        ),
        0,
      );
      assert.equal(
        total(
          await get(
            f,
            `classrooms/${c}/reports/learning${period}&topicId=missing`,
          ),
        ),
        0,
      );
      assert.equal(
        total(
          await get(f, `classrooms/${c}/reports/learning${period}&page=99`),
        ),
        5,
      );
      const serialized = JSON.stringify(summary) + JSON.stringify(rows);
      for (const forbidden of [
        'email',
        'answerKey',
        'contentSnapshot',
        'passwordHash',
        'rawResponse',
        'storageKey',
      ])
        assert.equal(serialized.includes(forbidden), false);
      assert.equal(await db.auditLog.count(), before);
      const fresh = await verifiedTestDatabaseService();
      try {
        const actual = await new ReportService(
          new ReportRepository(fresh),
        ).summary(
          { teacherId: f.owned.users[2], classroomId: c },
          { from: '2026-01-01', to: '2026-01-31' },
        );
        assert.deepEqual(actual.assignments, summary.assignments);
      } finally {
        await fresh.onModuleDestroy();
      }
    });
  });

  void it('keeps corrupt/unscored runs unavailable and respects cohort boundaries, archived grants and due times', async () => {
    await fixture(async (f) => {
      const db = f.service.client,
        c = await classroom(f),
        student = f.owned.users[1],
        topic = await f.createTopic();
      await db.classroomMembership.create({
        data: { classroomId: c, studentId: student },
      });
      const a = await assignment(f, topic.id, c);
      await run(f, topic.id, a, student, [3, 3, 3, 3, 3], { frozen: 25 });
      await run(f, topic.id, a, student, [4, 4, 4, 4, 4], { denominator: 0 });
      const active = await assignment(f, topic.id, c);
      await db.assignment.update({
        where: { id: active },
        data: { dueAt: at('2099-01-01T00:00:00Z') },
      });
      const boundary = await assignment(
        f,
        topic.id,
        c,
        f.owned.users[2],
        '2026-02-01T00:00:00Z',
      );
      await run(f, topic.id, boundary, student, [5, 5, 5, 5, 5], {
        startedAt: '2026-02-01T00:00:00Z',
      });
      let summary = data<Summary>(
        await get(f, `classrooms/${c}/reports/summary${period}`),
      );
      assert.equal(summary.assignments.recipients, 2);
      assert.equal(summary.assignments.completed, 1);
      assert.equal(summary.assignments.overdue, 0);
      assert.equal(summary.assignments.averageBestPercent, null);
      assert.equal(summary.learning.completedRuns, 2);
      assert.equal(summary.learning.scoredRuns, 0);
      assert.equal(summary.learning.totalScore, null);
      assert.equal(
        total(
          await get(
            f,
            `classrooms/${c}/reports/assignments?from=2026-02-01&to=2026-02-01`,
          ),
        ),
        1,
      );
      const empty = data<Summary>(
        await get(
          f,
          `classrooms/${c}/reports/summary?from=2025-01-01&to=2025-01-01`,
        ),
      );
      assert.equal(empty.learnerCount, 1);
      assert.equal(empty.assignments.recipients, 0);
      assert.equal(empty.learning.startedRuns, 0);
      await db.assignment.update({
        where: { id: a },
        data: { status: 'ARCHIVED' },
      });
      assert.equal(
        total(await get(f, `classrooms/${c}/reports/assignments${period}`)),
        2,
      );
      await db.classroom.update({
        where: { id: c },
        data: { status: 'ARCHIVED' },
      });
      summary = data<Summary>(
        await get(f, `classrooms/${c}/reports/summary${period}`),
      );
      assert.equal(summary.assignments.recipients, 0);
      await db.assignmentStudentTarget.create({
        data: { assignmentId: a, studentId: student },
      });
      summary = data<Summary>(
        await get(f, `classrooms/${c}/reports/summary${period}`),
      );
      assert.equal(summary.assignments.recipients, 1);
      assert.equal(
        data<Summary>(await get(f, 'teacher/reports/overview' + period))
          .classroomCount,
        0,
      );
    });
  });

  void it('separates all attendance states, excludes pre-join/future meetings, keeps deterministic pages and UTC boundaries', async () => {
    await fixture(async (f) => {
      const db = f.service.client,
        c = await classroom(f),
        teacher = f.owned.users[2];
      const students = [f.owned.users[1]];
      for (let i = 0; i < 4; i++)
        students.push(await extra(f, `learner-${i}`, 'STUDENT'));
      await db.classroomMembership.createMany({
        data: students.map((studentId) => ({
          classroomId: c,
          studentId,
          joinedAt: at('2026-01-02T00:00:00Z'),
        })),
      });
      const meetings: string[] = [];
      for (const [i, startsAt] of [
        '2026-01-01T23:59:59.999Z',
        '2026-01-02T00:00:00Z',
        '2026-01-31T23:59:59.999Z',
        '2026-02-01T00:00:00Z',
        '2099-01-01T00:00:00Z',
      ].entries()) {
        const id = randomBytes(12).toString('hex');
        f.owned.attendance.push(id);
        meetings.push(id);
        await db.attendanceSession.create({
          data: {
            id,
            classroomId: c,
            createdById: teacher,
            title: 'Report meeting',
            startsAt: at(startsAt),
            status: i === 1 ? 'CLOSED' : 'OPEN',
          },
        });
      }
      const statuses = ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED'] as const;
      await db.attendanceRecord.createMany({
        data: statuses.map((status, i) => ({
          sessionId: meetings[1],
          studentId: students[i],
          status,
          markedById: teacher,
        })),
      });
      const r = data<Summary>(
        await get(f, `classrooms/${c}/reports/summary${period}`),
      );
      assert.deepEqual(r.attendance, {
        availability: 'AVAILABLE',
        opportunities: 10,
        present: 1,
        late: 1,
        absent: 1,
        excused: 1,
        unmarked: 6,
        attendancePercent: 66.67,
        sessions: 3,
      });
      const page = await get(
        f,
        `classrooms/${c}/reports/attendance${period}&limit=1`,
      );
      assert.equal(total(page), 3);
      assert.equal(
        data<{ session: { id: string } }[]>(page)[0].session.id,
        meetings[2],
      );
      const end = await get(
        f,
        `classrooms/${c}/reports/attendance?from=2026-01-31&to=2026-02-01T00:00:00Z`,
      );
      assert.equal(total(end), 1);
      const prejoin = data<Learner>(
        await get(
          f,
          `classrooms/${c}/reports/students/${students[0]}?from=2026-01-01&to=2026-01-01`,
        ),
      );
      assert.equal(prejoin.attendance.opportunities, 0);
      const future = data<Summary>(
        await get(
          f,
          `classrooms/${c}/reports/summary?from=2099-01-01&to=2099-01-01`,
        ),
      );
      assert.equal(future.attendance.sessions, 0);
      assert.equal(
        await db.attendanceRecord.count({
          where: { sessionId: { in: meetings } },
        }),
        4,
      );
    });
  });
});

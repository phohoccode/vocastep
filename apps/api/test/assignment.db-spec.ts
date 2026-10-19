import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { randomBytes } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { adminFixture } from './support/admin-fixture';
import { ACTIVITY_ORDER, readKey } from '../src/learning/learning.engine';
import type { Environment } from '../src/config/environment';
import type { LearningService } from '../src/learning/learning.service';
import type { AssignmentService } from '../src/assignments/assignment.service';
import { AssignmentRepository } from '../src/assignments/assignment.repository';
import { verifiedTestDatabaseService } from './support/database-client';

type Fixture = Parameters<Parameters<typeof adminFixture>[0]>[0];
type Session = Awaited<ReturnType<LearningService['create']>>;
type Attempt = Awaited<ReturnType<LearningService['start']>>;
type Assignment = Awaited<ReturnType<AssignmentService['detail']>>;
type Detail = Awaited<ReturnType<AssignmentService['learnerDetail']>>;
const data = <T>(r: { body: unknown }) => (r.body as { data: T }).data;
const metadata = (r: { body: unknown }) =>
  (r.body as { meta: { total: number } }).meta;
const idBody = (r: { body: unknown }) => data<{ id: string }>(r).id;
async function extraUser(
  f: Fixture,
  alias: string,
  role: 'TEACHER' | 'STUDENT',
) {
  const id = randomBytes(12).toString('hex');
  f.owned.users.push(id);
  await f.service.client.user.create({
    data: {
      id,
      email: `${f.namespace}-${alias.toLowerCase()}@example.test`,
      displayName: 'Synthetic assignment fixture',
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
    { name: 'Assignment fixture class', targetCefrLevel: 'A1' },
    role,
  );
  assert.equal(r.status, 201);
  return idBody(r);
}
async function member(
  f: Fixture,
  classroomId: string,
  studentId = f.owned.users[1],
) {
  return f.service.client.classroomMembership.create({
    data: { classroomId, studentId },
  });
}
async function create(
  f: Fixture,
  topicId: string,
  classroomIds: string[],
  studentIds: string[] = [],
  fields: object = {},
) {
  const r = await f.call(
    'post',
    'teacher/assignments',
    {
      title: 'Assigned words',
      topicId,
      targetCefrLevel: 'A1',
      classroomIds,
      studentIds,
      ...fields,
    },
    'TEACHER',
  );
  assert.equal(r.status, 201);
  return data<Assignment>(r);
}
async function publishedTopic(f: Fixture) {
  const content = await f.publishable('assignment', true);
  assert.equal(
    (await f.call('post', `admin/topics/${content.topic.id}/publish`, {}))
      .status,
    200,
  );
  return content;
}
async function publish(f: Fixture, id: string) {
  assert.equal(
    (await f.call('post', `teacher/assignments/${id}/publish`, {}, 'TEACHER'))
      .status,
    200,
  );
}
async function start(f: Fixture, id: string, fields: object = {}) {
  const r = await f.call(
    'post',
    `learner/assignments/${id}/start`,
    fields,
    'STUDENT',
  );
  assert.equal(r.status, 200);
  return data<Session>(r);
}
async function complete(f: Fixture, run: Session, correct: boolean) {
  for (const type of ACTIVITY_ORDER) {
    const route = `learning/sessions/${run.id}/activities/${type}/attempts`;
    const response = await f.call('post', route, {}, 'STUDENT');
    assert.equal(response.status, 200);
    const attempt = data<Attempt>(response);
    const questions = await f.service.client.learningQuestion.findMany({
      where: { activityAttemptId: attempt.id },
      orderBy: { ordinal: 'asc' },
    });
    const expected = questions.map((q) => readKey(q.answerKey).expected);
    const answers = questions.map((q, i) => ({
      questionId: q.id,
      response: correct
        ? expected[i]
        : type === 'FILL_IN' || type === 'DICTATION'
          ? 'wrong synthetic response'
          : expected[(i + 1) % expected.length],
      responseNumber: 1,
    }));
    assert.equal(
      (
        await f.call(
          'post',
          `learning/attempts/${attempt.id}/answers`,
          { answers },
          'STUDENT',
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await f.call(
          'post',
          `learning/attempts/${attempt.id}/submit`,
          {},
          'STUDENT',
        )
      ).status,
      200,
    );
  }
}
void describe('Assignments actual HTTP/auth/Prisma on guarded isolated database', () => {
  void it('draft targets, owner isolation, atomic publish quality checks, filter/pagination and audit rollback', async () => {
    await adminFixture(async (f) => {
      const db = f.service.client;
      const own = await classroom(f);
      await member(f, own);
      const otherTeacher = await extraUser(f, 'OTHER_TEACHER', 'TEACHER');
      const other = await classroom(f, 'OTHER_TEACHER');
      const outsider = await extraUser(f, 'OUTSIDER', 'STUDENT');
      const topic = await f.createTopic('draft-assignment');
      const draft = await create(f, topic.id, []);
      assert.equal(draft.status, 'DRAFT');
      assert.equal(
        (
          await f.call(
            'get',
            `learner/assignments/${draft.id}`,
            undefined,
            'STUDENT',
          )
        ).status,
        404,
      );
      for (const [method, suffix, body] of [
        ['get', '', undefined],
        ['patch', '', { title: 'Hijack' }],
        ['post', '/publish', {}],
        ['post', '/archive', {}],
        ['get', '/results', undefined],
      ] as const)
        assert.equal(
          (
            await f.call(
              method,
              `teacher/assignments/${draft.id}${suffix}`,
              body,
              'OTHER_TEACHER',
            )
          ).status,
          404,
        );
      assert.equal(
        (
          await f.call(
            'post',
            `teacher/assignments/${draft.id}/publish`,
            {},
            'TEACHER',
          )
        ).status,
        400,
      );
      const auditBefore = await db.auditLog.count({
        where: { targetId: draft.id },
      });
      assert.equal(
        (
          await f.call(
            'patch',
            `teacher/assignments/${draft.id}`,
            { classroomIds: [own, other], studentIds: [outsider] },
            'TEACHER',
          )
        ).status,
        404,
      );
      assert.equal(
        await db.assignmentClassroomTarget.count({
          where: { assignmentId: draft.id },
        }),
        0,
      );
      assert.equal(
        await db.auditLog.count({ where: { targetId: draft.id } }),
        auditBefore,
      );
      assert.equal(
        (
          await f.call(
            'post',
            'teacher/assignments',
            { title: 'Task', topicId: topic.id, targetCefrLevel: 'B1' },
            'TEACHER',
          )
        ).status,
        400,
      );
      assert.equal(
        (
          await f.call(
            'post',
            'teacher/assignments',
            { title: 'Task', topicId: 'missing', targetCefrLevel: 'A1' },
            'TEACHER',
          )
        ).status,
        404,
      );
      assert.equal(
        (
          await f.call(
            'patch',
            `teacher/assignments/${draft.id}`,
            {
              classroomIds: [own],
              studentIds: [f.owned.users[1]],
              title: 'Literal %_ task',
            },
            'TEACHER',
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await f.call(
            'post',
            `teacher/assignments/${draft.id}/publish`,
            {},
            'TEACHER',
          )
        ).status,
        400,
      );
      const content = await publishedTopic(f);
      assert.equal(
        (
          await f.call(
            'patch',
            `teacher/assignments/${draft.id}`,
            { topicId: content.topic.id, dueAt: '2000-01-01T00:00:00Z' },
            'TEACHER',
          )
        ).status,
        400,
      );
      assert.equal(
        (
          await f.call(
            'patch',
            `teacher/assignments/${draft.id}`,
            { topicId: content.topic.id },
            'TEACHER',
          )
        ).status,
        200,
      );
      // Corrupt only this isolated fixture's media to prove PUBLISHED alone cannot bypass quality.
      await db.mediaAsset.update({
        where: { id: content.imageIds[0] },
        data: { status: 'DRAFT' },
      });
      assert.equal(
        (
          await f.call(
            'post',
            `teacher/assignments/${draft.id}/publish`,
            {},
            'TEACHER',
          )
        ).status,
        400,
      );
      assert.equal(
        (await db.assignment.findUniqueOrThrow({ where: { id: draft.id } }))
          .status,
        'DRAFT',
      );
      await db.mediaAsset.update({
        where: { id: content.imageIds[0] },
        data: { status: 'APPROVED' },
      });
      await publish(f, draft.id);
      assert.equal(
        (
          await f.call(
            'patch',
            `teacher/assignments/${draft.id}`,
            { classroomIds: [] },
            'TEACHER',
          )
        ).status,
        409,
      );
      const list = await f.call(
        'get',
        `teacher/assignments?status=PUBLISHED&classroomId=${own}&topicId=${content.topic.id}&search=${encodeURIComponent('%_')}&page=1&limit=1`,
        undefined,
        'TEACHER',
      );
      assert.equal(list.status, 200);
      assert.equal(metadata(list).total, 1);
      assert.equal(
        metadata(
          await f.call(
            'get',
            'teacher/assignments',
            undefined,
            'OTHER_TEACHER',
          ),
        ).total,
        0,
      );
      assert.equal(otherTeacher !== f.owned.users[2], true);
      const repo = new AssignmentRepository(f.service);
      await assert.rejects(
        repo.transaction(async (unit) => {
          await unit.update(f.owned.users[2], draft.id, { title: 'Rollback' });
          await unit.targets(f.owned.users[2], draft.id, [], []);
          await unit.audit('missing-actor', 'assignment.update', draft.id);
        }),
      );
      const after = await db.assignment.findUniqueOrThrow({
        where: { id: draft.id },
      });
      assert.equal(after.title, 'Literal %_ task');
      assert.equal(
        await db.assignmentClassroomTarget.count({
          where: { assignmentId: draft.id },
        }),
        1,
      );
      await assert.rejects(
        db.assignmentClassroomTarget.create({
          data: { assignmentId: draft.id, classroomId: own },
        }),
      );
      await assert.rejects(
        db.assignmentStudentTarget.create({
          data: { assignmentId: draft.id, studentId: f.owned.users[1] },
        }),
      );
    });
  });
  void it('deduplicates live class/direct grants, scopes learner progress and revokes all generic Learning access after class removal/archive', async () => {
    await adminFixture(async (f) => {
      const db = f.service.client,
        owner = f.owned.users[1];
      const own = await classroom(f);
      const membership = await member(f, own);
      const outsider = await extraUser(f, 'OUTSIDER', 'STUDENT');
      const topic = await publishedTopic(f);
      const a = await create(f, topic.topic.id, [own], [owner]);
      const classOnly = await create(f, topic.topic.id, [own]);
      await publish(f, a.id);
      await publish(f, classOnly.id);
      const list = await f.call(
        'get',
        'learner/assignments',
        undefined,
        'STUDENT',
      );
      assert.equal(list.status, 200);
      assert.equal(metadata(list).total, 2);
      const serialized = JSON.stringify(list.body);
      assert.equal(
        /classroomTargets|studentTargets|joinCodeHash|passwordHash|answerKey/.test(
          serialized,
        ),
        false,
      );
      assert.equal(
        metadata(
          await f.call('get', 'learner/assignments', undefined, 'OUTSIDER'),
        ).total,
        0,
      );
      assert.equal(
        (
          await f.call(
            'get',
            `learner/assignments/${a.id}`,
            undefined,
            'OUTSIDER',
          )
        ).status,
        404,
      );
      assert.equal(
        (
          await f.call(
            'post',
            `learner/assignments/${a.id}/start`,
            {},
            'OUTSIDER',
          )
        ).status,
        404,
      );
      const run = await start(f, classOnly.id);
      const attemptResponse = await f.call(
        'post',
        `learning/sessions/${run.id}/activities/AUDIO_TO_WORD/attempts`,
        {},
        'STUDENT',
      );
      assert.equal(attemptResponse.status, 200);
      const attempt = data<Attempt>(attemptResponse);
      assert.equal(
        (
          await f.call(
            'get',
            `learning/sessions/${run.id}`,
            undefined,
            'OUTSIDER',
          )
        ).status,
        404,
      );
      assert.equal(
        (
          await f.call(
            'get',
            `learning/attempts/${attempt.id}`,
            undefined,
            'OUTSIDER',
          )
        ).status,
        404,
      );
      await db.classroomMembership.update({
        where: { id: membership.id },
        data: { status: 'REMOVED', removedAt: new Date() },
      });
      assert.equal(
        (
          await f.call(
            'get',
            `learner/assignments/${classOnly.id}`,
            undefined,
            'STUDENT',
          )
        ).status,
        404,
      );
      for (const [method, route, body] of [
        ['get', `learning/sessions/${run.id}`, undefined],
        ['get', `learning/attempts/${attempt.id}`, undefined],
        [
          'post',
          `learning/sessions/${run.id}/activities/AUDIO_TO_WORD/attempts`,
          {},
        ],
        [
          'post',
          `learning/attempts/${attempt.id}/answers`,
          {
            answers: [
              {
                questionId: attempt.questions[0].id,
                response: 'x',
                responseNumber: 1,
              },
            ],
          },
        ],
        ['post', `learning/attempts/${attempt.id}/submit`, {}],
        ['post', `learning/sessions/${run.id}/abandon`, {}],
      ] as const)
        assert.equal(
          (await f.call(method, route, body, 'STUDENT')).status,
          404,
        );
      assert.equal(
        metadata(
          await f.call(
            'get',
            `teacher/assignments/${classOnly.id}/results`,
            undefined,
            'TEACHER',
          ),
        ).total,
        0,
      );
      assert.equal(
        (
          await f.call(
            'get',
            `learner/assignments/${a.id}`,
            undefined,
            'STUDENT',
          )
        ).status,
        200,
      ); // explicit direct grant remains
      // Re-establish only this synthetic fixture to independently verify class archival.
      await db.classroomMembership.update({
        where: { id: membership.id },
        data: { status: 'ACTIVE', removedAt: null },
      });
      assert.equal(
        (await f.call('post', `classrooms/${own}/archive`, {}, 'TEACHER'))
          .status,
        200,
      );
      assert.equal(
        (
          await f.call(
            'get',
            `learner/assignments/${classOnly.id}`,
            undefined,
            'STUDENT',
          )
        ).status,
        404,
      );
      const directRun = await start(f, a.id);
      await f.call(
        'post',
        `teacher/assignments/${a.id}/archive`,
        {},
        'TEACHER',
      );
      assert.equal(
        (
          await f.call(
            'get',
            `learning/sessions/${directRun.id}`,
            undefined,
            'STUDENT',
          )
        ).status,
        404,
      );
      assert.equal(
        await db.learningSession.count({
          where: { assignmentId: { in: [a.id, classOnly.id] } },
        }),
        2,
      );
      assert.equal(
        await db.answerRecord.count({
          where: { activityAttempt: { session: { userId: outsider } } },
        }),
        0,
      );
    });
  });
  void it('start/resume isolation, concurrent full-run retries, real five-activity scores and due-date enforcement', async () => {
    await adminFixture(async (f) => {
      const db = f.service.client;
      const own = await classroom(f);
      await member(f, own);
      const topic = await publishedTopic(f);
      const a = await create(f, topic.topic.id, [own], [], {
        maxRuns: 2,
        passPercent: 80,
      });
      await publish(f, a.id);
      const selfStudy = await f.call(
        'post',
        'learning/sessions',
        { topicSlug: topic.topic.slug },
        'STUDENT',
      );
      assert.equal(selfStudy.status, 200);
      const parallel = await Promise.all([start(f, a.id), start(f, a.id)]);
      const run = parallel[0];
      assert.equal(run.id, parallel[1].id);
      assert.notEqual(run.id, idBody(selfStudy));
      assert.equal(
        await db.learningSession.count({ where: { assignmentId: a.id } }),
        1,
      );
      await complete(f, run, false);
      const first = data<Detail>(
        await f.call(
          'get',
          `learner/assignments/${a.id}`,
          undefined,
          'STUDENT',
        ),
      );
      assert.equal(first.progress.state, 'COMPLETED');
      assert.equal(first.progress.bestScore, 0);
      assert.equal(first.progress.passed, false);
      assert.equal((await start(f, a.id)).id, run.id);
      assert.equal(
        (
          await f.call(
            'post',
            `learning/sessions/${run.id}/activities/DICTATION/attempts`,
            {},
            'STUDENT',
          )
        ).status,
        409,
      );
      const retried = await Promise.all([
        start(f, a.id, { retry: true }),
        start(f, a.id, { retry: true }),
      ]);
      assert.equal(retried[0].id, retried[1].id);
      assert.notEqual(retried[0].id, run.id);
      await complete(f, retried[0], true);
      const final = data<Detail>(
        await f.call(
          'get',
          `learner/assignments/${a.id}`,
          undefined,
          'STUDENT',
        ),
      );
      assert.equal(final.progress.bestScore, 25);
      assert.equal(final.progress.maxScore, 25);
      assert.equal(final.progress.percent, 100);
      assert.equal(final.progress.passed, true);
      assert.equal(final.progress.runsStarted, 2);
      assert.equal(
        (
          await f.call(
            'post',
            `learner/assignments/${a.id}/start`,
            { retry: true },
            'STUDENT',
          )
        ).status,
        409,
      );
      const results = await f.call(
        'get',
        `teacher/assignments/${a.id}/results?page=1&limit=1`,
        undefined,
        'TEACHER',
      );
      assert.equal(metadata(results).total, 1);
      const output = JSON.stringify(results.body);
      for (const forbidden of [
        run.id,
        retried[0].id,
        'answerKey',
        'rawResponse',
        'contentSnapshot',
      ])
        assert.equal(output.includes(forbidden), false);
      const independent = await verifiedTestDatabaseService();
      try {
        assert.equal(
          await independent.client.learningSession.count({
            where: { assignmentId: a.id, status: 'COMPLETED' },
          }),
          2,
        );
      } finally {
        await independent.onModuleDestroy();
      }
      const late = await create(f, topic.topic.id, [own]);
      await publish(f, late.id);
      const lateRun = await start(f, late.id);
      const attemptResponse = await f.call(
        'post',
        `learning/sessions/${lateRun.id}/activities/AUDIO_TO_WORD/attempts`,
        {},
        'STUDENT',
      );
      const attempt = data<Attempt>(attemptResponse);
      assert.equal(attemptResponse.status, 200);
      await db.assignment.update({
        where: { id: late.id },
        data: { dueAt: new Date('2000-01-01Z') },
      });
      assert.equal(
        (
          await f.call(
            'post',
            `learner/assignments/${late.id}/start`,
            {},
            'STUDENT',
          )
        ).status,
        409,
      );
      assert.equal(
        (
          await f.call(
            'post',
            `learning/attempts/${attempt.id}/answers`,
            {
              answers: [
                {
                  questionId: attempt.questions[0].id,
                  response: 'invalid',
                  responseNumber: 1,
                },
              ],
            },
            'STUDENT',
          )
        ).status,
        409,
      );
      assert.equal(
        (
          await f.call(
            'post',
            `learning/attempts/${attempt.id}/submit`,
            {},
            'STUDENT',
          )
        ).status,
        409,
      );
      assert.equal(
        (
          await f.call(
            'post',
            `learning/sessions/${lateRun.id}/activities/AUDIO_TO_WORD/attempts`,
            {},
            'STUDENT',
          )
        ).status,
        409,
      );
      const overdue = data<Detail>(
        await f.call(
          'get',
          `learner/assignments/${late.id}`,
          undefined,
          'STUDENT',
        ),
      );
      assert.equal(overdue.progress.isOverdue, true);
      assert.equal(overdue.progress.mayStart, false);
      assert.equal(
        (
          await f.call(
            'get',
            `learning/attempts/${attempt.id}`,
            undefined,
            'STUDENT',
          )
        ).status,
        200,
      );
    });
  });
});

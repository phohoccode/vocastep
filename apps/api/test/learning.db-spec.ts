import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NotFoundException } from '@nestjs/common';
import { adminFixture } from './support/admin-fixture';
import { assertNoAnswerMaterial } from './support/learning-fixture';
import { ACTIVITY_ORDER, readKey, json } from '../src/learning/learning.engine';
import { LearningService } from '../src/learning/learning.service';
import { LearningRepository } from '../src/learning/learning.repository';
import { verifiedTestDatabaseService } from './support/database-client';
import { authApp, authEnvironment } from './support/auth-app';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { randomBytes } from 'node:crypto';

type Fixture = Parameters<Parameters<typeof adminFixture>[0]>[0];
type SessionView = Awaited<ReturnType<LearningService['create']>>;
type AttemptView = Awaited<ReturnType<LearningService['start']>>;
const data = <T>(body: unknown): T => (body as { data: T }).data;
async function published(f: Fixture) {
  const content = await f.publishable('learning', true);
  assert.equal(
    (await f.call('post', `admin/topics/${content.topic.id}/publish`, {}))
      .status,
    200,
  );
  return content;
}
async function session(f: Fixture) {
  const content = await published(f);
  const response = await f.call(
    'post',
    'learning/sessions',
    { topicSlug: content.topic.slug },
    'STUDENT',
  );
  assert.equal(response.status, 200);
  return { ...content, session: data<SessionView>(response.body) };
}
async function start(f: Fixture, id: string, type = ACTIVITY_ORDER[0]) {
  const response = await f.call(
    'post',
    `learning/sessions/${id}/activities/${type}/attempts`,
    {},
    'STUDENT',
  );
  assert.equal(response.status, 200);
  return data<AttemptView>(response.body);
}
async function answers(f: Fixture, attempt: AttemptView) {
  const rows = await f.service.client.learningQuestion.findMany({
    where: { activityAttemptId: attempt.id },
    orderBy: { ordinal: 'asc' },
  });
  return rows.map((q) => ({
    questionId: q.id,
    response: readKey(q.answerKey).expected,
    responseNumber: 1,
  }));
}

async function freshApi(
  userId: string,
  run: (
    call: (
      method: 'get' | 'post',
      route: string,
      body?: object,
    ) => Promise<request.Response>,
  ) => Promise<void>,
) {
  const service = await verifiedTestDatabaseService();
  const config = authEnvironment();
  const app = await authApp(config, undefined, service);
  try {
    assert(config.AUTH);
    const token = await new JwtService().signAsync(
      { tokenUse: 'access' },
      {
        subject: userId,
        secret: config.AUTH.secret,
        issuer: config.AUTH.issuer,
        audience: config.AUTH.audience,
        expiresIn: 120,
      },
    );
    await run(async (method, route, body) => {
      const req = request(app.getHttpServer())
        [method]('/api/v1/learning/' + route)
        .set('Origin', 'http://localhost:3000')
        .set('Authorization', 'Bearer ' + token);
      if (body !== undefined) req.send(body);
      return await req;
    });
  } finally {
    await app.close();
    await service.onModuleDestroy();
  }
}

void describe('Learning API real MariaDB persistence (guarded, isolated fixtures)', () => {
  void it('persists authoritative identity/level, first-response scores and retry history across fresh clients/API instances', async () => {
    await adminFixture(async (f) => {
      const state = await session(f);
      const stored = await f.service.client.learningSession.findUniqueOrThrow({
        where: { id: state.session.id },
      });
      assert.equal(stored.topicId, state.topic.id);
      assert.equal(stored.targetCefrLevel, 'A1');
      assert.equal(stored.status, 'ACTIVE');
      assert.equal(stored.totalScore, null);
      assert.equal(
        (
          await f.service.client.user.findUniqueOrThrow({
            where: { id: stored.userId },
          })
        ).role,
        'STUDENT',
      );
      for (const type of ACTIVITY_ORDER) {
        const attempt = await start(f, stored.id, type);
        const correct = await answers(f, attempt);
        const first =
          type === 'FILL_IN'
            ? correct.map((a) => ({
                ...a,
                response: 'synthetic incorrect response',
              }))
            : correct;
        assert.equal(
          (
            await f.call(
              'post',
              `learning/attempts/${attempt.id}/answers`,
              { answers: first },
              'STUDENT',
            )
          ).status,
          200,
        );
        // Separate pool and Nest app prove saved prompts/responses, not in-memory state.
        await freshApi(stored.userId, async (call) => {
          const resumed = await call('get', `attempts/${attempt.id}`);
          assert.equal(resumed.status, 200);
          const view = data<AttemptView>(resumed.body);
          assert.equal(view.score, null);
          assert.equal(view.review.length, 0);
          assert.deepEqual(
            view.questions.map((q) => q.prompt),
            attempt.questions.map((q) => q.prompt),
          );
          assert.deepEqual(
            view.questions.map((q) => q.responses[0].response),
            first.map((a) => a.response),
          );
          assertNoAnswerMaterial(resumed.body as unknown);
          if (type === 'FILL_IN') {
            assert.equal(
              (
                await call('post', `attempts/${attempt.id}/answers`, {
                  answers: correct.map((a) => ({
                    ...a,
                    response: '  ' + a.response.toUpperCase() + '  ',
                    responseNumber: 2,
                  })),
                })
              ).status,
              200,
            );
          }
          const submit = await call(
            'post',
            `attempts/${attempt.id}/submit`,
            {},
          );
          assert.equal(submit.status, 200);
          const result = data<AttemptView>(submit.body);
          assert.equal(result.score, type === 'FILL_IN' ? 0 : 5);
          if (type === 'FILL_IN')
            assert(
              result.review.every(
                (q) =>
                  !q.firstTryCorrect &&
                  q.finalCorrect &&
                  q.responses.length === 2,
              ),
            );
        });
      }
      const retry = await start(f, stored.id, 'FILL_IN');
      assert.equal(retry.attemptNumber, 2);
      assert.equal(
        (
          await f.call(
            'post',
            `learning/attempts/${retry.id}/answers`,
            { answers: await answers(f, retry) },
            'STUDENT',
          )
        ).status,
        200,
      );
      assert.equal(
        data<AttemptView>(
          (
            await f.call(
              'post',
              `learning/attempts/${retry.id}/submit`,
              {},
              'STUDENT',
            )
          ).body,
        ).score,
        5,
      );
      await freshApi(stored.userId, async (call) => {
        const resumed = await call('get', `sessions/${stored.id}`);
        assert.equal(resumed.status, 200);
        const view = data<SessionView>(resumed.body);
        assert.equal(view.status, 'COMPLETED');
        assert.equal(view.completedActivities, 5);
        assert.equal(view.totalScore, 20);
        assert.deepEqual(
          view.activities[3].attempts.map((a) => [a.attemptNumber, a.score]),
          [
            [1, 0],
            [2, 5],
          ],
        );
        const prior = data<AttemptView>(
          (await call('get', `attempts/${view.activities[3].attempts[0].id}`))
            .body,
        );
        assert(prior.review.every((q) => q.responses.length === 2));
      });
    });
  });

  void it('rejects foreign authenticated learners and cross-question batches without changing persisted answers', async () => {
    await adminFixture(async (f) => {
      const state = await session(f),
        attempt = await start(f, state.session.id);
      const otherId = randomBytes(12).toString('hex');
      f.owned.users.push(otherId);
      await f.service.client.user.create({
        data: {
          id: otherId,
          email: `${otherId}@example.test`,
          displayName: 'Isolated second learner',
          passwordHash: 'disabled-test-account',
        },
      });
      await freshApi(otherId, async (call) => {
        for (const [method, route, body] of [
          ['get', `sessions/${state.session.id}`, undefined],
          [
            'post',
            `sessions/${state.session.id}/activities/AUDIO_TO_WORD/attempts`,
            {},
          ],
          ['get', `attempts/${attempt.id}`, undefined],
          [
            'post',
            `attempts/${attempt.id}/answers`,
            { answers: await answers(f, attempt) },
          ],
          ['post', `attempts/${attempt.id}/submit`, {}],
          ['post', `sessions/${state.session.id}/abandon`, {}],
        ] as const) {
          const result = await call(method, route, body);
          assert.equal(result.status, 404);
          assertNoAnswerMaterial(result.body as unknown);
        }
      });
      const first = (await answers(f, attempt))[0];
      assert.equal(
        (
          await f.call(
            'post',
            `learning/attempts/${attempt.id}/answers`,
            { answers: [first, { ...first, questionId: otherId }] },
            'STUDENT',
          )
        ).status,
        404,
      );
      assert.equal(
        await f.service.client.answerRecord.count({
          where: { activityAttemptId: attempt.id },
        }),
        0,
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
      const abandon = () =>
        f.call(
          'post',
          `learning/sessions/${state.session.id}/abandon`,
          {},
          'STUDENT',
        );
      assert.equal((await abandon()).status, 200);
      assert.equal((await abandon()).status, 200);
      assert.equal(
        (
          await f.call(
            'post',
            `learning/attempts/${attempt.id}/answers`,
            { answers: [first] },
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
            `learning/sessions/${state.session.id}/activities/AUDIO_TO_WORD/attempts`,
            {},
            'STUDENT',
          )
        ).status,
        409,
      );
    });
  });

  void it('rejects draft, mismatched-level and unsuitable published content before persisting any run', async () => {
    await adminFixture(async (f) => {
      const draft = await f.publishable('eligibility', true);
      const create = (targetLevel = 'A1') =>
        f.call(
          'post',
          'learning/sessions',
          { topicSlug: draft.topic.slug, targetLevel },
          'STUDENT',
        );
      assert.equal((await create()).status, 404);
      assert.equal(
        (await f.call('post', `admin/topics/${draft.topic.id}/publish`, {}))
          .status,
        200,
      );
      assert.equal((await create('B1')).status, 400);
      assert.equal(
        await f.service.client.learningSession.count({
          where: { topicId: draft.topic.id },
        }),
        0,
      );
      // Published editorial content with duplicate assets is unsuitable for matching games.
      const unsuitable = await f.publishable('ambiguous');
      assert.equal(
        (
          await f.call(
            'post',
            `admin/topics/${unsuitable.topic.id}/publish`,
            {},
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await f.call(
            'post',
            'learning/sessions',
            { topicSlug: unsuitable.topic.slug },
            'STUDENT',
          )
        ).status,
        422,
      );
      assert.equal(
        await f.service.client.learningSession.count({
          where: { topicId: unsuitable.topic.id },
        }),
        0,
      );
      const created = await create();
      assert.equal(created.status, 200);
      const attempt = await start(f, data<SessionView>(created.body).id);
      const questions = await f.service.client.learningQuestion.findMany({
        where: { activityAttemptId: attempt.id },
        include: { sense: { include: { entry: true } } },
      });
      assert.equal(questions.length, 5);
      assert(
        questions.every(
          (q) =>
            draft.senseIds.includes(q.senseId) &&
            q.sense.cefrLevel === 'A1' &&
            q.sense.status === 'PUBLISHED' &&
            q.sense.entry.status === 'PUBLISHED',
        ),
      );
    });
  });
  void it('round-trips exact questions, completes all five and preserves scores/retry history', async () => {
    await adminFixture(async (f) => {
      const state = await session(f);
      for (const type of ACTIVITY_ORDER) {
        const attempt = await start(f, state.session.id, type);
        assert.deepEqual(await start(f, state.session.id, type), attempt);
        assert.deepEqual(
          data<AttemptView>(
            (
              await f.call(
                'get',
                `learning/attempts/${attempt.id}`,
                undefined,
                'STUDENT',
              )
            ).body,
          ),
          attempt,
        );
        const words = (
          await f.service.client.vocabularyEntry.findMany({
            where: { id: { in: state.entryIds } },
          })
        ).map((e) => e.headword);
        assertNoAnswerMaterial(
          attempt,
          ['AUDIO_TO_IMAGE', 'DICTATION', 'FILL_IN'].includes(type)
            ? words
            : [],
        );
        const receipt = await f.call(
          'post',
          `learning/attempts/${attempt.id}/answers`,
          { answers: await answers(f, attempt) },
          'STUDENT',
        );
        assert.equal(receipt.status, 200);
        assertNoAnswerMaterial(receipt.body as unknown);
        const response = await f.call(
          'post',
          `learning/attempts/${attempt.id}/submit`,
          {},
          'STUDENT',
        );
        assert.equal(response.status, 200);
        const completed = data<AttemptView>(response.body);
        assert.equal(completed.score, 5);
        assert.equal(completed.review.length, 5);
        assert.deepEqual(
          data<AttemptView>(
            (
              await f.call(
                'post',
                `learning/attempts/${attempt.id}/submit`,
                {},
                'STUDENT',
              )
            ).body,
          ),
          completed,
        );
      }
      const saved = await f.service.client.learningSession.findUniqueOrThrow({
        where: { id: state.session.id },
      });
      assert.equal(saved.status, 'COMPLETED');
      assert.equal(saved.totalScore, 25);
      assert.equal(saved.completedActivities, 5);
      assert.equal(saved.activeKey, null);
      const retry = await start(f, state.session.id, 'DICTATION');
      assert.equal(retry.attemptNumber, 2);
      assert.equal(
        (
          await f.call(
            'post',
            `learning/sessions/${saved.id}/abandon`,
            {},
            'STUDENT',
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await f.service.client.learningSession.findUniqueOrThrow({
            where: { id: saved.id },
          })
        ).status,
        'COMPLETED',
      );
      assert.equal(
        await f.service.client.answerRecord.count({
          where: { activityAttempt: { sessionId: saved.id } },
        }),
        25,
      );
    });
  });
  void it('racing create/start/answer/submit requests never duplicate active state or totals', async () => {
    await adminFixture(async (f) => {
      const content = await published(f);
      const create = () =>
        f.call(
          'post',
          'learning/sessions',
          { topicSlug: content.topic.slug },
          'STUDENT',
        );
      const creates = await Promise.all([create(), create(), create()]);
      assert(creates.every((r) => [200, 409].includes(r.status)));
      const sessions = await f.service.client.learningSession.findMany({
        where: { topicId: content.topic.id },
      });
      assert.equal(sessions.length, 1);
      const id = sessions[0].id;
      const begin = () =>
        f.call(
          'post',
          `learning/sessions/${id}/activities/AUDIO_TO_WORD/attempts`,
          {},
          'STUDENT',
        );
      const starts = await Promise.all([begin(), begin(), begin()]);
      assert(starts.every((r) => [200, 409].includes(r.status)));
      assert.equal(
        await f.service.client.learningActivityAttempt.count({
          where: { sessionId: id },
        }),
        1,
      );
      const attempt = await start(f, id),
        body = { answers: await answers(f, attempt) };
      const record = () =>
        f.call(
          'post',
          `learning/attempts/${attempt.id}/answers`,
          body,
          'STUDENT',
        );
      const records = await Promise.all([record(), record()]);
      assert.deepEqual(records.map((r) => r.status).sort(), [200, 409]);
      const finish = () =>
        f.call('post', `learning/attempts/${attempt.id}/submit`, {}, 'STUDENT');
      const results = await Promise.all([finish(), finish()]);
      assert(results.every((r) => [200, 409].includes(r.status)));
      const result = data<AttemptView>((await finish()).body);
      assert.equal(result.score, 5);
      assert.equal(
        await f.service.client.answerRecord.count({
          where: { activityAttemptId: attempt.id },
        }),
        5,
      );
      assert.equal(
        (
          await f.service.client.learningSession.findUniqueOrThrow({
            where: { id },
          })
        ).completedActivities,
        1,
      );
    });
  });
  void it('enforces ownership, sequence and content-change recovery on real persisted state', async () => {
    await adminFixture(async (f) => {
      const state = await session(f),
        attempt = await start(f, state.session.id);
      assert.equal(
        (
          await f.call(
            'post',
            `learning/sessions/${state.session.id}/activities/DICTATION/attempts`,
            {},
            'STUDENT',
          )
        ).status,
        409,
      );
      const learning = f.app.get(LearningService);
      for (const action of [
        () => learning.session('foreign', state.session.id),
        () => learning.attempt('foreign', attempt.id),
        () => learning.answers('foreign', attempt.id, []),
        () => learning.submit('foreign', attempt.id),
        () => learning.abandon('foreign', state.session.id),
      ])
        await assert.rejects(action, NotFoundException);
      assert.equal(
        (await f.call('post', `admin/topics/${state.topic.id}/unpublish`, {}))
          .status,
        200,
      );
      assert.equal(
        (
          await f.call(
            'get',
            `learning/attempts/${attempt.id}`,
            undefined,
            'STUDENT',
          )
        ).status,
        409,
      );
      assert.equal(
        (
          await f.call(
            'post',
            `learning/sessions/${state.session.id}/abandon`,
            {},
            'STUDENT',
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await f.service.client.learningActivityAttempt.findUniqueOrThrow({
            where: { id: attempt.id },
          })
        ).status,
        'ABANDONED',
      );
    });
  });
  void it('rolls back dependent rows, enforces restricted history and composite question ownership', async () => {
    await adminFixture(async (f) => {
      const state = await session(f),
        attempt = await start(f, state.session.id);
      const response = (await answers(f, attempt))[0];
      const repo = f.app.get(LearningRepository);
      await assert.rejects(
        repo.transaction(async (unit) => {
          await unit.createAnswer({
            questionId: response.questionId,
            activityAttemptId: attempt.id,
            rawResponse: response.response,
            normalizedResponse: response.response,
            isCorrect: true,
            responseNumber: 1,
          });
          throw new Error('Injected rollback');
        }),
      );
      assert.equal(
        await f.service.client.answerRecord.count({
          where: { activityAttemptId: attempt.id },
        }),
        0,
      );
      await assert.rejects(
        f.service.client.topic.delete({ where: { id: state.topic.id } }),
        { code: 'P2003' },
      );
      await assert.rejects(
        f.service.client.vocabularySense.delete({
          where: { id: state.senseIds[0] },
        }),
        { code: 'P2003' },
      );
      const second = await f.service.client.learningActivityAttempt.create({
        data: {
          sessionId: state.session.id,
          activityType: 'WORD_TO_IMAGE',
          sequenceOrder: 2,
          attemptNumber: 1,
          status: 'ABANDONED',
        },
      });
      await assert.rejects(
        f.service.client.answerRecord.create({
          data: {
            questionId: response.questionId,
            activityAttemptId: second.id,
            responseNumber: 1,
            rawResponse: 'synthetic',
            normalizedResponse: 'synthetic',
            isCorrect: false,
          },
        }),
        { code: 'P2003' },
      );
      const stored = await f.service.client.learningQuestion.findUniqueOrThrow({
        where: { id: response.questionId },
      });
      const client = f.service.client;
      await assert.rejects(
        client.learningActivityAttempt.create({
          data: {
            sessionId: state.session.id,
            activityType: 'WORD_TO_IMAGE',
            sequenceOrder: 2,
            attemptNumber: 2,
            activeKey: state.session.id,
          },
        }),
        { code: 'P2002' },
      );
      await assert.rejects(
        client.learningQuestion.create({
          data: {
            activityAttemptId: attempt.id,
            ordinal: stored.ordinal,
            activityType: stored.activityType,
            senseId: stored.senseId,
            prompt: json(stored.prompt),
            answerKey: json(stored.answerKey),
          },
        }),
        { code: 'P2002' },
      );
      await assert.rejects(
        client.learningActivityAttempt.delete({ where: { id: attempt.id } }),
        { code: 'P2003' },
      );
      // SQL CHECKs are not represented in Prisma's schema; prove actual enforcement.
      await assert.rejects(
        client.$executeRaw`UPDATE LearningActivityAttempt SET sequenceOrder = 5 WHERE id = ${attempt.id}`,
        { code: 'P2010' },
      );
      for (const counter of [0, 6])
        await assert.rejects(
          client.$executeRaw`
        INSERT INTO AnswerRecord (id, questionId, activityAttemptId, responseNumber, rawResponse, normalizedResponse, isCorrect)
        VALUES (${randomBytes(12).toString('hex')}, ${stored.id}, ${attempt.id}, ${counter}, 'synthetic', 'synthetic', false)`,
          { code: 'P2010' },
        );
      await assert.rejects(
        client.$executeRaw`UPDATE LearningQuestion SET prompt = 'invalid-json' WHERE id = ${stored.id}`,
        { code: 'P2010' },
      );
      const answerData = {
        questionId: stored.id,
        activityAttemptId: attempt.id,
        responseNumber: 1,
        rawResponse: response.response,
        normalizedResponse: response.response,
        isCorrect: true,
      };
      await client.answerRecord.create({ data: answerData });
      await assert.rejects(client.answerRecord.create({ data: answerData }), {
        code: 'P2002',
      });
      const changedQuestionId = randomBytes(12).toString('hex');
      await client.learningQuestion.update({
        where: { id: stored.id },
        data: { id: changedQuestionId },
      });
      assert.equal(
        await client.answerRecord.count({
          where: {
            questionId: changedQuestionId,
            activityAttemptId: attempt.id,
          },
        }),
        1,
      );
      assert.equal(
        (
          await client.learningActivityAttempt.findUniqueOrThrow({
            where: { id: attempt.id },
          })
        ).sequenceOrder,
        1,
      );
      assert.equal(typeof readKey(stored.answerKey).expected, 'string');
      assert.deepEqual(
        stored.prompt,
        json(
          attempt.questions.find((q) => q.id === response.questionId)!.prompt,
        ),
      );
      const rows = await f.service.client.$queryRaw<
        { value: string }[]
      >`SELECT DATE_FORMAT(startedAt,'%Y-%m-%dT%H:%i:%s.%f') AS value FROM LearningActivityAttempt WHERE id = ${attempt.id}`;
      const persisted =
        await f.service.client.learningActivityAttempt.findUniqueOrThrow({
          where: { id: attempt.id },
        });
      assert.equal(
        rows[0].value.slice(0, 23),
        persisted.startedAt.toISOString().slice(0, 23),
      );
      const privateResponse = await f.call(
        'get',
        `learning/attempts/${attempt.id}`,
        undefined,
        'STUDENT',
      );
      assert.equal(
        (privateResponse.body as { success: boolean }).success,
        true,
      );
    });
  });
});

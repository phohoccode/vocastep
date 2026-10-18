import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NotFoundException } from '@nestjs/common';
import { adminFixture } from './support/admin-fixture';
import { assertNoAnswerMaterial } from './support/learning-fixture';
import { ACTIVITY_ORDER, readKey, json } from '../src/learning/learning.engine';
import { LearningService } from '../src/learning/learning.service';
import { LearningRepository } from '../src/learning/learning.repository';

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

void describe('Learning API real MariaDB persistence (guarded, isolated fixtures)', () => {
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

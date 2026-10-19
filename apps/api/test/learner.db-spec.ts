import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { randomBytes } from 'node:crypto';
import { adminFixture } from './support/admin-fixture';
import { ACTIVITY_ORDER } from '../src/learning/learning.engine';
import { LearnerRepository } from '../src/learner/learner.repository';
import { LearnerService } from '../src/learner/learner.service';
import type { LearningSessionStatus } from '../src/generated/prisma/enums';
import type { LearningActivityAttempt } from '../src/generated/prisma/client';

/** Synthetic relational fixtures only in the existing guarded disposable DB workflow.
 * No uploaded/approved media, real content, game shortcut or external transfer. */
void describe('Learner progress real Prisma queries (isolated DB)', () => {
  void it('derives owned history, frozen scores, visibility and deduplicated first-error review without writes', async () => {
    await adminFixture(async (f) => {
      const db = f.service.client;
      const learner = new LearnerService(new LearnerRepository(f.service));
      const owner = f.owned.users[1];
      const other = f.owned.users[2];
      const empty = await learner.dashboard(owner);
      assert.equal(empty.summary.hasActivity, false);
      assert.equal(empty.summary.accuracyPercent, null);
      assert.equal(
        (await learner.reviewWords(owner, { page: 1, limit: 20 })).meta.total,
        0,
      );

      const topic = await f.createTopic('progress');
      const hidden = await f.createTopic('hidden');
      const future = await f.createTopic('future');
      const pre = await f.createTopic('pre', 'PRE_A1');
      const entry = await f.createEntry('review');
      const sense = await f.createSense(entry.id);
      const hiddenSense = await f.createSense(entry.id, 'A2');
      const secondEntry = await f.createEntry('second-review');
      const secondSense = await f.createSense(secondEntry.id);
      await db.topic.updateMany({
        where: { id: { in: [topic.id, pre.id] } },
        data: { status: 'PUBLISHED', publishedAt: new Date('2026-01-01Z') },
      });
      await db.topic.update({
        where: { id: future.id },
        data: { status: 'PUBLISHED', publishedAt: new Date('2099-01-01Z') },
      });
      await db.vocabularyEntry.update({
        where: { id: entry.id },
        data: { status: 'PUBLISHED' },
      });
      await db.vocabularySense.update({
        where: { id: sense.id },
        data: { status: 'PUBLISHED' },
      });
      const now = new Date('2026-02-01Z');
      await db.vocabularyEntry.update({
        where: { id: secondEntry.id },
        data: { status: 'PUBLISHED' },
      });
      await db.vocabularySense.update({
        where: { id: secondSense.id },
        data: { status: 'PUBLISHED' },
      });
      const run = (
        status: LearningSessionStatus,
        topicId = topic.id,
        userId = owner,
        level: 'A1' | 'PRE_A1' = 'A1',
      ) =>
        db.learningSession.create({
          data: {
            id: randomBytes(12).toString('hex'),
            userId,
            topicId,
            targetCefrLevel: level,
            status,
            contentSnapshot: { privateSnapshot: 'must never escape' },
            startedAt: now,
            lastActivityAt: now,
            completedActivities:
              status === 'COMPLETED' ? 5 : status === 'ABANDONED' ? 1 : 0,
            completedAt: status === 'ACTIVE' ? null : now,
            totalScore: status === 'COMPLETED' ? 24 : null,
          },
        });
      const completed = await run('COMPLETED');
      const active = await run('ACTIVE');
      const abandoned = await run('ABANDONED');
      const missing = await run('COMPLETED', pre.id, owner, 'PRE_A1');
      await db.learningSession.update({
        where: { id: missing.id },
        data: { totalScore: null },
      });
      await run('COMPLETED', hidden.id);
      await run('COMPLETED', future.id);
      const foreign = await run('COMPLETED', topic.id, other);
      const attempts: LearningActivityAttempt[] = [];
      for (const [index, activityType] of ACTIVITY_ORDER.entries()) {
        attempts.push(
          await db.learningActivityAttempt.create({
            data: {
              sessionId: completed.id,
              activityType,
              sequenceOrder: index + 1,
              attemptNumber: 1,
              status: 'COMPLETED',
              completedAt: now,
              score: index === 0 ? 4 : 5,
              maxScore: 5,
              correctCount: index === 0 ? 4 : 5,
              questionCount: 5,
            },
          }),
        );
      }
      const retry = await db.learningActivityAttempt.create({
        data: {
          sessionId: completed.id,
          activityType: ACTIVITY_ORDER[0],
          sequenceOrder: 1,
          attemptNumber: 2,
          status: 'COMPLETED',
          completedAt: now,
          score: 5,
          maxScore: 5,
          correctCount: 5,
          questionCount: 5,
        },
      });
      const pending = await db.learningActivityAttempt.create({
        data: {
          sessionId: active.id,
          activityType: ACTIVITY_ORDER[0],
          sequenceOrder: 1,
          attemptNumber: 1,
          status: 'IN_PROGRESS',
        },
      });
      const firstAbandoned = await db.learningActivityAttempt.create({
        data: {
          sessionId: abandoned.id,
          activityType: ACTIVITY_ORDER[0],
          sequenceOrder: 1,
          attemptNumber: 1,
          status: 'ABANDONED',
          completedAt: now,
        },
      });
      const submittedAfterAbandoned = await db.learningActivityAttempt.create({
        data: {
          sessionId: abandoned.id,
          activityType: ACTIVITY_ORDER[0],
          sequenceOrder: 1,
          attemptNumber: 2,
          status: 'COMPLETED',
          completedAt: now,
          score: 0,
          maxScore: 5,
          correctCount: 0,
          questionCount: 5,
        },
      });
      const foreignAttempt = await db.learningActivityAttempt.create({
        data: {
          sessionId: foreign.id,
          activityType: ACTIVITY_ORDER[0],
          sequenceOrder: 1,
          attemptNumber: 1,
          status: 'COMPLETED',
          completedAt: now,
          score: 0,
          maxScore: 5,
        },
      });
      const answer = async (
        attempt: LearningActivityAttempt,
        ordinal: number,
        senseId = sense.id,
        correct = false,
      ) => {
        const q = await db.learningQuestion.create({
          data: {
            activityAttemptId: attempt.id,
            activityType: attempt.activityType,
            ordinal,
            senseId,
            prompt: { privatePrompt: 'must not escape' },
            answerKey: { privateKey: 'must not escape' },
          },
        });
        await db.answerRecord.create({
          data: {
            questionId: q.id,
            activityAttemptId: attempt.id,
            responseNumber: 1,
            rawResponse: 'private raw response',
            normalizedResponse: 'private normalized response',
            isCorrect: correct,
            submittedAt: now,
          },
        });
        return q;
      };
      const wrong = await answer(attempts[0], 1);
      await db.answerRecord.create({
        data: {
          questionId: wrong.id,
          activityAttemptId: attempts[0].id,
          responseNumber: 2,
          rawResponse: 'corrected',
          normalizedResponse: 'corrected',
          isCorrect: true,
          submittedAt: now,
        },
      });
      await answer(attempts[1], 1);
      const initiallyCorrect = await answer(attempts[1], 2, sense.id, true);
      await db.answerRecord.create({
        data: {
          questionId: initiallyCorrect.id,
          activityAttemptId: attempts[1].id,
          responseNumber: 2,
          rawResponse: 'later wrong',
          normalizedResponse: 'later wrong',
          isCorrect: false,
          submittedAt: now,
        },
      });
      await answer(attempts[1], 3, hiddenSense.id);
      await answer(attempts[2], 1, secondSense.id);
      await answer(retry, 1);
      await answer(pending, 1);
      await answer(firstAbandoned, 1);
      await answer(submittedAfterAbandoned, 1);
      await answer(foreignAttempt, 1);

      await db.learningSession.updateMany({
        where: { userId: owner },
        data: { lastActivityAt: now },
      });
      const before = await db.learningSession.findMany({
        where: { userId: owner },
        orderBy: { id: 'asc' },
      });
      const dashboard = await learner.dashboard(owner);
      assert.deepEqual(
        [
          dashboard.summary.startedSessions,
          dashboard.summary.completedSessions,
          dashboard.summary.activeSessions,
          dashboard.summary.abandonedSessions,
        ],
        [4, 2, 1, 1],
      );
      assert.equal(dashboard.summary.accuracyPercent, null); // one missing final result
      assert.equal(dashboard.summary.scoredCompletedSessions, 1);
      assert.equal(
        dashboard.recentSessions.find((s) => s.id === completed.id)!
          .accuracyPercent,
        96,
      );
      assert.equal(
        dashboard.recentSessions.find((s) => s.id === active.id)!.totalScore,
        null,
      );
      const page1 = await learner.sessions(owner, { page: 1, limit: 2 });
      const page2 = await learner.sessions(owner, { page: 2, limit: 2 });
      const ids = [...page1.data, ...page2.data].map((s) => s.id);
      assert.deepEqual(
        ids,
        [completed.id, active.id, abandoned.id, missing.id].sort().reverse(),
      );
      assert.deepEqual(page1.meta, {
        page: 1,
        limit: 2,
        total: 4,
        totalPages: 2,
      });
      assert.equal(
        (await learner.sessions(owner, { page: 999, limit: 2 })).data.length,
        0,
      );
      const progress = await learner.progress(owner, { page: 1, limit: 20 });
      assert.deepEqual(
        progress.data.levels.map((l) => l.level.code),
        ['PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'],
      );
      assert.deepEqual(
        progress.data.topics.map((t) => t.topic.level.code),
        ['PRE_A1', 'A1'],
      );
      const a1 = await learner.progress(owner, {
        page: 1,
        limit: 1,
        level: 'A1',
      });
      assert.equal(a1.data.levels.length, 1);
      assert.equal(a1.data.levels[0].totalScore, 24);
      assert.equal(a1.data.levels[0].maxScore, 25);
      assert.equal(a1.data.levels[0].accuracyPercent, 96);
      assert.equal(a1.data.topics[0].topicCompletionPercent, 100);
      const words = await learner.reviewWords(owner, { page: 1, limit: 20 });
      assert.equal(words.meta.total, 2);
      const reviewed = words.data.find((word) => word.senseId === sense.id)!;
      assert.equal(reviewed.incorrectFirstAnswers, 3); // excludes response2, retries, unsubmitted, foreign, hidden
      assert.equal(reviewed.topics.length, 1);
      assert.equal(reviewed.topics[0].id, topic.id);
      const reviewPage1 = await learner.reviewWords(owner, {
        page: 1,
        limit: 1,
      });
      const reviewPage2 = await learner.reviewWords(owner, {
        page: 2,
        limit: 1,
      });
      assert.deepEqual(
        [reviewPage1.data[0].senseId, reviewPage2.data[0].senseId],
        [sense.id, secondSense.id].sort(),
      );
      assert.equal(
        (await learner.reviewWords(owner, { page: 3, limit: 1 })).data.length,
        0,
      );
      const all = JSON.stringify([dashboard, progress, words]);
      for (const secret of [
        'privateSnapshot',
        'privatePrompt',
        'privateKey',
        'rawResponse',
        'normalizedResponse',
        'storageKey',
        'publicUrl',
        hidden.id,
        future.id,
        foreign.id,
        hiddenSense.id,
      ])
        assert.equal(all.includes(secret), false);
      assert.deepEqual(
        await db.learningSession.findMany({
          where: { userId: owner },
          orderBy: { id: 'asc' },
        }),
        before,
      );

      await db.vocabularyEntry.update({
        where: { id: entry.id },
        data: { status: 'DRAFT' },
      });
      assert.equal(
        (await learner.reviewWords(owner, { page: 1, limit: 20 })).meta.total,
        1,
      );
      await db.topic.update({
        where: { id: topic.id },
        data: { status: 'ARCHIVED' },
      });
      assert.equal((await learner.dashboard(owner)).summary.startedSessions, 1);
      assert.equal(
        (await learner.reviewWords(owner, { page: 1, limit: 20 })).meta.total,
        0,
      );
      const response = await f.call(
        'get',
        'learner/dashboard',
        undefined,
        'STUDENT',
      );
      assert.equal(response.status, 200);
      assert.equal(response.headers['cache-control'], 'no-store');
    });
  });
});

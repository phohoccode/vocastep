import { expect, test } from '@playwright/test';
import { api, ApiClientError } from '../src/lib/api-client';
import {
  isLearningAttempt,
  isLearningSession,
  isLearningReceipt,
} from '../src/lib/learning-contracts';
import {
  pendingAnswers,
  savedDraft,
  safeLearningMedia,
} from '../src/lib/learning';
import { LEARNING_ACTIVITY_ORDER } from '../src/lib/types';
import { attemptFixture, sessionFixture } from './learning-fixtures';

test('all seven Learning calls use the exact authenticated API contract', async () => {
  const previous = globalThis.fetch;
  const calls: { path: string; options: RequestInit }[] = [];
  const attempt = attemptFixture(),
    session = sessionFixture();
  globalThis.fetch = async (input, options = {}) => {
    const path = new URL(String(input)).pathname.replace(
      '/api/v1/learning',
      '',
    );
    calls.push({ path, options });
    const data = path.endsWith('/answers')
      ? {
          attemptId: attempt.id,
          accepted: [{ questionId: 'question-0', responseNumber: 1 }],
        }
      : path.includes('/attempts')
        ? attempt
        : session;
    return Response.json({ success: true, message: 'Test response', data });
  };
  try {
    const token = 'memory-only-test-marker';
    await api.createLearningSession(token, {
      topicSlug: 'sample-topic',
      targetLevel: 'A1',
    });
    await api.learningSession(token, session.id);
    await api.startLearningAttempt(token, session.id, 'AUDIO_TO_WORD');
    await api.learningAttempt(token, attempt.id);
    await api.saveLearningAnswers(token, attempt.id, [
      { questionId: 'question-0', response: 'option-0', responseNumber: 1 },
    ]);
    await api.submitLearningAttempt(token, attempt.id);
    await api.abandonLearningSession(token, session.id);
    expect(calls.map((c) => [c.path, c.options.method ?? 'GET'])).toEqual([
      ['/sessions', 'POST'],
      ['/sessions/learning-session', 'GET'],
      ['/sessions/learning-session/activities/AUDIO_TO_WORD/attempts', 'POST'],
      ['/attempts/learning-attempt', 'GET'],
      ['/attempts/learning-attempt/answers', 'POST'],
      ['/attempts/learning-attempt/submit', 'POST'],
      ['/sessions/learning-session/abandon', 'POST'],
    ]);
    for (const call of calls) {
      expect(call.options.credentials).toBe('include');
      expect(call.options.cache).toBe('no-store');
      expect(
        new Headers(call.options.headers).get('Authorization') ===
          'Bearer ' + token,
      ).toBe(true);
    }
    expect(JSON.parse(String(calls[0].options.body))).toEqual({
      topicSlug: 'sample-topic',
      targetLevel: 'A1',
    });
    expect(JSON.parse(String(calls[4].options.body))).toEqual({
      answers: [
        { questionId: 'question-0', response: 'option-0', responseNumber: 1 },
      ],
    });
    for (const i of [2, 5, 6]) expect(calls[i].options.body).toBe('{}');
  } finally {
    globalThis.fetch = previous;
  }
});

for (const type of LEARNING_ACTIVITY_ORDER)
  test(`validates safe ${type} prompt without hidden fields`, () => {
    const attempt = attemptFixture(type);
    expect(isLearningAttempt(attempt)).toBe(true);
    const hidden = structuredClone(attempt);
    Object.assign(hidden.questions[0].prompt, {
      answerKey: { expected: 'private-marker' },
    });
    expect(isLearningAttempt(hidden)).toBe(false);
    if (
      type === 'AUDIO_TO_IMAGE' ||
      type === 'DICTATION' ||
      type === 'FILL_IN'
    ) {
      const lexical = structuredClone(attempt);
      Object.assign(lexical.questions[0].prompt, { word: 'private-marker' });
      expect(isLearningAttempt(lexical)).toBe(false);
    }
  });

test('pre-submit correctness/review and malformed activity state are rejected without projecting them', () => {
  const attempt = attemptFixture();
  for (const input of [
    { ...attempt, score: 5 },
    { ...attempt, sequenceOrder: 5 },
    { ...attempt, review: [{ headword: 'private-marker' }] },
    {
      ...attempt,
      questions: [
        {
          ...attempt.questions[0],
          responses: [
            {
              responseNumber: 1,
              response: 'option-0',
              submittedAt: attempt.startedAt,
              isCorrect: true,
            },
          ],
        },
      ],
    },
    { ...attempt, questions: [attempt.questions[0], attempt.questions[0]] },
  ])
    expect(isLearningAttempt(input)).toBe(false);
  expect(
    isLearningReceipt({
      attemptId: attempt.id,
      accepted: [{ questionId: 'question-0', responseNumber: 1 }],
    }),
  ).toBe(true);
  expect(
    isLearningReceipt({
      attemptId: attempt.id,
      accepted: [
        { questionId: 'question-0', responseNumber: 1, isCorrect: true },
      ],
    }),
  ).toBe(false);
});

test('session guard requires server order/availability shape and rejects stale local metrics', () => {
  const session = sessionFixture();
  expect(isLearningSession(session)).toBe(true);
  expect(
    isLearningSession({
      ...session,
      activities: session.activities.toReversed(),
    }),
  ).toBe(false);
  expect(isLearningSession({ ...session, completedActivities: 6 })).toBe(false);
  expect(isLearningSession({ ...session, contentSnapshot: {} })).toBe(false);
});

test('resume drafts use persisted question IDs and never resend a saved first response', () => {
  const attempt = attemptFixture('DICTATION');
  attempt.questions[0].responses = [
    {
      responseNumber: 1,
      response: 'Saved response',
      submittedAt: attempt.startedAt,
    },
  ];
  const draft = savedDraft(attempt);
  expect(draft['question-0']).toBe('Saved response');
  const pending = pendingAnswers(attempt, {
    ...draft,
    'question-1': '  Learner text  ',
  });
  expect(pending).toHaveLength(4);
  expect(pending[0]).toEqual({
    questionId: 'question-1',
    response: '  Learner text  ',
    responseNumber: 1,
  });
  expect(pending.some((a) => a.questionId === 'question-0')).toBe(false);
});

test('Learning media rejects unsafe URLs and never adds transcript data', () => {
  for (const value of [
    'javascript:alert(1)',
    'http://media.example.test/a.png',
    'https://user:pass@media.example.test/a.png',
    'https://media.example.test/a.png?q=1',
    'https://media.example.test/a.png#word',
  ])
    expect(safeLearningMedia(value)).toBeNull();
  expect(
    safeLearningMedia('https://media.example.test/0123456789abcdef.png'),
  ).toBe('https://media.example.test/0123456789abcdef.png');
});

test('malformed Learning responses fail closed and transport errors stay typed', async () => {
  const previous = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      Response.json({
        success: true,
        message: 'Test',
        data: { ...attemptFixture('DICTATION'), score: 5 },
      });
    await expect(
      api.learningAttempt('memory-marker', 'attempt'),
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
    for (const status of [401, 403, 404, 409, 422, 503]) {
      globalThis.fetch = async () =>
        Response.json(
          {
            success: false,
            message: 'Safe test error',
            error: { code: 'TEST_ERROR', details: [] },
          },
          { status },
        );
      await expect(
        api.learningSession('memory-marker', 'session'),
      ).rejects.toMatchObject({ status });
    }
    globalThis.fetch = async () => {
      throw new TypeError('Offline');
    };
    await expect(
      api.learningSession('memory-marker', 'session'),
    ).rejects.toBeInstanceOf(ApiClientError);
  } finally {
    globalThis.fetch = previous;
  }
});

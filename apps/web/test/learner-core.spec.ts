import { expect, test } from '@playwright/test';
import { api } from '../src/lib/api-client';
import {
  isLearnerDashboardData,
  isLearnerProgressData,
  isLearnerReviewWord,
  isLearnerSessionItem,
} from '../src/lib/learner-progress-contracts';
import type {
  LearnerDashboardData,
  LearnerProgressData,
  LearnerReviewWord,
  LearnerSessionItem,
} from '../src/lib/types';

const sampleSession: LearnerSessionItem = {
  id: 'session-1',
  status: 'COMPLETED',
  topic: {
    id: 'topic-1',
    slug: 'everyday-food',
    title: 'Everyday Food',
    level: {
      code: 'A1',
      label: 'A1',
      sortOrder: 1,
      description: 'Build vocabulary for simple everyday needs.',
    },
  },
  startedAt: '2026-10-19T10:00:00.000Z',
  completedAt: '2026-10-19T10:15:00.000Z',
  lastActivityAt: '2026-10-19T10:15:00.000Z',
  completedActivities: 5,
  totalScore: 24,
  maxScore: 25,
  accuracyPercent: 96,
};

const sampleDashboard: LearnerDashboardData = {
  summary: {
    hasActivity: true,
    startedSessions: 3,
    activeSessions: 1,
    completedSessions: 1,
    abandonedSessions: 1,
    completedActivities: 8,
    startedTopics: 2,
    completedTopics: 1,
    scoredCompletedSessions: 1,
    topicCompletionPercent: 50,
    totalScore: 24,
    maxScore: 25,
    accuracyPercent: 96,
    lastActivityAt: '2026-10-19T10:15:00.000Z',
  },
  recentSessions: [sampleSession],
};

const sampleProgress: LearnerProgressData = {
  levels: [
    {
      level: {
        code: 'A1',
        label: 'A1',
        sortOrder: 1,
        description: 'Build vocabulary for simple everyday needs.',
      },
      hasActivity: true,
      startedSessions: 2,
      activeSessions: 0,
      completedSessions: 1,
      abandonedSessions: 1,
      completedActivities: 6,
      startedTopics: 1,
      completedTopics: 1,
      scoredCompletedSessions: 1,
      topicCompletionPercent: 100,
      totalScore: 24,
      maxScore: 25,
      accuracyPercent: 96,
      lastActivityAt: '2026-10-19T10:15:00.000Z',
    },
  ],
  topics: [
    {
      topic: {
        id: 'topic-1',
        slug: 'everyday-food',
        title: 'Everyday Food',
        level: {
          code: 'A1',
          label: 'A1',
          sortOrder: 1,
          description: 'Build vocabulary for simple everyday needs.',
        },
      },
      hasActivity: true,
      startedSessions: 2,
      activeSessions: 0,
      completedSessions: 1,
      abandonedSessions: 1,
      completedActivities: 6,
      startedTopics: 1,
      completedTopics: 1,
      scoredCompletedSessions: 1,
      topicCompletionPercent: 100,
      totalScore: 24,
      maxScore: 25,
      accuracyPercent: 96,
      lastActivityAt: '2026-10-19T10:15:00.000Z',
    },
  ],
};

const sampleReviewWord: LearnerReviewWord = {
  senseId: 'sense-apple',
  entryId: 'entry-apple',
  headword: 'apple',
  meaningVi: 'quả táo',
  level: {
    code: 'A1',
    label: 'A1',
    sortOrder: 1,
    description: 'Build vocabulary for simple everyday needs.',
  },
  incorrectFirstAnswers: 2,
  lastIncorrectAt: '2026-10-19T10:02:00.000Z',
  topics: [
    {
      id: 'topic-1',
      slug: 'everyday-food',
      title: 'Everyday Food',
      level: {
        code: 'A1',
        label: 'A1',
        sortOrder: 1,
        description: 'Build vocabulary for simple everyday needs.',
      },
    },
  ],
};

test('all four learner progress API calls use exact endpoints and bearer auth', async () => {
  const previous = globalThis.fetch;
  const calls: { path: string; headers: Record<string, string> }[] = [];

  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(String(input));
    const path = `${url.pathname}${url.search}`.replace('/api/v1/learner', '');
    calls.push({
      path,
      headers: (options.headers as Record<string, string>) ?? {},
    });

    let data: unknown = sampleDashboard;
    if (path.startsWith('/sessions')) data = [sampleSession];
    else if (path.startsWith('/progress')) data = sampleProgress;
    else if (path.startsWith('/review-words')) data = [sampleReviewWord];

    return Response.json({
      success: true,
      message: 'OK',
      data,
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
  };

  try {
    const token = 'test-token-marker';
    await api.learnerDashboard(token);
    await api.learnerSessions(token, 1, 20);
    await api.learnerProgress(token, 'A1', 1, 20);
    await api.learnerReviewWords(token, 1, 20);

    expect(calls).toHaveLength(4);
    expect(calls[0].path).toBe('/dashboard');
    expect(calls[0].headers.Authorization).toBe('Bearer test-token-marker');

    expect(calls[1].path).toBe('/sessions?page=1&limit=20');
    expect(calls[1].headers.Authorization).toBe('Bearer test-token-marker');

    expect(calls[2].path).toBe('/progress?page=1&limit=20&level=A1');
    expect(calls[2].headers.Authorization).toBe('Bearer test-token-marker');

    expect(calls[3].path).toBe('/review-words?page=1&limit=20');
    expect(calls[3].headers.Authorization).toBe('Bearer test-token-marker');
  } finally {
    globalThis.fetch = previous;
  }
});

test('learner contracts validate accurate data and reject malformed/tampered shapes', () => {
  expect(isLearnerDashboardData(sampleDashboard)).toBe(true);
  expect(isLearnerSessionItem(sampleSession)).toBe(true);
  expect(isLearnerProgressData(sampleProgress)).toBe(true);
  expect(isLearnerReviewWord(sampleReviewWord)).toBe(true);

  // Rejects invalid types
  expect(isLearnerDashboardData(null)).toBe(false);
  expect(isLearnerDashboardData({})).toBe(false);
  expect(isLearnerDashboardData({ ...sampleDashboard, summary: null })).toBe(
    false,
  );
  expect(
    isLearnerDashboardData({ ...sampleDashboard, recentSessions: null }),
  ).toBe(false);

  // Negative counts or string numbers fail
  expect(
    isLearnerDashboardData({
      ...sampleDashboard,
      summary: { ...sampleDashboard.summary, startedSessions: -1 },
    }),
  ).toBe(false);

  expect(
    isLearnerDashboardData({
      ...sampleDashboard,
      summary: {
        ...sampleDashboard.summary,
        hasActivity: 'true' as unknown as boolean,
      },
    }),
  ).toBe(false);

  // Session item invalid status
  expect(
    isLearnerSessionItem({
      ...sampleSession,
      status: 'INVALID' as unknown as 'COMPLETED',
    }),
  ).toBe(false);

  // Review word invalid CEFR level
  expect(
    isLearnerReviewWord({
      ...sampleReviewWord,
      level: { ...sampleReviewWord.level, code: 'Z9' as unknown as 'A1' },
    }),
  ).toBe(false);
});

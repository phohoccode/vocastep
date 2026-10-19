import { LearnerService } from './learner.service';
import {
  LearnerRepository,
  type MetricsRow,
  type RecentRow,
} from './learner.repository';
import { CEFR_LEVELS } from '../content/cefr.catalog';

const metrics = (overrides: Partial<MetricsRow> = {}): MetricsRow => ({
  startedSessions: 0n,
  activeSessions: 0n,
  completedSessions: 0n,
  abandonedSessions: 0n,
  completedActivities: 0n,
  startedTopics: 0n,
  completedTopics: 0n,
  scoredCompletedSessions: 0n,
  totalScore: null,
  maxScore: null,
  lastActivityAt: null,
  ...overrides,
});
const recent = (overrides: Partial<RecentRow> = {}): RecentRow => ({
  id: 'run',
  status: 'COMPLETED',
  topicId: 'topic',
  slug: 'topic',
  title: 'Public topic',
  level: 'A1',
  startedAt: new Date('2026-01-01Z'),
  completedAt: new Date('2026-01-02Z'),
  lastActivityAt: new Date('2026-01-02Z'),
  completedActivities: 5,
  totalScore: 0,
  maxScore: 25n,
  ...overrides,
});
describe('Learner projections and metrics (unit)', () => {
  let repository: LearnerRepository;
  let service: LearnerService;
  beforeEach(() => {
    repository = new LearnerRepository({} as never);
    service = new LearnerService(repository);
  });
  it('distinguishes no activity from zero accuracy and exposes only allowlisted fields', async () => {
    const dashboard = jest.spyOn(repository, 'dashboard');
    dashboard.mockResolvedValue({ summary: metrics(), recent: [] });
    const value = await service.dashboard('owner');
    expect(value.summary).toMatchObject({
      hasActivity: false,
      accuracyPercent: null,
      topicCompletionPercent: null,
      totalScore: null,
      maxScore: null,
      lastActivityAt: null,
    });
    expect(value.recentSessions).toEqual([]);
    expect(dashboard).toHaveBeenCalledWith('owner', expect.any(Date));
  });
  it('keeps genuine zero results while counting statuses separately', async () => {
    const dashboard = jest.spyOn(repository, 'dashboard');
    dashboard.mockResolvedValue({
      summary: metrics({
        startedSessions: 3,
        activeSessions: 1,
        completedSessions: 1,
        abandonedSessions: 1,
        scoredCompletedSessions: 1,
        totalScore: 0,
        maxScore: 25,
        startedTopics: 2,
        completedTopics: 1,
        completedActivities: 7,
      }),
      recent: [recent()],
    });
    const result = await service.dashboard('owner');
    expect(result.summary).toMatchObject({
      hasActivity: true,
      accuracyPercent: 0,
      totalScore: 0,
      maxScore: 25,
      completedSessions: 1,
      activeSessions: 1,
      abandonedSessions: 1,
      topicCompletionPercent: 50,
      completedActivities: 7,
    });
    expect(result.recentSessions[0].accuracyPercent).toBe(0);
  });
  it('uses weighted accuracy, not an average of percentages', async () => {
    const dashboard = jest.spyOn(repository, 'dashboard');
    dashboard.mockResolvedValue({
      summary: metrics({
        startedSessions: 2,
        completedSessions: 2,
        scoredCompletedSessions: 2,
        totalScore: 26,
        maxScore: 75,
      }),
      recent: [],
    });
    expect((await service.dashboard('owner')).summary.accuracyPercent).toBe(
      34.67,
    );
  });
  it('does not turn missing/inconsistent completed scores into success', async () => {
    const dashboard = jest.spyOn(repository, 'dashboard');
    dashboard.mockResolvedValue({
      summary: metrics({
        startedSessions: 2,
        completedSessions: 2,
        scoredCompletedSessions: 1,
        totalScore: 25,
        maxScore: 25,
      }),
      recent: [
        recent({ maxScore: null }),
        recent({ status: 'ABANDONED', totalScore: 25 }),
      ],
    });
    const result = await service.dashboard('owner');
    expect(result.summary.accuracyPercent).toBeNull();
    expect(result.summary.totalScore).toBeNull();
    expect(
      result.recentSessions.every(
        (r) => r.totalScore === null && r.accuracyPercent === null,
      ),
    ).toBe(true);
  });
  it('fills canonical empty levels and paginates topic groups independently', async () => {
    jest
      .spyOn(repository, 'progress')
      .mockResolvedValue({ levels: [], topics: [], total: 0 });
    const result = await service.progress('owner', { page: 1, limit: 20 });
    expect(result.data.levels.map((r) => r.level.code)).toEqual(
      CEFR_LEVELS.map((r) => r.code),
    );
    expect(
      result.data.levels.every(
        (r) => !r.hasActivity && r.topicCompletionPercent === null,
      ),
    ).toBe(true);
    expect(result.meta).toEqual({
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
    });
    expect(
      (await service.progress('owner', { page: 1, limit: 1, level: 'PRE_A1' }))
        .data.levels,
    ).toHaveLength(1);
  });
  it('serializes sense-level review with safe topics and no source objects', async () => {
    const review = jest.spyOn(repository, 'reviewWords');
    review.mockResolvedValue({
      total: 1,
      rows: [
        {
          senseId: 'sense',
          entryId: 'entry',
          headword: 'apple',
          meaningVi: 'quả táo',
          level: 'A1',
          incorrectFirstAnswers: 2n,
          lastIncorrectAt: new Date('2026-01-02Z'),
        },
      ],
      topics: [
        {
          senseId: 'sense',
          topicId: 'topic',
          slug: 'public-topic',
          title: 'Public',
          level: 'A1',
        },
      ],
    });
    const result = await service.reviewWords('owner', { page: 2, limit: 1 });
    expect(result.data[0]).toMatchObject({
      senseId: 'sense',
      incorrectFirstAnswers: 2,
      topics: [{ slug: 'public-topic' }],
    });
    expect(Object.keys(result.data[0]).sort()).toEqual([
      'entryId',
      'headword',
      'incorrectFirstAnswers',
      'lastIncorrectAt',
      'level',
      'meaningVi',
      'senseId',
      'topics',
    ]);
    expect(result.meta).toEqual({ page: 2, limit: 1, total: 1, totalPages: 1 });
  });
});

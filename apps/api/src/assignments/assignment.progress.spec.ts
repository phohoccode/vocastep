import { assignmentProgress } from './assignment.progress';
import type { AssignmentRun } from './assignment.repository';
import { ACTIVITY_ORDER } from '../learning/learning.engine';

const settings = { dueAt: null, maxRuns: 2, passPercent: 75 };
const run = (id = 'run1', totalScore = 20): AssignmentRun => ({
  id,
  status: 'COMPLETED',
  completedActivities: 5,
  totalScore,
  startedAt: new Date('2026-01-01Z'),
  completedAt: new Date('2026-01-02Z'),
  attempts: ACTIVITY_ORDER.map((activityType) => ({
    activityType,
    status: 'COMPLETED',
    attemptNumber: 1,
    score: totalScore / 5,
    maxScore: 5,
  })),
});
describe('Assignment progress derived only from existing persisted run/attempt metrics', () => {
  it('distinguishes available, active and completed with independent overdue flag', () => {
    expect(assignmentProgress(settings, [])).toMatchObject({
      state: 'AVAILABLE',
      bestScore: null,
      passed: null,
      mayStart: true,
    });
    const active = {
      ...run(),
      status: 'ACTIVE' as const,
      completedActivities: 2,
      totalScore: null,
      completedAt: null,
    };
    expect(assignmentProgress(settings, [active])).toMatchObject({
      state: 'IN_PROGRESS',
      mayStart: true,
    });
    const expired = { ...settings, dueAt: new Date('2000-01-01Z') };
    expect(assignmentProgress(expired, [active])).toMatchObject({
      isOverdue: true,
      mayStart: false,
      mayRetry: false,
    });
    expect(assignmentProgress(expired, [run()])).toMatchObject({
      state: 'COMPLETED',
      isOverdue: false,
      bestScore: 20,
      maxScore: 25,
      percent: 80,
      passed: true,
    });
  });
  it('best completed run wins, never overwriting first-completed-activity scores with retries', () => {
    const first = run('first', 10);
    first.attempts.push({ ...first.attempts[0], attemptNumber: 2, score: 5 });
    expect(
      assignmentProgress(settings, [first, run('best', 20)]),
    ).toMatchObject({
      bestScore: 20,
      percent: 80,
      completedRuns: 2,
      mayRetry: false,
    });
  });
  it('missing/inconsistent scores remain null and incomplete activity sets do not count complete', () => {
    const corrupt = run();
    corrupt.totalScore = 999;
    expect(assignmentProgress(settings, [corrupt])).toMatchObject({
      bestScore: null,
      percent: null,
      passed: null,
    });
    corrupt.attempts.pop();
    expect(assignmentProgress(settings, [corrupt]).completedRuns).toBe(0);
  });
  it('abandoned runs consume retry budget, and active runs suppress full-run retry', () => {
    const abandoned = {
      ...run(),
      status: 'ABANDONED' as const,
      totalScore: null,
    };
    expect(assignmentProgress(settings, [abandoned])).toMatchObject({
      state: 'AVAILABLE',
      mayStart: false,
      mayRetry: true,
    });
    expect(
      assignmentProgress({ ...settings, maxRuns: 1 }, [abandoned]).mayRetry,
    ).toBe(false);
  });
});

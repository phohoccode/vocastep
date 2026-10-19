import { ACTIVITY_ORDER } from '../learning/learning.engine';
import type {
  AssignmentRecord,
  AssignmentRun,
  LearnerAssignmentRecord,
} from './assignment.repository';

export function assignmentProgress(
  assignment: Pick<AssignmentRecord, 'dueAt' | 'maxRuns' | 'passPercent'> & {
    status?: AssignmentRecord['status'];
  },
  runs: AssignmentRun[],
  now = new Date(),
) {
  const completed = runs.filter(
    (r) =>
      r.status === 'COMPLETED' &&
      r.completedAt &&
      r.completedActivities === 5 &&
      ACTIVITY_ORDER.every((type) =>
        r.attempts.some(
          (a) => a.activityType === type && a.status === 'COMPLETED',
        ),
      ),
  );
  const scores = completed
    .map((run) => {
      const firsts = ACTIVITY_ORDER.map((type) =>
        run.attempts.find(
          (a) => a.activityType === type && a.status === 'COMPLETED',
        ),
      );
      if (
        firsts.some(
          (a) =>
            !a ||
            a.score === null ||
            a.maxScore === null ||
            a.maxScore < 5 ||
            a.maxScore > 20 ||
            a.score < 0 ||
            a.score > a.maxScore,
        )
      )
        return null;
      const total = firsts.reduce((sum, a) => sum + a!.score!, 0);
      const maxScore = firsts.reduce((sum, a) => sum + a!.maxScore!, 0);
      if (total !== run.totalScore) return null;
      return {
        id: run.id,
        score: total,
        maxScore,
        percent: (100 * total) / maxScore,
        completedAt: run.completedAt!,
      };
    })
    .filter((s) => s !== null)
    .sort(
      (a, b) =>
        b.percent - a.percent ||
        a.completedAt.getTime() - b.completedAt.getTime() ||
        a.id.localeCompare(b.id),
    );
  const best = scores[0];
  const active = runs.find((r) => r.status === 'ACTIVE');
  const expired = !!assignment.dueAt && assignment.dueAt <= now;
  const closed =
    expired ||
    (assignment.status !== undefined && assignment.status !== 'PUBLISHED');
  return {
    state: completed.length
      ? ('COMPLETED' as const)
      : active
        ? ('IN_PROGRESS' as const)
        : ('AVAILABLE' as const),
    isOverdue: expired && !completed.length,
    runsStarted: runs.length,
    completedRuns: completed.length,
    mayStart: !closed && (!!active || !runs.length),
    mayRetry:
      !closed && !active && !!runs.length && runs.length < assignment.maxRuns,
    bestScore: best?.score ?? null,
    maxScore: best?.maxScore ?? null,
    percent: best ? Math.round(best.percent * 100) / 100 : null,
    passed:
      best && assignment.passPercent !== null
        ? best.percent >= assignment.passPercent
        : null,
    completedAt: completed.length
      ? completed
          .map((r) => r.completedAt!)
          .sort((a, b) => a.getTime() - b.getTime())[0]
      : null,
  };
}

/** No targets, roster, private answers, keys or another learner's identifiers. */
export function learnerAssignmentView(assignment: LearnerAssignmentRecord) {
  return {
    id: assignment.id,
    title: assignment.title,
    instructions: assignment.instructions,
    topic: assignment.topic,
    targetCefrLevel: assignment.targetCefrLevel,
    dueAt: assignment.dueAt,
    maxRuns: assignment.maxRuns,
    passPercent: assignment.passPercent,
    publishedAt: assignment.publishedAt,
  };
}

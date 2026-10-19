import { Injectable } from '@nestjs/common';
import { ResponsePayload } from '../common/http/api-response';
import { reportWindow } from './report.dto';
import type {
  ReportPeriodDto,
  ReportOverviewQueryDto,
  ReportPageDto,
  ReportLearningQueryDto,
  ReportWindow,
} from './report.dto';
import { ReportRepository } from './report.repository';
import type { MetricNumber, MetricRow, ReportScope } from './report.repository';

const count = (v: MetricNumber | undefined) =>
  v === null || v === undefined ? 0 : Number(v);
const decimal = (v: MetricNumber | undefined) =>
  v === null || v === undefined ? null : Math.round(Number(v) * 100) / 100;
const percentage = (v: number, denominator: number) =>
  denominator ? Math.round((v * 10000) / denominator) / 100 : null;
export function assignmentMetrics(
  r: Pick<
    MetricRow,
    | 'recipients'
    | 'completed'
    | 'overdue'
    | 'scoredRecipients'
    | 'averageBestPercent'
  >,
) {
  return {
    availability: 'AVAILABLE' as const,
    recipients: count(r.recipients),
    completed: count(r.completed),
    overdue: count(r.overdue),
    scoredRecipients: count(r.scoredRecipients),
    completionPercent: percentage(count(r.completed), count(r.recipients)),
    averageBestPercent: decimal(r.averageBestPercent),
  };
}
export function attendanceMetrics(
  r: Pick<
    MetricRow,
    'opportunities' | 'present' | 'late' | 'absent' | 'excused' | 'unmarked'
  >,
) {
  const present = count(r.present),
    late = count(r.late),
    absent = count(r.absent);
  return {
    availability: 'AVAILABLE' as const,
    opportunities: count(r.opportunities),
    present,
    late,
    absent,
    excused: count(r.excused),
    unmarked: count(r.unmarked),
    attendancePercent: percentage(present + late, present + late + absent),
  };
}
export function learningMetrics(
  r: Pick<
    MetricRow,
    'startedRuns' | 'completedRuns' | 'scoredRuns' | 'totalScore' | 'maxScore'
  >,
) {
  const max = r.maxScore == null ? null : Number(r.maxScore);
  const score = r.totalScore == null ? null : Number(r.totalScore);
  return {
    availability: 'AVAILABLE' as const,
    startedRuns: count(r.startedRuns),
    completedRuns: count(r.completedRuns),
    scoredRuns: count(r.scoredRuns),
    totalScore: score,
    maxScore: max,
    accuracyPercent:
      score !== null && max !== null ? percentage(score, max) : null,
  };
}
const period = (w: ReportWindow) => ({
  from: w.from.toISOString(),
  toExclusive: w.to.toISOString(),
  asOf: w.asOf.toISOString(),
  timezone: 'UTC' as const,
});
function paginated<T>(rows: T[], total: number, q: ReportPageDto) {
  return new ResponsePayload(rows, {
    page: q.page,
    limit: q.limit,
    total,
    totalPages: Math.ceil(total / q.limit),
  });
}
@Injectable()
export class ReportService {
  constructor(private readonly repository: ReportRepository) {}
  overview(teacherId: string, q: ReportOverviewQueryDto) {
    return this.summary({ teacherId, classroomId: q.classroomId }, q);
  }
  summary(scope: ReportScope, q: ReportPeriodDto) {
    const w = reportWindow(q);
    return this.repository.read(scope, w, async (r) => {
      const row = await r.summary();
      return {
        period: period(w),
        classroomCount: count(row.classroomCount),
        learnerCount: count(row.learnerCount),
        assignments: assignmentMetrics(row),
        attendance: {
          ...attendanceMetrics(row),
          sessions: count(row.sessions),
        },
        learning: learningMetrics(row),
        selfStudy: {
          availability: 'UNAVAILABLE' as const,
          reason: 'SELF_STUDY_NOT_CLASS_ATTRIBUTABLE' as const,
        },
      };
    });
  }
  students(scope: ReportScope, q: ReportPageDto) {
    const w = reportWindow(q);
    return this.repository.read(scope, w, async (r) => {
      const result = await r.students(q.page, q.limit);
      return paginated(
        result.rows.map((row) => ({
          student: { id: row.id, displayName: row.displayName },
          period: period(w),
          assignments: assignmentMetrics(row),
          attendance: attendanceMetrics(row),
          learning: learningMetrics(row),
        })),
        result.total,
        q,
      );
    });
  }
  student(scope: ReportScope, q: ReportPeriodDto) {
    const w = reportWindow(q);
    return this.repository.read(scope, w, async (r) => {
      const { rows } = await r.students(1, 1);
      const row = rows[0];
      return {
        student: { id: row.id, displayName: row.displayName },
        period: period(w),
        assignments: assignmentMetrics(row),
        attendance: attendanceMetrics(row),
        learning: learningMetrics(row),
      };
    });
  }
  assignments(scope: ReportScope, q: ReportPageDto) {
    const w = reportWindow(q);
    return this.repository.read(scope, w, async (r) => {
      const result = await r.assignments(q.page, q.limit);
      return paginated(
        result.rows.map((row) => ({
          assignment: {
            id: row.id,
            title: row.title,
            status: row.status,
            dueAt: row.dueAt?.toISOString() ?? null,
            publishedAt: row.publishedAt.toISOString(),
          },
          period: period(w),
          ...assignmentMetrics(row),
        })),
        result.total,
        q,
      );
    });
  }
  attendance(scope: ReportScope, q: ReportPageDto) {
    const w = reportWindow(q);
    return this.repository.read(scope, w, async (r) => {
      const result = await r.attendance(q.page, q.limit);
      return paginated(
        result.rows.map((row) => ({
          session: {
            id: row.id,
            title: row.title,
            startsAt: row.startsAt.toISOString(),
            status: row.status,
          },
          period: period(w),
          ...attendanceMetrics(row),
        })),
        result.total,
        q,
      );
    });
  }
  learning(scope: ReportScope, q: ReportLearningQueryDto) {
    const w = reportWindow(q);
    return this.repository.read(scope, w, async (r) => {
      const result = await r.learning(q);
      return paginated(
        result.rows.map((row) => ({
          topic: { id: row.topicId, title: row.title },
          level: row.level,
          activityType: row.activityType,
          period: period(w),
          completedAttempts: count(row.completedAttempts),
          scoredAttempts: count(row.scoredAttempts),
          totalScore: row.totalScore == null ? null : Number(row.totalScore),
          maxScore: row.maxScore == null ? null : Number(row.maxScore),
          accuracyPercent:
            row.totalScore != null && row.maxScore != null
              ? percentage(Number(row.totalScore), Number(row.maxScore))
              : null,
        })),
        result.total,
        q,
      );
    });
  }
}

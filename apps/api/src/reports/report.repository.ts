import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { ReportWindow, ReportLearningQueryDto } from './report.dto';

export type MetricNumber = number | bigint | Prisma.Decimal | null;
export interface MetricRow {
  recipients: MetricNumber;
  completed: MetricNumber;
  overdue: MetricNumber;
  scoredRecipients: MetricNumber;
  averageBestPercent: MetricNumber;
  opportunities: MetricNumber;
  present: MetricNumber;
  late: MetricNumber;
  absent: MetricNumber;
  excused: MetricNumber;
  unmarked: MetricNumber;
  startedRuns: MetricNumber;
  completedRuns: MetricNumber;
  scoredRuns: MetricNumber;
  totalScore: MetricNumber;
  maxScore: MetricNumber;
}
export interface SummaryRow extends MetricRow {
  classroomCount: MetricNumber;
  learnerCount: MetricNumber;
  sessions: MetricNumber;
}
export interface StudentRow extends MetricRow {
  id: string;
  displayName: string;
}
export interface AssignmentRow {
  id: string;
  title: string;
  status: string;
  dueAt: Date | null;
  publishedAt: Date;
  recipients: MetricNumber;
  completed: MetricNumber;
  overdue: MetricNumber;
  scoredRecipients: MetricNumber;
  averageBestPercent: MetricNumber;
}
export interface AttendanceRow {
  id: string;
  title: string;
  startsAt: Date;
  status: string;
  opportunities: MetricNumber;
  present: MetricNumber;
  late: MetricNumber;
  absent: MetricNumber;
  excused: MetricNumber;
  unmarked: MetricNumber;
}
export interface LearningRow {
  topicId: string;
  title: string;
  level: string;
  activityType: string;
  completedAttempts: MetricNumber;
  scoredAttempts: MetricNumber;
  totalScore: MetricNumber;
  maxScore: MetricNumber;
}
export interface ReportScope {
  teacherId: string;
  classroomId?: string;
  studentId?: string;
}

/** All joins are constrained to current owned memberships and teacher-owned
 * assigned work. No snapshots, questions, answers or authentication fields are read.
 * CTEs aggregate before pagination, avoiding per-learner queries and retry fan-out.
 */
function ctes(scope: ReportScope, w: ReportWindow) {
  return Prisma.sql`WITH classes AS (
    SELECT c.id, c.status FROM Classroom c WHERE c.teacherId = ${scope.teacherId}
    ${scope.classroomId ? Prisma.sql`AND c.id = ${scope.classroomId}` : Prisma.sql`AND c.status = 'ACTIVE'`}
  ), members AS (
    SELECT m.classroomId, m.studentId, m.joinedAt FROM ClassroomMembership m
    JOIN classes c ON c.id = m.classroomId JOIN User u ON u.id = m.studentId
    WHERE m.status = 'ACTIVE' AND u.role = 'STUDENT' AND u.status = 'ACTIVE'
    ${scope.studentId ? Prisma.sql`AND m.studentId = ${scope.studentId}` : Prisma.empty}
  ), scoped_assignments AS (
    SELECT a.* FROM Assignment a
    WHERE a.teacherId = ${scope.teacherId} AND a.status IN ('PUBLISHED', 'ARCHIVED')
      AND a.publishedAt IS NOT NULL AND a.publishedAt <= ${w.asOf}
      AND (EXISTS (SELECT 1 FROM AssignmentClassroomTarget t JOIN classes c ON c.id=t.classroomId
        WHERE t.assignmentId=a.id AND c.status='ACTIVE')
        OR EXISTS (SELECT 1 FROM AssignmentStudentTarget d JOIN members m ON m.studentId=d.studentId
          WHERE d.assignmentId=a.id))
  ), recipients AS (
    SELECT DISTINCT a.id AS assignmentId, m.studentId FROM Assignment a
    JOIN members m ON 1=1 JOIN classes c ON c.id = m.classroomId
    WHERE a.teacherId = ${scope.teacherId} AND a.status IN ('PUBLISHED', 'ARCHIVED')
      AND a.publishedAt IS NOT NULL AND a.publishedAt <= ${w.asOf}
      AND ((c.status = 'ACTIVE' AND EXISTS (SELECT 1 FROM AssignmentClassroomTarget t
        WHERE t.assignmentId = a.id AND t.classroomId = m.classroomId))
        OR EXISTS (SELECT 1 FROM AssignmentStudentTarget d WHERE d.assignmentId = a.id AND d.studentId = m.studentId))
  ), runs AS (
    SELECT s.id, s.userId, s.assignmentId, s.topicId, s.targetCefrLevel, s.status,
      s.startedAt, s.completedAt, s.completedActivities, s.totalScore
    FROM LearningSession s JOIN recipients r ON r.assignmentId = s.assignmentId AND r.studentId = s.userId
    WHERE s.startedAt <= ${w.asOf}
  ), ranked_attempts AS (
    SELECT a.id, a.sessionId, a.activityType, a.score, a.maxScore,
      ROW_NUMBER() OVER (PARTITION BY a.sessionId, a.activityType ORDER BY a.attemptNumber) AS attemptRank
    FROM LearningActivityAttempt a JOIN runs s ON s.id = a.sessionId
    WHERE a.status = 'COMPLETED' AND a.completedAt IS NOT NULL AND a.completedAt <= ${w.asOf}
  ), initial_attempts AS (SELECT * FROM ranked_attempts WHERE attemptRank = 1),
  run_metrics AS (
    SELECT s.id, s.userId, s.assignmentId, s.topicId, s.targetCefrLevel, s.startedAt, s.completedAt,
      s.totalScore,
      CASE WHEN s.status = 'COMPLETED' AND s.completedAt IS NOT NULL AND s.completedAt <= ${w.asOf}
        AND s.completedActivities = 5 AND COUNT(DISTINCT a.activityType) = 5 THEN 1 ELSE 0 END AS complete,
      CASE WHEN s.status = 'COMPLETED' AND s.completedAt IS NOT NULL AND s.completedAt <= ${w.asOf}
        AND s.completedActivities = 5 AND COUNT(DISTINCT a.activityType) = 5
        AND COUNT(a.score) = 5 AND COUNT(a.maxScore) = 5
        AND MIN(a.maxScore) >= 5 AND MAX(a.maxScore) <= 20
        AND MIN(a.score) >= 0 AND MAX(a.score - a.maxScore) <= 0
        AND SUM(a.score) = s.totalScore THEN SUM(a.maxScore) ELSE NULL END AS maxScore
    FROM runs s LEFT JOIN initial_attempts a ON a.sessionId = s.id
    GROUP BY s.id, s.userId, s.assignmentId, s.topicId, s.targetCefrLevel, s.startedAt,
      s.completedAt, s.status, s.completedActivities, s.totalScore
  ), pair_metrics AS (
    SELECT r.assignmentId, r.studentId,
      MAX(COALESCE(s.complete,0)) AS completed,
      MAX(CASE WHEN s.maxScore IS NOT NULL THEN s.totalScore * 100.0 / s.maxScore END) AS bestPercent
    FROM recipients r LEFT JOIN run_metrics s ON s.assignmentId = r.assignmentId AND s.userId = r.studentId
    GROUP BY r.assignmentId, r.studentId
  ), assignment_cohort AS (
    SELECT p.*, a.dueAt FROM pair_metrics p JOIN Assignment a ON a.id = p.assignmentId
    WHERE a.publishedAt >= ${w.from} AND a.publishedAt < ${w.to}
  ), attendance_opportunities AS (
    SELECT s.id AS sessionId, m.studentId, r.status FROM AttendanceSession s
    JOIN members m ON m.classroomId = s.classroomId
    LEFT JOIN AttendanceRecord r ON r.sessionId = s.id AND r.studentId = m.studentId
    WHERE s.startsAt >= m.joinedAt AND s.startsAt >= ${w.from} AND s.startsAt < ${w.to} AND s.startsAt <= ${w.asOf}
  ), learning_cohort AS (
    SELECT * FROM run_metrics WHERE startedAt >= ${w.from} AND startedAt < ${w.to}
  )`;
}
function assignmentColumns(now: Date) {
  return Prisma.sql`COUNT(*) AS recipients, COALESCE(SUM(completed),0) AS completed,
    COALESCE(SUM(completed = 0 AND dueAt IS NOT NULL AND dueAt <= ${now}),0) AS overdue,
    COUNT(bestPercent) AS scoredRecipients, AVG(bestPercent) AS averageBestPercent`;
}
const attendanceColumns = Prisma.sql`COUNT(*) AS opportunities,
  COALESCE(SUM(status='PRESENT'),0) AS present, COALESCE(SUM(status='LATE'),0) AS late,
  COALESCE(SUM(status='ABSENT'),0) AS absent, COALESCE(SUM(status='EXCUSED'),0) AS excused,
  COALESCE(SUM(status IS NULL),0) AS unmarked`;
const learningColumns = Prisma.sql`COUNT(*) AS startedRuns, COALESCE(SUM(complete),0) AS completedRuns,
  COUNT(maxScore) AS scoredRuns, SUM(CASE WHEN maxScore IS NOT NULL THEN totalScore END) AS totalScore,
  SUM(maxScore) AS maxScore`;

export class ReportReader {
  constructor(
    private readonly tx: Prisma.TransactionClient,
    private readonly scope: ReportScope,
    private readonly window: ReportWindow,
  ) {}
  async authorize() {
    if (this.scope.classroomId) {
      const classroom = await this.tx.classroom.findFirst({
        where: { id: this.scope.classroomId, teacherId: this.scope.teacherId },
        select: { id: true },
      });
      if (!classroom) throw new NotFoundException();
    }
    if (this.scope.studentId) {
      const member = await this.tx.classroomMembership.findFirst({
        where: {
          classroomId: this.scope.classroomId,
          classroom: { teacherId: this.scope.teacherId },
          studentId: this.scope.studentId,
          status: 'ACTIVE',
          student: { role: 'STUDENT', status: 'ACTIVE' },
        },
        select: { id: true },
      });
      if (!member) throw new NotFoundException();
    }
  }
  private prefix() {
    return ctes(this.scope, this.window);
  }
  async summary() {
    const rows = await this.tx.$queryRaw<
      SummaryRow[]
    >(Prisma.sql`${this.prefix()}
      SELECT c.classroomCount, m.learnerCount, a.*, t.*, l.*,
      (SELECT COUNT(*) FROM AttendanceSession s JOIN classes c ON c.id=s.classroomId
        WHERE s.startsAt >= ${this.window.from} AND s.startsAt < ${this.window.to} AND s.startsAt <= ${this.window.asOf}) AS sessions
      FROM (SELECT COUNT(*) AS classroomCount FROM classes) c
      CROSS JOIN (SELECT COUNT(DISTINCT studentId) AS learnerCount FROM members) m
      CROSS JOIN (SELECT ${assignmentColumns(this.window.asOf)} FROM assignment_cohort) a
      CROSS JOIN (SELECT ${attendanceColumns} FROM attendance_opportunities) t
      CROSS JOIN (SELECT ${learningColumns} FROM learning_cohort) l`);
    return rows[0];
  }
  private async page<T>(
    query: Prisma.Sql,
    order: Prisma.Sql,
    page: number,
    limit: number,
  ) {
    const totals = await this.tx.$queryRaw<{ total: MetricNumber }[]>(
      Prisma.sql`${this.prefix()} SELECT COUNT(*) AS total FROM (${query}) report`,
    );
    const rows = await this.tx.$queryRaw<T[]>(
      Prisma.sql`${this.prefix()} ${query} ORDER BY ${order} LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
    );
    return { total: Number(totals[0].total), rows };
  }
  students(page: number, limit: number) {
    return this.page<StudentRow>(
      Prisma.sql`SELECT u.id, u.displayName, a.recipients, a.completed, a.overdue,
      a.scoredRecipients, a.averageBestPercent, t.opportunities, t.present,t.late,t.absent,t.excused,t.unmarked,
      l.startedRuns,l.completedRuns,l.scoredRuns,l.totalScore,l.maxScore
      FROM (SELECT DISTINCT studentId FROM members) m JOIN User u ON u.id=m.studentId
      LEFT JOIN (SELECT studentId, ${assignmentColumns(this.window.asOf)} FROM assignment_cohort GROUP BY studentId) a ON a.studentId=u.id
      LEFT JOIN (SELECT studentId, ${attendanceColumns} FROM attendance_opportunities GROUP BY studentId) t ON t.studentId=u.id
      LEFT JOIN (SELECT userId, ${learningColumns} FROM learning_cohort GROUP BY userId) l ON l.userId=u.id`,
      Prisma.sql`u.id ASC`,
      page,
      limit,
    );
  }
  assignments(page: number, limit: number) {
    return this.page<AssignmentRow>(
      Prisma.sql`SELECT a.id,a.title,a.status,a.dueAt,a.publishedAt,
      COUNT(p.studentId) AS recipients, COALESCE(SUM(p.completed),0) AS completed,
      COALESCE(SUM(p.completed=0 AND a.dueAt IS NOT NULL AND a.dueAt <= ${this.window.asOf}),0) AS overdue,
      COUNT(p.bestPercent) AS scoredRecipients, AVG(p.bestPercent) AS averageBestPercent
      FROM scoped_assignments a LEFT JOIN assignment_cohort p ON p.assignmentId=a.id
      WHERE a.publishedAt >= ${this.window.from} AND a.publishedAt < ${this.window.to}
      GROUP BY a.id,a.title,a.status,a.dueAt,a.publishedAt`,
      Prisma.sql`a.publishedAt DESC,a.id DESC`,
      page,
      limit,
    );
  }
  attendance(page: number, limit: number) {
    return this.page<AttendanceRow>(
      Prisma.sql`SELECT s.id,s.title,s.startsAt,s.status,
      COUNT(o.studentId) AS opportunities, COALESCE(SUM(o.status='PRESENT'),0) AS present,
      COALESCE(SUM(o.status='LATE'),0) AS late, COALESCE(SUM(o.status='ABSENT'),0) AS absent,
      COALESCE(SUM(o.status='EXCUSED'),0) AS excused,
      COALESCE(SUM(o.studentId IS NOT NULL AND o.status IS NULL),0) AS unmarked
      FROM AttendanceSession s JOIN classes c ON c.id=s.classroomId
      LEFT JOIN attendance_opportunities o ON o.sessionId=s.id
      WHERE s.startsAt >= ${this.window.from} AND s.startsAt < ${this.window.to} AND s.startsAt <= ${this.window.asOf}
      GROUP BY s.id,s.title,s.startsAt,s.status`,
      Prisma.sql`s.startsAt DESC,s.id DESC`,
      page,
      limit,
    );
  }
  learning(q: ReportLearningQueryDto) {
    return this.page<LearningRow>(
      Prisma.sql`SELECT s.topicId,t.title,s.targetCefrLevel AS level,a.activityType,
      COUNT(*) AS completedAttempts,
      SUM(a.score IS NOT NULL AND a.maxScore BETWEEN 5 AND 20 AND a.score BETWEEN 0 AND a.maxScore) AS scoredAttempts,
      SUM(CASE WHEN a.score IS NOT NULL AND a.maxScore BETWEEN 5 AND 20 AND a.score BETWEEN 0 AND a.maxScore THEN a.score END) AS totalScore,
      SUM(CASE WHEN a.score IS NOT NULL AND a.maxScore BETWEEN 5 AND 20 AND a.score BETWEEN 0 AND a.maxScore THEN a.maxScore END) AS maxScore
      FROM learning_cohort s JOIN Topic t ON t.id=s.topicId JOIN initial_attempts a ON a.sessionId=s.id
      WHERE 1=1 ${q.level ? Prisma.sql`AND s.targetCefrLevel=${q.level}` : Prisma.empty}
      ${q.topicId ? Prisma.sql`AND s.topicId=${q.topicId}` : Prisma.empty}
      GROUP BY s.topicId,t.title,s.targetCefrLevel,a.activityType`,
      Prisma.sql`FIELD(s.targetCefrLevel,'PRE_A1','A1','A2','B1','B2','C1','C2') ASC,s.topicId ASC,FIELD(a.activityType,'AUDIO_TO_WORD','WORD_TO_IMAGE','AUDIO_TO_IMAGE','FILL_IN','DICTATION') ASC`,
      q.page,
      q.limit,
    );
  }
}
@Injectable()
export class ReportRepository {
  constructor(private readonly prisma: PrismaService) {}
  read<T>(
    scope: ReportScope,
    window: ReportWindow,
    run: (reader: ReportReader) => Promise<T>,
  ): Promise<T> {
    return this.prisma.client.$transaction(
      async (tx) => {
        const reader = new ReportReader(tx, scope, window);
        await reader.authorize();
        return run(reader);
      },
      { isolationLevel: 'RepeatableRead', maxWait: 5000, timeout: 10000 },
    );
  }
}

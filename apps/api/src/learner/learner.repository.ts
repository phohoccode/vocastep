import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import type {
  CefrLevel,
  LearningSessionStatus,
} from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { CEFR_LEVELS } from '../content/cefr.catalog';
import type { PaginationDto } from '../content/content.dto';
import type { LearnerProgressQueryDto } from './learner.dto';

type DbNumber = number | bigint | Prisma.Decimal;
export interface MetricsRow {
  startedSessions: DbNumber;
  activeSessions: DbNumber;
  completedSessions: DbNumber;
  abandonedSessions: DbNumber;
  completedActivities: DbNumber;
  startedTopics: DbNumber;
  completedTopics: DbNumber;
  scoredCompletedSessions: DbNumber;
  totalScore: DbNumber | null;
  maxScore: DbNumber | null;
  lastActivityAt: Date | null;
}
export interface LevelRow extends MetricsRow {
  level: CefrLevel;
}
export interface TopicRow extends LevelRow {
  topicId: string;
  slug: string;
  title: string;
}
export interface RecentRow {
  id: string;
  status: LearningSessionStatus;
  topicId: string;
  slug: string;
  title: string;
  level: CefrLevel;
  startedAt: Date;
  completedAt: Date | null;
  lastActivityAt: Date;
  completedActivities: number;
  totalScore: number | null;
  maxScore: DbNumber | null;
}
export interface ReviewRow {
  senseId: string;
  entryId: string;
  headword: string;
  meaningVi: string;
  level: CefrLevel;
  incorrectFirstAnswers: DbNumber;
  lastIncorrectAt: Date;
}
export interface ReviewTopicRow {
  senseId: string;
  topicId: string;
  slug: string;
  title: string;
  level: CefrLevel;
}

/** Earliest COMPLETED attempt, not necessarily attemptNumber=1 (which can be abandoned). */
const firstCompleted = Prisma.sql`a.status = 'COMPLETED' AND NOT EXISTS (
  SELECT 1 FROM LearningActivityAttempt earlier
  WHERE earlier.sessionId = a.sessionId AND earlier.activityType = a.activityType
    AND earlier.status = 'COMPLETED' AND earlier.attemptNumber < a.attemptNumber
)`;

/** Only scalar persisted summaries; never select snapshots, prompts, keys or responses.
 * One row per owned run. Existing session/attempt indexes cover these joins.
 * A missing/inconsistent final denominator remains NULL rather than inventing success. */
function runs(userId: string, now: Date, level?: CefrLevel) {
  return Prisma.sql`SELECT s.id, s.topicId, t.slug, t.title,
    s.targetCefrLevel AS level, s.status, s.startedAt, s.completedAt,
    s.lastActivityAt, s.completedActivities, s.totalScore,
    CASE WHEN s.status = 'COMPLETED' AND s.completedAt IS NOT NULL
      AND s.completedActivities = 5 AND COUNT(a.id) = 5
      AND COUNT(a.score) = 5 AND COUNT(a.maxScore) = 5
      AND MIN(a.maxScore) >= 5 AND MAX(a.maxScore) <= 20
      AND MIN(a.score) >= 0 AND MAX(a.score - a.maxScore) <= 0
      AND SUM(a.score) = s.totalScore
      THEN SUM(a.maxScore) ELSE NULL END AS maxScore
    FROM LearningSession s
    JOIN Topic t ON t.id = s.topicId
    LEFT JOIN LearningActivityAttempt a ON a.sessionId = s.id AND ${firstCompleted}
    WHERE s.userId = ${userId} AND t.status = 'PUBLISHED' AND t.publishedAt <= ${now}
      ${level ? Prisma.sql`AND s.targetCefrLevel = ${level}` : Prisma.empty}
    GROUP BY s.id, s.topicId, t.slug, t.title, s.targetCefrLevel, s.status,
      s.startedAt, s.completedAt, s.lastActivityAt, s.completedActivities, s.totalScore`;
}

const metrics = Prisma.sql`COUNT(*) AS startedSessions,
  SUM(r.status = 'ACTIVE') AS activeSessions,
  SUM(r.status = 'COMPLETED') AS completedSessions,
  SUM(r.status = 'ABANDONED') AS abandonedSessions,
  SUM(r.completedActivities) AS completedActivities,
  COUNT(DISTINCT r.topicId) AS startedTopics,
  COUNT(DISTINCT CASE WHEN r.status = 'COMPLETED' THEN r.topicId END) AS completedTopics,
  COUNT(r.maxScore) AS scoredCompletedSessions,
  SUM(CASE WHEN r.maxScore IS NOT NULL THEN r.totalScore END) AS totalScore,
  SUM(r.maxScore) AS maxScore, MAX(r.lastActivityAt) AS lastActivityAt`;

function reviewFrom(userId: string, now: Date) {
  return Prisma.sql`FROM AnswerRecord answer
    JOIN LearningQuestion q ON q.id = answer.questionId AND q.activityAttemptId = answer.activityAttemptId
    JOIN LearningActivityAttempt a ON a.id = answer.activityAttemptId
    JOIN LearningSession s ON s.id = a.sessionId
    JOIN Topic t ON t.id = s.topicId
    JOIN VocabularySense sense ON sense.id = q.senseId
    JOIN VocabularyEntry entry ON entry.id = sense.entryId
    WHERE s.userId = ${userId} AND ${firstCompleted}
      AND answer.responseNumber = 1 AND answer.isCorrect = false
      AND t.status = 'PUBLISHED' AND t.publishedAt <= ${now}
      AND sense.status = 'PUBLISHED' AND entry.status = 'PUBLISHED'`;
}

@Injectable()
export class LearnerRepository {
  constructor(private readonly prisma: PrismaService) {}

  private read<T>(run: (tx: Prisma.TransactionClient) => Promise<T>) {
    // Read-only statements, consistent snapshot across count/page/summary. No writes/locks.
    return this.prisma.client.$transaction(run, {
      isolationLevel: 'RepeatableRead',
      maxWait: 5000,
      timeout: 10000,
    });
  }

  dashboard(userId: string, now: Date) {
    return this.read(async (tx) => {
      const base = runs(userId, now);
      const [summary] = await tx.$queryRaw<MetricsRow[]>`
        SELECT ${metrics} FROM (${base}) r`;
      const recent = await tx.$queryRaw<RecentRow[]>`
        SELECT r.* FROM (${base}) r ORDER BY r.lastActivityAt DESC, r.id DESC LIMIT 5`;
      return { summary, recent };
    });
  }

  sessions(userId: string, now: Date, query: PaginationDto) {
    return this.read(async (tx) => {
      const base = runs(userId, now);
      const [count] = await tx.$queryRaw<{ total: DbNumber }[]>`
        SELECT COUNT(*) AS total FROM (${base}) r`;
      const rows = await tx.$queryRaw<RecentRow[]>`
        SELECT r.* FROM (${base}) r ORDER BY r.lastActivityAt DESC, r.id DESC
        LIMIT ${query.limit} OFFSET ${(query.page - 1) * query.limit}`;
      return { total: Number(count.total), rows };
    });
  }

  progress(userId: string, now: Date, query: LearnerProgressQueryDto) {
    return this.read(async (tx) => {
      const base = runs(userId, now, query.level);
      const levels = await tx.$queryRaw<LevelRow[]>`
        SELECT r.level, ${metrics} FROM (${base}) r GROUP BY r.level`;
      const [count] = await tx.$queryRaw<{ total: DbNumber }[]>`
        SELECT COUNT(*) AS total FROM (
          SELECT r.level, r.topicId FROM (${base}) r GROUP BY r.level, r.topicId
        ) groupsOfTopics`;
      const topics = await tx.$queryRaw<TopicRow[]>`
        SELECT r.level, r.topicId, r.slug, r.title, ${metrics}
        FROM (${base}) r GROUP BY r.level, r.topicId, r.slug, r.title
        ORDER BY FIELD(r.level, ${Prisma.join(CEFR_LEVELS.map((l) => l.code))}), r.title, r.topicId
        LIMIT ${query.limit} OFFSET ${(query.page - 1) * query.limit}`;
      return { levels, topics, total: Number(count.total) };
    });
  }

  reviewWords(userId: string, now: Date, query: PaginationDto) {
    return this.read(async (tx) => {
      const from = reviewFrom(userId, now);
      const [count] = await tx.$queryRaw<{ total: DbNumber }[]>`
        SELECT COUNT(DISTINCT sense.id) AS total ${from}`;
      const rows = await tx.$queryRaw<ReviewRow[]>`
        SELECT sense.id AS senseId, entry.id AS entryId, entry.headword, sense.meaningVi,
          sense.cefrLevel AS level, COUNT(*) AS incorrectFirstAnswers,
          MAX(answer.submittedAt) AS lastIncorrectAt ${from}
        GROUP BY sense.id, entry.id, entry.headword, sense.meaningVi, sense.cefrLevel
        ORDER BY lastIncorrectAt DESC, sense.id ASC
        LIMIT ${query.limit} OFFSET ${(query.page - 1) * query.limit}`;
      const topics = rows.length
        ? await tx.$queryRaw<ReviewTopicRow[]>`
        SELECT DISTINCT sense.id AS senseId, t.id AS topicId, t.slug, t.title,
          s.targetCefrLevel AS level ${from}
        AND sense.id IN (${Prisma.join(rows.map((r) => r.senseId))})
        ORDER BY sense.id, FIELD(s.targetCefrLevel, ${Prisma.join(CEFR_LEVELS.map((l) => l.code))}), t.title, t.id`
        : [];
      return { rows, topics, total: Number(count.total) };
    });
  }
}

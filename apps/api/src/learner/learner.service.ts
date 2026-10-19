import { Injectable } from '@nestjs/common';
import { CEFR_LEVELS, levelMetadata } from '../content/cefr.catalog';
import { ResponsePayload } from '../common/http/api-response';
import type { PaginationDto } from '../content/content.dto';
import type { LearnerProgressQueryDto } from './learner.dto';
import {
  LearnerRepository,
  type MetricsRow,
  type RecentRow,
} from './learner.repository';

const percent = (score: number, maximum: number) =>
  Math.round((score / maximum) * 10000) / 100;
const emptyMetrics = (): MetricsRow => ({
  startedSessions: 0,
  activeSessions: 0,
  completedSessions: 0,
  abandonedSessions: 0,
  completedActivities: 0,
  startedTopics: 0,
  completedTopics: 0,
  scoredCompletedSessions: 0,
  totalScore: null,
  maxScore: null,
  lastActivityAt: null,
});
function metrics(row: MetricsRow) {
  const completed = Number(row.completedSessions);
  const scored = Number(row.scoredCompletedSessions);
  const validScore =
    completed > 0 &&
    scored === completed &&
    row.totalScore !== null &&
    Number(row.maxScore) > 0;
  const startedTopics = Number(row.startedTopics);
  return {
    hasActivity: Number(row.startedSessions) > 0,
    startedSessions: Number(row.startedSessions),
    activeSessions: Number(row.activeSessions),
    completedSessions: completed,
    abandonedSessions: Number(row.abandonedSessions),
    completedActivities: Number(row.completedActivities),
    startedTopics,
    completedTopics: Number(row.completedTopics),
    scoredCompletedSessions: scored,
    topicCompletionPercent: startedTopics
      ? percent(Number(row.completedTopics), startedTopics)
      : null,
    totalScore: validScore ? Number(row.totalScore) : null,
    maxScore: validScore ? Number(row.maxScore) : null,
    accuracyPercent: validScore
      ? percent(Number(row.totalScore), Number(row.maxScore))
      : null,
    lastActivityAt: row.lastActivityAt,
  };
}
function session(row: RecentRow) {
  const scored =
    row.status === 'COMPLETED' &&
    row.totalScore !== null &&
    Number(row.maxScore) > 0;
  return {
    id: row.id,
    status: row.status,
    topic: {
      id: row.topicId,
      slug: row.slug,
      title: row.title,
      level: levelMetadata(row.level),
    },
    startedAt: row.startedAt,
    completedAt: row.completedAt,
    lastActivityAt: row.lastActivityAt,
    completedActivities: row.completedActivities,
    totalScore: scored ? row.totalScore : null,
    maxScore: scored ? Number(row.maxScore) : null,
    accuracyPercent: scored
      ? percent(row.totalScore!, Number(row.maxScore))
      : null,
  };
}
function page(query: PaginationDto, total: number) {
  return {
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.ceil(total / query.limit),
  };
}

@Injectable()
export class LearnerService {
  constructor(private readonly repository: LearnerRepository) {}

  async dashboard(userId: string) {
    const result = await this.repository.dashboard(userId, new Date());
    return {
      summary: metrics(result.summary),
      recentSessions: result.recent.map(session),
    };
  }
  async sessions(userId: string, query: PaginationDto) {
    const result = await this.repository.sessions(userId, new Date(), query);
    return new ResponsePayload(
      result.rows.map(session),
      page(query, result.total),
    );
  }
  async progress(userId: string, query: LearnerProgressQueryDto) {
    const result = await this.repository.progress(userId, new Date(), query);
    return new ResponsePayload(
      {
        levels: CEFR_LEVELS.filter(
          (l) => !query.level || l.code === query.level,
        ).map((level) => ({
          level,
          ...metrics(
            result.levels.find((r) => r.level === level.code) ?? emptyMetrics(),
          ),
        })),
        topics: result.topics.map((row) => ({
          topic: {
            id: row.topicId,
            slug: row.slug,
            title: row.title,
            level: levelMetadata(row.level),
          },
          ...metrics(row),
        })),
      },
      page(query, result.total),
    );
  }
  async reviewWords(userId: string, query: PaginationDto) {
    const result = await this.repository.reviewWords(userId, new Date(), query);
    return new ResponsePayload(
      result.rows.map((row) => ({
        senseId: row.senseId,
        entryId: row.entryId,
        headword: row.headword,
        meaningVi: row.meaningVi,
        level: levelMetadata(row.level),
        incorrectFirstAnswers: Number(row.incorrectFirstAnswers),
        lastIncorrectAt: row.lastIncorrectAt,
        topics: result.topics
          .filter((t) => t.senseId === row.senseId)
          .map((t) => ({
            id: t.topicId,
            slug: t.slug,
            title: t.title,
            level: levelMetadata(t.level),
          })),
      })),
      page(query, result.total),
    );
  }
}

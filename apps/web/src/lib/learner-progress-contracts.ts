import { record, isLevel, type Guard } from './contracts';
import type {
  LearnerDashboardData,
  LearnerLevelProgress,
  LearnerMetrics,
  LearnerProgressData,
  LearnerReviewWord,
  LearnerSessionItem,
  LearnerTopicProgress,
} from './types';

const text = (v: unknown): v is string => typeof v === 'string';
const integer = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const numberOrNull = (v: unknown): v is number | null =>
  v === null || (typeof v === 'number' && Number.isFinite(v));
const dateStringOrNull = (v: unknown): v is string | null =>
  v === null || (typeof v === 'string' && Number.isFinite(Date.parse(v)));
const dateString = (v: unknown): v is string =>
  typeof v === 'string' && Number.isFinite(Date.parse(v));

export const isLearnerMetrics: Guard<LearnerMetrics> = (
  v,
): v is LearnerMetrics =>
  record(v) &&
  typeof v.hasActivity === 'boolean' &&
  integer(v.startedSessions) &&
  integer(v.activeSessions) &&
  integer(v.completedSessions) &&
  integer(v.abandonedSessions) &&
  integer(v.completedActivities) &&
  integer(v.startedTopics) &&
  integer(v.completedTopics) &&
  integer(v.scoredCompletedSessions) &&
  numberOrNull(v.topicCompletionPercent) &&
  numberOrNull(v.totalScore) &&
  numberOrNull(v.maxScore) &&
  numberOrNull(v.accuracyPercent) &&
  dateStringOrNull(v.lastActivityAt);

const isSessionTopic = (v: unknown) =>
  record(v) && text(v.id) && text(v.slug) && text(v.title) && isLevel(v.level);

export const isLearnerSessionItem: Guard<LearnerSessionItem> = (
  v,
): v is LearnerSessionItem =>
  record(v) &&
  text(v.id) &&
  ['ACTIVE', 'COMPLETED', 'ABANDONED'].includes(String(v.status)) &&
  isSessionTopic(v.topic) &&
  dateString(v.startedAt) &&
  dateStringOrNull(v.completedAt) &&
  dateString(v.lastActivityAt) &&
  integer(v.completedActivities) &&
  numberOrNull(v.totalScore) &&
  numberOrNull(v.maxScore) &&
  numberOrNull(v.accuracyPercent);

export const isLearnerDashboardData: Guard<LearnerDashboardData> = (
  v,
): v is LearnerDashboardData =>
  record(v) &&
  isLearnerMetrics(v.summary) &&
  Array.isArray(v.recentSessions) &&
  v.recentSessions.every(isLearnerSessionItem);

export const isLearnerLevelProgress: Guard<LearnerLevelProgress> = (
  v,
): v is LearnerLevelProgress =>
  record(v) && isLevel(v.level) && isLearnerMetrics(v);

export const isLearnerTopicProgress: Guard<LearnerTopicProgress> = (
  v,
): v is LearnerTopicProgress =>
  record(v) && isSessionTopic(v.topic) && isLearnerMetrics(v);

export const isLearnerProgressData: Guard<LearnerProgressData> = (
  v,
): v is LearnerProgressData =>
  record(v) &&
  Array.isArray(v.levels) &&
  v.levels.every(isLearnerLevelProgress) &&
  Array.isArray(v.topics) &&
  v.topics.every(isLearnerTopicProgress);

export const isLearnerReviewWord: Guard<LearnerReviewWord> = (
  v,
): v is LearnerReviewWord =>
  record(v) &&
  text(v.senseId) &&
  text(v.entryId) &&
  text(v.headword) &&
  text(v.meaningVi) &&
  isLevel(v.level) &&
  integer(v.incorrectFirstAnswers) &&
  dateString(v.lastIncorrectAt) &&
  Array.isArray(v.topics) &&
  v.topics.every(isSessionTopic);

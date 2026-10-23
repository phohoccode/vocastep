import { record, type Guard } from './contracts';
import { isCefrCode } from './level-preference';
import {
  LEARNING_ACTIVITY_ORDER,
  type LearningSession,
  type LearningAttempt,
  type LearningReceipt,
  type LearningPrompt,
  type LearningSavedResponse,
  type LearnerTopicReadiness,
} from './types';

export const learningId = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{1,30}$/.test(value);
const text = (value: unknown): value is string => typeof value === 'string';
const number = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const nullableNumber = (v: unknown) => v === null || number(v);
const date = (v: unknown) => text(v) && Number.isFinite(Date.parse(v));
const nullableDate = (v: unknown) => v === null || date(v);
const only = (v: Record<string, unknown>, names: string[]) =>
  Object.keys(v).every((key) => names.includes(key));
const summaryFields = [
  'id',
  'attemptNumber',
  'status',
  'score',
  'maxScore',
  'correctCount',
  'questionCount',
];
const metrics = (v: Record<string, unknown>) =>
  ['score', 'maxScore', 'correctCount', 'questionCount'].every((k) =>
    nullableNumber(v[k]),
  );
const summary = (v: unknown) =>
  record(v) &&
  learningId(v.id) &&
  number(v.attemptNumber) &&
  v.attemptNumber > 0 &&
  metrics(v) &&
  ['IN_PROGRESS', 'COMPLETED', 'ABANDONED'].includes(String(v.status));
const image = (v: unknown) =>
  record(v) && only(v, ['url', 'altText']) && text(v.url) && text(v.altText);
const audio = (v: unknown) => record(v) && only(v, ['url']) && text(v.url);

function prompt(v: unknown, type: string): v is LearningPrompt {
  if (!record(v)) return false;
  if (type === 'FILL_IN')
    return (
      only(v, ['image', 'mask', 'answerMode']) &&
      image(v.image) &&
      text(v.mask) &&
      v.answerMode === 'WHOLE_WORD'
    );
  if (type === 'DICTATION') return only(v, ['audio']) && audio(v.audio);
  const words = type === 'AUDIO_TO_WORD';
  if (
    !only(
      v,
      type === 'WORD_TO_IMAGE' ? ['word', 'options'] : ['audio', 'options'],
    )
  )
    return false;
  if (type === 'WORD_TO_IMAGE' ? !text(v.word) : !audio(v.audio)) return false;
  return (
    Array.isArray(v.options) &&
    v.options.length >= 5 &&
    v.options.length <= 20 &&
    new Set(v.options.map((o: unknown) => (record(o) ? o.id : null))).size ===
      v.options.length &&
    v.options.every(
      (o: unknown) =>
        record(o) &&
        learningId(o.id) &&
        (words
          ? only(o, ['id', 'word']) && text(o.word)
          : only(o, ['id', 'image']) && image(o.image)),
    )
  );
}

function saved(v: unknown): v is LearningSavedResponse {
  return (
    record(v) &&
    number(v.responseNumber) &&
    v.responseNumber >= 1 &&
    v.responseNumber <= 5 &&
    text(v.response) &&
    date(v.submittedAt)
  );
}

export const isLearningSession: Guard<LearningSession> = (
  v,
): v is LearningSession =>
  record(v) &&
  only(v, [
    'id',
    'status',
    'topic',
    'startedAt',
    'completedAt',
    'completedActivities',
    'totalScore',
    'activities',
  ]) &&
  learningId(v.id) &&
  ['ACTIVE', 'COMPLETED', 'ABANDONED'].includes(String(v.status)) &&
  record(v.topic) &&
  only(v.topic, ['slug', 'title', 'level']) &&
  text(v.topic.slug) &&
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v.topic.slug) &&
  text(v.topic.title) &&
  isCefrCode(v.topic.level) &&
  date(v.startedAt) &&
  nullableDate(v.completedAt) &&
  number(v.completedActivities) &&
  v.completedActivities <= 5 &&
  nullableNumber(v.totalScore) &&
  Array.isArray(v.activities) &&
  v.activities.length === 5 &&
  v.activities.every(
    (a: unknown, i) =>
      record(a) &&
      only(a, [
        'activityType',
        'sequenceOrder',
        'completed',
        'available',
        'inProgressAttemptId',
        'attempts',
      ]) &&
      a.activityType === LEARNING_ACTIVITY_ORDER[i] &&
      a.sequenceOrder === i + 1 &&
      typeof a.completed === 'boolean' &&
      typeof a.available === 'boolean' &&
      (a.inProgressAttemptId === null || learningId(a.inProgressAttemptId)) &&
      Array.isArray(a.attempts) &&
      a.attempts.every(
        (s: unknown) => summary(s) && record(s) && only(s, summaryFields),
      ),
  );

export const isLearningAttempt: Guard<LearningAttempt> = (
  v,
): v is LearningAttempt => {
  if (
    !record(v) ||
    !only(v, [
      ...summaryFields,
      'sessionId',
      'activityType',
      'sequenceOrder',
      'startedAt',
      'completedAt',
      'durationMs',
      'questions',
      'review',
    ]) ||
    !summary(v) ||
    !learningId(v.sessionId) ||
    !LEARNING_ACTIVITY_ORDER.some((t) => t === v.activityType) ||
    v.sequenceOrder !==
      LEARNING_ACTIVITY_ORDER.findIndex((t) => t === v.activityType) + 1 ||
    !date(v.startedAt) ||
    !nullableDate(v.completedAt) ||
    !nullableNumber(v.durationMs) ||
    !Array.isArray(v.questions) ||
    !Array.isArray(v.review)
  )
    return false;
  if (
    v.status !== 'COMPLETED' &&
    (v.review.length ||
      ['score', 'maxScore', 'correctCount', 'questionCount', 'durationMs'].some(
        (k) => v[k] !== null,
      ))
  )
    return false;
  if (v.status === 'COMPLETED' || v.status === 'ABANDONED') {
    if (v.questions.length || (v.status === 'ABANDONED' && v.review.length))
      return false;
  } else if (
    v.questions.length > 20 ||
    new Set(v.questions.map((q: unknown) => (record(q) ? q.id : null))).size !==
      v.questions.length ||
    !v.questions.every(
      (q: unknown, i) =>
        record(q) &&
        only(q, ['id', 'ordinal', 'prompt', 'responses']) &&
        learningId(q.id) &&
        q.ordinal === i + 1 &&
        prompt(q.prompt, String(v.activityType)) &&
        Array.isArray(q.responses) &&
        q.responses.length <= 5 &&
        q.responses.every(
          (r: unknown, n) =>
            saved(r) &&
            r.responseNumber === n + 1 &&
            record(r) &&
            only(r, ['responseNumber', 'response', 'submittedAt']),
        ),
    )
  )
    return false;
  return v.review.every(
    (r: unknown) =>
      record(r) &&
      only(r, [
        'questionId',
        'headword',
        'meaningVi',
        'responses',
        'firstTryCorrect',
        'finalCorrect',
      ]) &&
      learningId(r.questionId) &&
      text(r.headword) &&
      text(r.meaningVi) &&
      typeof r.firstTryCorrect === 'boolean' &&
      typeof r.finalCorrect === 'boolean' &&
      Array.isArray(r.responses) &&
      r.responses.every(
        (a: unknown) =>
          saved(a) &&
          record(a) &&
          only(a, ['responseNumber', 'response', 'submittedAt', 'isCorrect']) &&
          typeof a.isCorrect === 'boolean',
      ),
  );
};

export const isLearningReceipt: Guard<LearningReceipt> = (
  v,
): v is LearningReceipt =>
  record(v) &&
  only(v, ['attemptId', 'accepted']) &&
  learningId(v.attemptId) &&
  Array.isArray(v.accepted) &&
  v.accepted.length >= 1 &&
  v.accepted.length <= 20 &&
  v.accepted.every(
    (r: unknown) =>
      record(r) &&
      only(r, ['questionId', 'responseNumber']) &&
      learningId(r.questionId) &&
      number(r.responseNumber) &&
      r.responseNumber >= 1 &&
      r.responseNumber <= 5,
  );

export const isLearnerTopicReadiness: Guard<LearnerTopicReadiness> = (
  v,
): v is LearnerTopicReadiness =>
  record(v) &&
  typeof v.topicSlug === 'string' &&
  isCefrCode(v.level) &&
  typeof v.learningReady === 'boolean' &&
  Array.isArray(v.reasonCodes) &&
  v.reasonCodes.every((r: unknown) => typeof r === 'string') &&
  typeof v.checkedAt === 'string';


import type {
  AccessSession,
  CefrLevel,
  Identity,
  PaginationMeta,
  PublicMedia,
  Topic,
  TopicDetail,
  VocabularyPreviewItem,
} from './types';
import { isCefrCode } from './level-preference';

export type Guard<T> = (value: unknown) => value is T;
export const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const text = (value: unknown): value is string => typeof value === 'string';
const nullableText = (value: unknown): value is string | null =>
  value === null || text(value);
const integer = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
export const arrayOf =
  <T>(guard: Guard<T>): Guard<T[]> =>
  (value): value is T[] =>
    Array.isArray(value) && value.every(guard);

export const isLevel: Guard<CefrLevel> = (value): value is CefrLevel =>
  record(value) &&
  isCefrCode(value.code) &&
  text(value.label) &&
  integer(value.sortOrder) &&
  text(value.description);
export const isMeta: Guard<PaginationMeta> = (value): value is PaginationMeta =>
  record(value) &&
  integer(value.page) &&
  value.page >= 1 &&
  integer(value.limit) &&
  value.limit >= 1 &&
  integer(value.total) &&
  integer(value.totalPages);
export const isIdentity: Guard<Identity> = (value): value is Identity =>
  record(value) &&
  text(value.id) &&
  text(value.email) &&
  text(value.displayName) &&
  ['STUDENT', 'TEACHER', 'ADMIN'].some((role) => role === value.role) &&
  (value.learnerProfile === null ||
    (record(value.learnerProfile) &&
      (value.learnerProfile.selectedCefrLevel === null ||
        isCefrCode(value.learnerProfile.selectedCefrLevel))));
export const isSession: Guard<AccessSession> = (
  value,
): value is AccessSession =>
  record(value) &&
  isIdentity(value.user) &&
  text(value.accessToken) &&
  value.accessToken.length > 0 &&
  value.tokenType === 'Bearer' &&
  integer(value.expiresIn) &&
  value.expiresIn > 0;
const isMedia: Guard<PublicMedia | null> = (
  value,
): value is PublicMedia | null =>
  value === null ||
  (record(value) &&
    (value.type === 'IMAGE' || value.type === 'AUDIO') &&
    text(value.url) &&
    [
      'mimeType',
      'altText',
      'locale',
      'accent',
      'source',
      'attribution',
      'license',
    ].every((key) => nullableText(value[key])));
export const isTopic: Guard<Topic> = (value): value is Topic =>
  record(value) &&
  text(value.id) &&
  text(value.slug) &&
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.slug) &&
  text(value.title) &&
  nullableText(value.description) &&
  isLevel(value.level) &&
  nullableText(value.publishedAt) &&
  isMedia(value.cover);
export const isTopicDetail: Guard<TopicDetail> = (
  value,
): value is TopicDetail =>
  isTopic(value) && record(value) && integer(value.vocabularyCount);
export const isPreview: Guard<VocabularyPreviewItem> = (
  value,
): value is VocabularyPreviewItem =>
  record(value) &&
  text(value.senseId) &&
  text(value.headword) &&
  text(value.meaningVi) &&
  [
    'definitionEn',
    'partOfSpeech',
    'exampleSentence',
    'exampleTranslationVi',
    'ipa',
    'note',
  ].every((key) => nullableText(value[key])) &&
  isLevel(value.topicLevel) &&
  isLevel(value.senseLevel) &&
  integer(value.displayOrder) &&
  isMedia(value.image) &&
  isMedia(value.audio);
export const isEmpty: Guard<undefined> = (value): value is undefined =>
  value === undefined;

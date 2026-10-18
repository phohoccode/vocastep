export const CEFR_CODES = [
  'PRE_A1',
  'A1',
  'A2',
  'B1',
  'B2',
  'C1',
  'C2',
] as const;

export type CefrCode = (typeof CEFR_CODES)[number];
export type UserRole = 'STUDENT' | 'TEACHER' | 'ADMIN';

export interface CefrLevel {
  code: CefrCode;
  label: string;
  sortOrder: number;
  description: string;
}

export interface PublicMedia {
  type: 'IMAGE' | 'AUDIO';
  url: string;
  mimeType: string | null;
  altText: string | null;
  locale: string | null;
  accent: string | null;
  source: string | null;
  attribution: string | null;
  license: string | null;
}

export interface Topic {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  level: CefrLevel;
  publishedAt: string | null;
  cover: PublicMedia | null;
}

export interface TopicDetail extends Topic {
  vocabularyCount: number;
}

export interface VocabularyPreviewItem {
  senseId: string;
  headword: string;
  meaningVi: string;
  definitionEn: string | null;
  partOfSpeech: string | null;
  exampleSentence: string | null;
  exampleTranslationVi: string | null;
  ipa: string | null;
  topicLevel: CefrLevel;
  senseLevel: CefrLevel;
  image: PublicMedia | null;
  audio: PublicMedia | null;
  displayOrder: number;
  note: string | null;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Identity {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  learnerProfile: { selectedCefrLevel: CefrCode | null } | null;
}

export interface AccessSession {
  user: Identity;
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export interface FieldValidationError {
  field: string;
  codes: string[];
  messages: string[];
}

import type { CefrCode } from '@/lib/types';

export type ImportFormat = 'CSV' | 'JSON';
export type ImportTarget = 'NEW_TOPIC' | 'EXISTING_TOPIC';

export type RowValidationStatus = 'VALID' | 'WARNING' | 'ERROR';

export interface ProvenanceInfo {
  provider: 'CAMBRIDGE' | 'FREE_DICTIONARY' | 'COMMONS' | 'UNSPLASH' | 'GOOGLE_TTS' | 'MANUAL';
  providerLabel: string;
  sourceUrl?: string;
  creator?: string;
  license: 'CC0' | 'CC_BY_4_0' | 'EDITORIAL' | 'PROPRIETARY' | 'UNKNOWN';
  licenseLabel: string;
  attribution: string;
  reviewed: boolean;
}

export interface MockImportRow {
  id: string;
  rowNumber: number;
  headword: string;
  meaningVi: string;
  cefrLevel: CefrCode;
  ipa?: string;
  partOfSpeech?: string;
  exampleSentence?: string;
  exampleTranslationVi?: string;
  status: RowValidationStatus;
  validationIssues: {
    field: string;
    code: string;
    message: string;
  }[];
  dictionaryProvenance: ProvenanceInfo;
  imageProvenance: ProvenanceInfo & {
    imageUrl?: string;
    altText?: string;
    mediaStatus: 'DRAFT' | 'APPROVED' | 'REJECTED';
  };
  audioProvenance: ProvenanceInfo & {
    audioUrl?: string;
    locale: string;
    accent: string;
    isTts: boolean;
    mediaStatus: 'DRAFT' | 'APPROVED' | 'REJECTED';
  };
}

export interface BatchProgressItem {
  id: string;
  label: string;
  total: number;
  completed: number;
  failed: number;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';
  errorSample?: string;
}

export interface MockTopicTarget {
  id: string;
  title: string;
  slug: string;
  cefrLevel: CefrCode;
  description: string;
}

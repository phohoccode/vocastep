import type { CefrLevel } from '../generated/prisma/enums';

export const fieldLimits = {
  headword: 255,
  meaningVi: 255,
  cefrLevel: 6,
  ipa: 120,
  partOfSpeech: 60,
  definitionEn: 500,
  exampleSentence: 500,
  exampleTranslationVi: 500,
} as const;
export type ContentField = keyof typeof fieldLimits;
export type Candidate = Partial<Record<ContentField, string>>;
export type ValidCandidate = Candidate & {
  headword: string;
  meaningVi: string;
  cefrLevel: CefrLevel;
};
export interface Diagnostic {
  field: string;
  code: string;
  message: string;
  severity: 'ERROR' | 'WARNING';
  stage: 'VALIDATE' | 'COMMIT';
  retryable: boolean;
}
export interface ParsedRow {
  clientRowId: string;
  rowNumber: number;
  candidate: Candidate;
  diagnostics: Diagnostic[];
}
export const diagnostic = (
  field: string,
  code: string,
  message: string,
  severity: Diagnostic['severity'] = 'ERROR',
  stage: Diagnostic['stage'] = 'VALIDATE',
  retryable = false,
): Diagnostic => ({ field, code, message, severity, stage, retryable });

// Conservative collision key: MySQL unicode_ci can also ignore accents/case.
// Database uniqueness and transactional queries remain authoritative.
export const collisionKey = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .trim();

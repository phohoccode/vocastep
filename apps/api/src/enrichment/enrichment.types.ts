export const fields = [
  'headword',
  'ipa',
  'partOfSpeech',
  'definitionEn',
  'meaningVi',
  'exampleSentence',
  'cefrLevel',
] as const;
export type EnrichmentField = (typeof fields)[number];
export const levels = ['PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type Level = (typeof levels)[number];
export const limits: Record<EnrichmentField, number> = {
  headword: 255,
  ipa: 120,
  partOfSpeech: 60,
  definitionEn: 500,
  meaningVi: 255,
  exampleSentence: 500,
  cefrLevel: 6,
};
export interface Rights {
  verification:
    'APPROVED' | 'APPROVED_FOR_LOOKUP' | 'APPROVED_FOR_PERSISTENCE' | 'UNKNOWN';
  display: boolean;
  persist: boolean;
  redistribute: boolean;
  commercial: boolean;
  attribution: string;
  reviewedBy?: string;
  reviewedAt?: string;
  evidenceUrl?: string;
}
export interface Provenance {
  provider: 'SYNTHETIC' | 'MANUAL' | 'FREE_DICTIONARY' | 'OXFORD' | 'CAMBRIDGE';
  dataset: string;
  mode?: 'synthetic' | 'live' | 'manual';
  sourceRef: string;
  fetchedAt: string;
  rights: Rights;
  kind: 'provider_evidence' | 'manual_review' | 'heuristic_unverified';
  evidence: string;
}
export interface Candidate {
  id: string;
  providerSenseId: string;
  values: Partial<Record<EnrichmentField, string>>;
  provenance: Partial<Record<EnrichmentField, Provenance>>;
  unavailable: EnrichmentField[];
  review: 'NEEDS_REVIEW';
}
export interface DictionaryProvider {
  readonly id:
    'SYNTHETIC' | 'MANUAL' | 'FREE_DICTIONARY' | 'OXFORD' | 'CAMBRIDGE';
  readonly rights: Rights;
  readonly dataset?: string;
  lookup(this: void, headword: string, signal: AbortSignal): Promise<unknown>;
}
export const hasControlCharacters = (value: string): boolean =>
  [...value].some(
    (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127,
  );
export const isUrlLike = (value: string): boolean =>
  /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(value);
export const syntheticRights: Rights = {
  verification: 'APPROVED',
  display: true,
  persist: true,
  redistribute: true,
  commercial: false,
  attribution: 'SYNTHETIC_TEST_ONLY',
};

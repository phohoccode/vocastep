import type { MediaType } from '../generated/prisma/client';
import type { ImageCandidate } from '../media-enrichment/wikimedia.provider';

export interface AutoCandidate {
  type: MediaType;
  mediaAssetId?: string;
  candidateId?: string;
  previewUrl: string | null;
  previewPath?: string;
  provider: string;
  locale?: string | null;
  voice?: string | null;
  speakingRate?: number | null;
  source: string | null;
  license: string | null;
  attribution: string | null;
  rightsStatus: string;
  restrictions: string[];
  suggestedTarget: { type: 'SENSE' | 'ENTRY'; id: string };
  reviewStatus: string;
  rank: number;
  reasons: string[];
  upstream?: ImageCandidate;
}
export interface AutoTarget {
  type: MediaType;
  targetId: string;
  entryId: string;
  senseId: string | null;
  headword: string;
  meaningVi: string | null;
  query: string | null;
  revision: string;
  existingMediaId: string | null;
  missing: boolean;
  eligible: boolean;
  reasons: string[];
  candidates: AutoCandidate[];
}

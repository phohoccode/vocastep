import type {
  EnrichmentCandidate,
  EnrichmentLookupResult,
} from '@/lib/admin-enrichment-contracts';

export const SYNTHETIC_RETRIEVED_AT = '2026-10-21T04:00:00.000Z';

/**
 * Standard synthetic offline dictionary candidates for testing and offline development.
 * Never calls external APIs, completely offline and deterministic.
 */
export const SYNTHETIC_CANDIDATES: Record<string, EnrichmentCandidate[]> = {
  bank: [
    {
      candidateId: 'cand-bank-noun-1',
      headword: 'bank',
      normalizedHeadword: 'bank',
      ipa: '/bæŋk/',
      partOfSpeech: 'noun',
      definitionEn:
        'An organization where people and businesses can invest or borrow money, change it to foreign money, etc.',
      meaningVi: null, // English dictionary does not have Vietnamese translation
      exampleSentence: 'She deposited the money in her bank account.',
      exampleTranslationVi: null,
      cefrSuggestion: {
        level: 'A1',
        confidence: 'HIGH',
        evidenceType: 'PROVIDER_EVIDENCE',
        note: 'High-frequency core vocabulary word attested in CEFR standard profiles.',
      },
      provenance: {
        provider: 'SYNTHETIC_OFFLINE',
        providerName: 'Synthetic Offline Dictionary (VocaStep Internal)',
        datasetVersion: 'v1.0-synthetic',
        sourceUrl: 'https://internal.vocastep.local/synthetic/bank-1',
        retrievedAt: SYNTHETIC_RETRIEVED_AT,
        attribution:
          'VocaStep Synthetic Lexicon © 2026. For local testing only.',
        license: 'Internal Test License (Display & Local Review Permitted)',
        licenseStatus: 'APPROVED_TEST_ONLY',
        licenseNotice:
          'Dữ liệu synthetic nội bộ được duyệt cho mục đích kiểm thử UI và offline review.',
      },
    },
    {
      candidateId: 'cand-bank-noun-2',
      headword: 'bank',
      normalizedHeadword: 'bank',
      ipa: '/bæŋk/',
      partOfSpeech: 'noun',
      definitionEn: 'The land along the edge of a river, lake, or sea.',
      meaningVi: null,
      exampleSentence: 'We had a picnic on the river bank.',
      exampleTranslationVi: null,
      cefrSuggestion: {
        level: 'B1',
        confidence: 'MEDIUM',
        evidenceType: 'PROVIDER_EVIDENCE',
        note: 'Secondary geographical sense assigned B1 in corpus studies.',
      },
      provenance: {
        provider: 'SYNTHETIC_OFFLINE',
        providerName: 'Synthetic Offline Dictionary (VocaStep Internal)',
        datasetVersion: 'v1.0-synthetic',
        sourceUrl: 'https://internal.vocastep.local/synthetic/bank-2',
        retrievedAt: SYNTHETIC_RETRIEVED_AT,
        attribution:
          'VocaStep Synthetic Lexicon © 2026. For local testing only.',
        license: 'Internal Test License (Display & Local Review Permitted)',
        licenseStatus: 'APPROVED_TEST_ONLY',
      },
    },
    {
      candidateId: 'cand-bank-verb-1',
      headword: 'bank',
      normalizedHeadword: 'bank',
      ipa: '/bæŋk/',
      partOfSpeech: 'verb',
      definitionEn: 'To keep your money in a particular bank.',
      meaningVi: null,
      exampleSentence: 'I have banked with the same firm for 20 years.',
      exampleTranslationVi: null,
      cefrSuggestion: {
        level: 'B2',
        confidence: 'LOW',
        evidenceType: 'HEURISTIC_UNVERIFIED',
        note: 'Dự đoán bằng phân tích tần suất ngữ cảnh; chưa được xác minh bởi hội đồng khảo thí CEFR.',
      },
      provenance: {
        provider: 'SYNTHETIC_OFFLINE',
        providerName: 'Synthetic Offline Dictionary (VocaStep Internal)',
        datasetVersion: 'v1.0-synthetic',
        retrievedAt: SYNTHETIC_RETRIEVED_AT,
        attribution:
          'VocaStep Synthetic Lexicon © 2026. For local testing only.',
        license: 'Internal Test License',
        licenseStatus: 'APPROVED_TEST_ONLY',
      },
    },
    {
      candidateId: 'cand-bank-unverified-provider',
      headword: 'bank',
      normalizedHeadword: 'bank',
      ipa: '/bæŋk/',
      partOfSpeech: 'noun',
      definitionEn:
        'A financial establishment that accepts deposits and channels money.',
      meaningVi: null,
      exampleSentence: 'The bank approved the loan.',
      exampleTranslationVi: null,
      cefrSuggestion: {
        level: 'A2',
        confidence: 'HEURISTIC',
        evidenceType: 'HEURISTIC_UNVERIFIED',
        note: 'Không có dữ liệu CEFR từ nhà cung cấp nguồn; ước tính sơ bộ.',
      },
      provenance: {
        provider: 'FREE_DICTIONARY',
        providerName: 'Free Dictionary API (Community Scraped)',
        datasetVersion: 'v2-public',
        retrievedAt: SYNTHETIC_RETRIEVED_AT,
        attribution: 'Wiktionary / Free Dictionary API community contributors.',
        license: 'Unclear / CC-BY-SA without commercial guarantee',
        licenseStatus: 'UNVERIFIED_LICENSE',
        licenseNotice:
          'CHẶN ÁP DỤNG: Giấy phép nguồn cộng đồng chưa được phê duyệt cho VocaStep theo quyết định STAGE4_SOURCE_LICENSE_DECISIONS.',
      },
    },
    {
      candidateId: 'cand-bank-restricted-oxford',
      headword: 'bank',
      normalizedHeadword: 'bank',
      ipa: '/bæŋk/',
      partOfSpeech: 'noun',
      definitionEn:
        'A building where people keep their money, or an institution.',
      meaningVi: null,
      exampleSentence: 'He walked into the bank on the corner.',
      exampleTranslationVi: null,
      cefrSuggestion: {
        level: 'A1',
        confidence: 'HIGH',
        evidenceType: 'PROVIDER_EVIDENCE',
        note: 'Oxford 3000 / CEFR A1 verified alignment.',
      },
      provenance: {
        provider: 'OXFORD_DICTIONARY',
        providerName: 'Oxford Dictionaries API (Simulated)',
        retrievedAt: SYNTHETIC_RETRIEVED_AT,
        attribution: 'Oxford University Press.',
        license: 'Enterprise Commercial License Required',
        licenseStatus: 'RESTRICTED_LICENSE',
        licenseNotice:
          'CHẶN ÁP DỤNG: Cần ký thỏa thuận phân phối dữ liệu thương mại trước khi áp dụng vào nội dung xuất bản.',
      },
    },
  ],
  apple: [
    {
      candidateId: 'cand-apple-noun-1',
      headword: 'apple',
      normalizedHeadword: 'apple',
      ipa: '/ˈæp.əl/',
      partOfSpeech: 'noun',
      definitionEn:
        'A round fruit with firm, white flesh and green, red, or yellow skin.',
      meaningVi: 'quả táo', // In synthetic sample we provide a known Vietnamese translation
      exampleSentence: 'She peeled an apple and cut it into slices.',
      exampleTranslationVi: 'Cô ấy gọt một quả táo và cắt thành từng lát.',
      cefrSuggestion: {
        level: 'A1',
        confidence: 'HIGH',
        evidenceType: 'PROVIDER_EVIDENCE',
        note: 'Standard CEFR A1 core noun.',
      },
      provenance: {
        provider: 'SYNTHETIC_OFFLINE',
        providerName: 'Synthetic Offline Dictionary (VocaStep Internal)',
        datasetVersion: 'v1.0-synthetic',
        sourceUrl: 'https://internal.vocastep.local/synthetic/apple-1',
        retrievedAt: SYNTHETIC_RETRIEVED_AT,
        attribution:
          'VocaStep Synthetic Lexicon © 2026. For local testing only.',
        license: 'Internal Test License',
        licenseStatus: 'APPROVED_TEST_ONLY',
      },
    },
  ],
  serendipity: [
    {
      candidateId: 'cand-serendipity-noun-1',
      headword: 'serendipity',
      normalizedHeadword: 'serendipity',
      ipa: '/ˌser.ənˈdɪp.ə.ti/',
      partOfSpeech: 'noun',
      definitionEn:
        'The occurrence and development of events by chance in a happy or beneficial way.',
      meaningVi: null,
      exampleSentence:
        'A fortunate stroke of serendipity brought the two collaborators together.',
      exampleTranslationVi: null,
      cefrSuggestion: {
        level: 'C2',
        confidence: 'MEDIUM',
        evidenceType: 'PROVIDER_EVIDENCE',
        note: 'Advanced abstract vocabulary word assigned to C2 level.',
      },
      provenance: {
        provider: 'SYNTHETIC_OFFLINE',
        providerName: 'Synthetic Offline Dictionary (VocaStep Internal)',
        datasetVersion: 'v1.0-synthetic',
        retrievedAt: SYNTHETIC_RETRIEVED_AT,
        attribution:
          'VocaStep Synthetic Lexicon © 2026. For local testing only.',
        license: 'Internal Test License',
        licenseStatus: 'APPROVED_TEST_ONLY',
      },
    },
  ],
  ephemeral: [
    {
      candidateId: 'cand-ephemeral-adj-1',
      headword: 'ephemeral',
      normalizedHeadword: 'ephemeral',
      ipa: null, // Missing IPA test case
      partOfSpeech: 'adjective',
      definitionEn: 'Lasting for only a short time.',
      meaningVi: null,
      exampleSentence: null, // Missing example test case
      exampleTranslationVi: null,
      cefrSuggestion: {
        level: 'UNKNOWN',
        confidence: 'LOW',
        evidenceType: 'HEURISTIC_UNVERIFIED',
        note: 'Không có đánh giá CEFR trong tập mẫu; chưa xác định.',
      },
      provenance: {
        provider: 'SYNTHETIC_OFFLINE',
        providerName: 'Synthetic Offline Dictionary (VocaStep Internal)',
        datasetVersion: 'v1.0-synthetic',
        retrievedAt: SYNTHETIC_RETRIEVED_AT,
        attribution: 'VocaStep Synthetic Lexicon © 2026.',
        license: 'Internal Test License',
        licenseStatus: 'APPROVED_TEST_ONLY',
      },
    },
  ],
};

/**
 * Creates a synthetic lookup result for a given query
 */
export function getSyntheticLookupResult(
  query: string,
  targetEntryId?: string,
  targetSenseId?: string,
): EnrichmentLookupResult {
  const normalized = query.trim().toLowerCase();
  const candidates =
    SYNTHETIC_CANDIDATES[normalized] ??
    (normalized.includes('fixture') ? SYNTHETIC_CANDIDATES.bank : []);

  return {
    query,
    targetEntryId,
    targetSenseId,
    candidates,
    totalMatches: candidates.length,
    retrievedAt: SYNTHETIC_RETRIEVED_AT,
    sourcePolicyNotice:
      'Chế độ tra cứu Synthetic Offline phục vụ kiểm thử và review nội bộ. Không thực hiện cuộc gọi mạng tới nhà cung cấp thương mại.',
  };
}

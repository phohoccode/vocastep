import { expect, test } from '@playwright/test';
import {
  isEnrichmentCandidate,
  isBackendCandidate,
  isBackendSuggestionView,
  isBackendDecisionResult,
  isExtendedCefr,
  isCefrEvidenceType,
  isLicenseStatus,
  normalizeBackendCandidate,
  isEnrichmentFeatureEnabled,
  type EnrichmentCandidate,
  type BackendCandidate,
  type BackendSuggestionView,
  type BackendDecisionResult,
} from '../src/lib/admin-enrichment-contracts';
import { SYNTHETIC_CANDIDATES } from './fixtures/synthetic-fixtures';
import type { AdminEntry, AdminSense } from '../src/lib/admin-types';
import {
  isEnrichmentSuggestionDetail,
  isEnrichmentDecisionResult,
} from '../src/lib/admin-types';

test.describe('Enrichment Core — Contracts, Validation & License Policies', () => {
  test('validates extended CEFR levels including UNKNOWN and all 7 CEFR codes', () => {
    const validLevels = [
      'PRE_A1',
      'A1',
      'A2',
      'B1',
      'B2',
      'C1',
      'C2',
      'UNKNOWN',
    ];
    for (const lvl of validLevels) {
      expect(isExtendedCefr(lvl)).toBe(true);
    }
    expect(isExtendedCefr('B3')).toBe(false);
    expect(isExtendedCefr('')).toBe(false);
    expect(isExtendedCefr(null)).toBe(false);
  });

  test('validates CEFR evidence types distinguishing provider vs manual vs heuristic', () => {
    expect(isCefrEvidenceType('PROVIDER_EVIDENCE')).toBe(true);
    expect(isCefrEvidenceType('MANUAL_REVIEW')).toBe(true);
    expect(isCefrEvidenceType('HEURISTIC_UNVERIFIED')).toBe(true);
    expect(isCefrEvidenceType('AUTOMATIC')).toBe(false);
  });

  test('validates license statuses distinguishing approved from unverified/restricted/rejected', () => {
    expect(isLicenseStatus('APPROVED_TEST_ONLY')).toBe(true);
    expect(isLicenseStatus('APPROVED')).toBe(true);
    expect(isLicenseStatus('UNVERIFIED_LICENSE')).toBe(true);
    expect(isLicenseStatus('RESTRICTED_LICENSE')).toBe(true);
    expect(isLicenseStatus('REJECTED_LICENSE')).toBe(true);
    expect(isLicenseStatus('PUBLIC_DOMAIN_UNCHECKED')).toBe(false);
  });

  test('synthetic candidate fixture validates multi-sense, multi-POS word "bank"', () => {
    const bankCandidates = SYNTHETIC_CANDIDATES['bank'];
    expect(bankCandidates).toBeDefined();
    expect(bankCandidates.length).toBeGreaterThanOrEqual(4);

    // Senses differentiation
    const nounFinancial = bankCandidates.find(
      (c) => c.candidateId === 'cand-bank-noun-1',
    );
    const nounRiver = bankCandidates.find(
      (c) => c.candidateId === 'cand-bank-noun-2',
    );
    const verbBank = bankCandidates.find(
      (c) => c.candidateId === 'cand-bank-verb-1',
    );
    const unverifiedCandidate = bankCandidates.find(
      (c) => c.candidateId === 'cand-bank-unverified-provider',
    );

    expect(nounFinancial).toBeDefined();
    expect(nounFinancial?.partOfSpeech).toBe('noun');
    expect(nounFinancial?.cefrSuggestion.level).toBe('A1');
    expect(nounFinancial?.cefrSuggestion.evidenceType).toBe(
      'PROVIDER_EVIDENCE',
    );
    expect(nounFinancial?.provenance.licenseStatus).toBe('APPROVED_TEST_ONLY');

    expect(nounRiver).toBeDefined();
    expect(nounRiver?.partOfSpeech).toBe('noun');
    expect(nounRiver?.cefrSuggestion.level).toBe('B1');

    expect(verbBank).toBeDefined();
    expect(verbBank?.partOfSpeech).toBe('verb');
    expect(verbBank?.cefrSuggestion.evidenceType).toBe('HEURISTIC_UNVERIFIED');

    // License gate: Free Dictionary must be marked UNVERIFIED_LICENSE
    expect(unverifiedCandidate).toBeDefined();
    expect(unverifiedCandidate?.provenance.licenseStatus).toBe(
      'UNVERIFIED_LICENSE',
    );
  });

  test('missing fields test case: ephemeral has null IPA, null example, and UNKNOWN CEFR', () => {
    const ephemeralCandidates = SYNTHETIC_CANDIDATES['ephemeral'];
    expect(ephemeralCandidates).toBeDefined();
    const candidate = ephemeralCandidates[0];

    expect(candidate.ipa).toBeNull();
    expect(candidate.exampleSentence).toBeNull();
    expect(candidate.meaningVi).toBeNull();
    expect(candidate.cefrSuggestion.level).toBe('UNKNOWN');
    expect(candidate.cefrSuggestion.evidenceType).toBe('HEURISTIC_UNVERIFIED');
    expect(isEnrichmentCandidate(candidate)).toBe(true);
  });

  test('isBackendCandidate and isBackendSuggestionView validate Stage 4 backend contract', () => {
    const backendCandidate: BackendCandidate = {
      id: 'sense-1',
      providerSenseId: 'sense-1',
      values: {
        headword: 'bank',
        partOfSpeech: 'noun',
        definitionEn: 'Financial institution',
        cefrLevel: 'A1',
      },
      provenance: {
        definitionEn: {
          provider: 'SYNTHETIC',
          dataset: 'vocastep-authored-fixtures-v1',
          sourceRef: 'fixture:sense-1:definitionEn',
          fetchedAt: '2026-10-21T00:00:00.000Z',
          rights: {
            verification: 'APPROVED',
            display: true,
            persist: true,
            redistribute: true,
            commercial: false,
            attribution: 'SYNTHETIC_TEST_ONLY',
          },
          kind: 'provider_evidence',
          evidence: 'Authored fixture',
        },
      },
      unavailable: ['ipa', 'meaningVi'],
      review: 'NEEDS_REVIEW',
    };

    expect(isBackendCandidate(backendCandidate)).toBe(true);

    const suggestionView: BackendSuggestionView = {
      id: 'prop-123',
      provider: 'SYNTHETIC',
      mode: 'SYNTHETIC_TEST_ONLY',
      target: {
        topicId: 'topic-1',
        entryId: 'entry-1',
        senseId: 'sense-1',
      },
      targetHash: 'a'.repeat(64),
      revision: 1,
      status: 'CANDIDATES_AVAILABLE',
      expired: false,
      failureCode: null,
      candidates: [backendCandidate],
      expiresAt: '2026-10-28T00:00:00.000Z',
      decisions: [],
    };

    expect(isBackendSuggestionView(suggestionView)).toBe(true);
  });

  test('normalizeBackendCandidate accurately projects backend candidate to UI model', () => {
    const backendCandidate: BackendCandidate = {
      id: 'sense-apple-1',
      providerSenseId: 'sense-apple-1',
      values: {
        headword: 'apple',
        partOfSpeech: 'noun',
        definitionEn: 'A round fruit',
        ipa: '/ˈæp.əl/',
        cefrLevel: 'A1',
      },
      provenance: {
        definitionEn: {
          provider: 'SYNTHETIC',
          dataset: 'vocastep-authored-fixtures-v1',
          sourceRef: 'fixture:apple:1',
          fetchedAt: '2026-10-21T00:00:00.000Z',
          rights: {
            verification: 'APPROVED',
            display: true,
            persist: true,
            redistribute: true,
            commercial: false,
            attribution: 'SYNTHETIC_TEST_ONLY',
          },
          kind: 'provider_evidence',
          evidence: 'Standard CEFR A1 fruit',
        },
      },
      unavailable: ['meaningVi', 'exampleSentence'],
      review: 'NEEDS_REVIEW',
    };

    const uiCandidate = normalizeBackendCandidate(backendCandidate, 'apple');

    expect(uiCandidate.candidateId).toBe('sense-apple-1');
    expect(uiCandidate.headword).toBe('apple');
    expect(uiCandidate.ipa).toBe('/ˈæp.əl/');
    expect(uiCandidate.partOfSpeech).toBe('noun');
    expect(uiCandidate.definitionEn).toBe('A round fruit');
    expect(uiCandidate.meaningVi).toBeNull(); // Missing in English source
    expect(uiCandidate.cefrSuggestion.level).toBe('A1');
    expect(uiCandidate.provenance.licenseStatus).toBe('APPROVED_TEST_ONLY');
    expect(isEnrichmentCandidate(uiCandidate)).toBe(true);
  });

  test('isBackendDecisionResult validates 200 decision output', () => {
    const decisionResult: BackendDecisionResult = {
      suggestionId: 'prop-123',
      status: 'ACCEPTED',
      revision: 2,
      entryId: 'entry-1',
      senseId: 'sense-1',
      appliedFields: ['definitionEn', 'ipa'],
      mode: 'SYNTHETIC_TEST_ONLY',
    };

    expect(isBackendDecisionResult(decisionResult)).toBe(true);
    expect(
      isBackendDecisionResult({ ...decisionResult, status: 'INVALID' }),
    ).toBe(false);
  });

  test('feature flag helper checks environment and test context', () => {
    // In test runner process.env.NODE_ENV is 'test', so it returns true
    expect(isEnrichmentFeatureEnabled()).toBe(true);
  });

  test('target sense isolation: ensures distinct senses receive distinct candidates without cross-contamination', () => {
    const entry: AdminEntry = {
      id: 'entry-bank',
      headword: 'bank',
      normalizedHeadword: 'bank',
      status: 'DRAFT',
      ipa: '/bæŋk/',
      pronunciationAudioId: null,
      senses: [
        {
          id: 'sense-financial',
          entryId: 'entry-bank',
          meaningVi: 'ngân hàng',
          cefrLevel: 'A1',
          status: 'DRAFT',
          definitionEn: 'A financial institution',
          partOfSpeech: 'noun',
          exampleSentence: null,
          exampleTranslationVi: null,
          imageMediaId: null,
          createdAt: '2026-10-21T00:00:00.000Z',
          updatedAt: '2026-10-21T00:00:00.000Z',
        },
        {
          id: 'sense-river',
          entryId: 'entry-bank',
          meaningVi: 'bờ sông',
          cefrLevel: 'B1',
          status: 'DRAFT',
          definitionEn: 'River edge',
          partOfSpeech: 'noun',
          exampleSentence: null,
          exampleTranslationVi: null,
          imageMediaId: null,
          createdAt: '2026-10-21T00:00:00.000Z',
          updatedAt: '2026-10-21T00:00:00.000Z',
        },
      ],
      createdAt: '2026-10-21T00:00:00.000Z',
      updatedAt: '2026-10-21T00:00:00.000Z',
    };

    const candidates = SYNTHETIC_CANDIDATES['bank'];
    const financialCandidate = candidates.find(
      (c) => c.candidateId === 'cand-bank-noun-1',
    )!;
    const riverCandidate = candidates.find(
      (c) => c.candidateId === 'cand-bank-noun-2',
    )!;

    // Verify sense isolation
    expect(financialCandidate.definitionEn).toContain('invest or borrow money');
    expect(riverCandidate.definitionEn).toContain('edge of a river');
    expect(financialCandidate.cefrSuggestion.level).toBe('A1');
    expect(riverCandidate.cefrSuggestion.level).toBe('B1');

    // Matching sense 1
    expect(entry.senses![0].id).toBe('sense-financial');
    expect(entry.senses![0].cefrLevel).toBe(
      financialCandidate.cefrSuggestion.level,
    );

    // Matching sense 2
    expect(entry.senses![1].id).toBe('sense-river');
    expect(entry.senses![1].cefrLevel).toBe(
      riverCandidate.cefrSuggestion.level,
    );
  });

  test('license gate: blocks apply for UNVERIFIED_LICENSE and RESTRICTED_LICENSE providers', () => {
    const candidates = SYNTHETIC_CANDIDATES['bank'];

    const isApplyAllowed = (cand: EnrichmentCandidate) =>
      cand.provenance.licenseStatus === 'APPROVED' ||
      cand.provenance.licenseStatus === 'APPROVED_TEST_ONLY';

    const approvedCand = candidates.find(
      (c) => c.candidateId === 'cand-bank-noun-1',
    )!;
    const unverifiedCand = candidates.find(
      (c) => c.candidateId === 'cand-bank-unverified-provider',
    )!;
    const restrictedCand = candidates.find(
      (c) => c.candidateId === 'cand-bank-restricted-oxford',
    )!;

    expect(isApplyAllowed(approvedCand)).toBe(true);
    expect(isApplyAllowed(unverifiedCand)).toBe(false);
    expect(isApplyAllowed(restrictedCand)).toBe(false);

    expect(unverifiedCand.provenance.licenseNotice).toContain('CHẶN ÁP DỤNG');
    expect(restrictedCand.provenance.licenseNotice).toContain('CHẶN ÁP DỤNG');
  });

  test('overwrite detection: accurately flags non-empty fields when new value differs', () => {
    const checkOverwrite = (
      current: string | null | undefined,
      proposed: string | null | undefined,
    ) =>
      Boolean(
        current &&
        current.trim() &&
        proposed &&
        current.trim() !== proposed.trim(),
      );

    // 1. Existing value differs -> Overwrite!
    expect(checkOverwrite('apple', 'apples')).toBe(true);
    expect(checkOverwrite('/ˈæp.əl/', '/æpəl/')).toBe(true);

    // 2. Existing value is identical -> No overwrite
    expect(checkOverwrite('apple', 'apple')).toBe(false);

    // 3. Existing value is null or empty -> No overwrite (filling in empty field)
    expect(checkOverwrite(null, 'apple')).toBe(false);
    expect(checkOverwrite('', 'apple')).toBe(false);
    expect(checkOverwrite(undefined, 'apple')).toBe(false);
  });

  test('publication gate: prevents direct enrichment updates on PUBLISHED entries or senses', () => {
    const draftEntry: AdminEntry = {
      id: 'entry-draft',
      headword: 'test',
      normalizedHeadword: 'test',
      status: 'DRAFT',
      ipa: null,
      pronunciationAudioId: null,
      createdAt: '2026-10-21T00:00:00.000Z',
      updatedAt: '2026-10-21T00:00:00.000Z',
    };

    const publishedEntry: AdminEntry = {
      ...draftEntry,
      id: 'entry-published',
      status: 'PUBLISHED',
    };

    const canDirectlyApply = (entry: AdminEntry, sense?: AdminSense) =>
      entry.status === 'DRAFT' && (!sense || sense.status === 'DRAFT');

    expect(canDirectlyApply(draftEntry)).toBe(true);
    expect(canDirectlyApply(publishedEntry)).toBe(false);
  });

  test('S7A-09 regression: isEnrichmentSuggestionDetail accepts real backend API shape with nested target and without ownerId/createdAt', () => {
    // Exact response shape from backend GET /admin/enrichments/:id (enrichment.service.ts:349-383)
    const backendResponse = {
      id: 'sug-test-12345',
      provider: 'MANUAL',
      mode: 'MANUAL',
      providerId: 'manual',
      licenseStatus: 'APPROVED_TEST_ONLY',
      applyAllowed: true,
      transient: false,
      target: {
        topicId: 'top-123',
        entryId: 'ent-456',
        senseId: 'sen-789',
      },
      targetHash: 'hash-abc-123',
      revision: 0,
      status: 'CANDIDATES_AVAILABLE',
      expired: false,
      failureCode: null,
      candidates: [
        {
          id: 'manual',
          providerSenseId: 'manual',
          values: {
            definitionEn: 'A manual definition.',
            ipa: '/mæn.ju.əl/',
          },
          provenance: {
            definitionEn: {
              sourceRef: 'manual-input',
              fetchedAt: '2026-10-22T00:00:00.000Z',
            },
          },
          unavailable: [],
          review: 'NEEDS_REVIEW',
        },
      ],
      expiresAt: null,
      decisions: [],
      comparison: null,
    };

    expect(isEnrichmentSuggestionDetail(backendResponse)).toBe(true);

    // Rejects missing id, target or revision
    expect(
      isEnrichmentSuggestionDetail({ ...backendResponse, id: undefined }),
    ).toBe(false);
    expect(
      isEnrichmentSuggestionDetail({ ...backendResponse, target: null }),
    ).toBe(false);
    expect(
      isEnrichmentSuggestionDetail({ ...backendResponse, revision: '0' }),
    ).toBe(false);
  });

  test('S7A-09 regression: isEnrichmentDecisionResult accepts real backend decide result', () => {
    // Exact response shape from backend POST /admin/enrichments/:id/decide (enrichment.service.ts:640-653)
    const backendDecideResult = {
      suggestionId: 'sug-test-12345',
      status: 'REJECTED',
      revision: 1,
      entryId: 'ent-456',
      senseId: null,
      appliedFields: [],
      mode: 'MANUAL',
    };

    expect(isEnrichmentDecisionResult(backendDecideResult)).toBe(true);

    const backendAcceptResult = {
      suggestionId: 'sug-test-12345',
      status: 'ACCEPTED',
      revision: 1,
      entryId: 'ent-456',
      senseId: 'sen-789',
      appliedFields: ['definitionEn'],
      mode: 'MANUAL',
    };

    expect(isEnrichmentDecisionResult(backendAcceptResult)).toBe(true);

    // Rejects invalid decide shapes
    expect(
      isEnrichmentDecisionResult({ status: 'REJECTED', revision: 1 }),
    ).toBe(false);
    expect(
      isEnrichmentDecisionResult({
        suggestionId: 'sug-1',
        status: 123,
        revision: 1,
      }),
    ).toBe(false);
  });
});

import { expect, test } from '@playwright/test';
import {
  normalizeCapabilities,
  sanitizeHtmlToPlainText,
  normalizeBackendCandidate,
  type BackendCandidate,
} from '../src/lib/admin-enrichment-contracts';
import {
  getProviderErrorGuidance,
  adminEnrichmentApi,
} from '../src/lib/admin-enrichment-api';

test.describe('Enrichment Live Providers — Capabilities, Non-Fallback & Security', () => {
  test('1. Normalizes dictionary capabilities distinguishing 3 independent concepts: configured, lookupAllowed, applyAllowed', () => {
    const caps = normalizeCapabilities(null);
    expect(caps.providers.length).toBe(4);

    const synthetic = caps.providers.find((p) => p.id === 'SYNTHETIC');
    const free = caps.providers.find((p) => p.id === 'FREE_DICTIONARY');
    const oxford = caps.providers.find((p) => p.id === 'OXFORD');
    const cambridge = caps.providers.find((p) => p.id === 'CAMBRIDGE');

    expect(synthetic).toBeDefined();
    expect(synthetic?.configured).toBe(true);
    expect(synthetic?.lookupAllowed).toBe(true);
    expect(synthetic?.applyAllowed).toBe(true);
    expect(synthetic?.mode).toBe('SYNTHETIC_TEST_ONLY');

    // Free Dictionary: Configured (no key needed), lookup allowed, but apply blocked (Wiktionary license)
    expect(free).toBeDefined();
    expect(free?.configured).toBe(true);
    expect(free?.lookupAllowed).toBe(true);
    expect(free?.applyAllowed).toBe(false);
    expect(free?.mode).toBe('LIVE');
    expect(free?.reasonCode).toBe('LICENSE_NOT_APPROVED');

    // Oxford: Not configured (missing credentials), lookup blocked, apply blocked
    expect(oxford).toBeDefined();
    expect(oxford?.configured).toBe(false);
    expect(oxford?.lookupAllowed).toBe(false);
    expect(oxford?.applyAllowed).toBe(false);
    expect(oxford?.mode).toBe('LIVE');
    expect(oxford?.requiredEnvVarNames).toEqual(
      expect.arrayContaining(['OXFORD_APP_ID', 'OXFORD_APP_KEY']),
    );

    // Cambridge: Not configured (missing key), lookup blocked, apply blocked
    expect(cambridge).toBeDefined();
    expect(cambridge?.configured).toBe(false);
    expect(cambridge?.lookupAllowed).toBe(false);
    expect(cambridge?.applyAllowed).toBe(false);
    expect(cambridge?.mode).toBe('LIVE');
    expect(cambridge?.requiredEnvVarNames).toEqual(
      expect.arrayContaining(['CAMBRIDGE_API_KEY']),
    );
  });

  test('2. Resilient backward compatibility with 04A backend capabilities format', () => {
    const raw04A = {
      enabled: true,
      mode: 'SYNTHETIC_TEST_ONLY',
      fields: ['headword', 'definitionEn', 'meaningVi'],
      providers: [
        { id: 'SYNTHETIC', approved: true, reason: 'MOCK_ONLY' },
        {
          id: 'FREE_DICTIONARY',
          approved: false,
          reason: 'PROVIDER_NOT_APPROVED',
        },
        { id: 'OXFORD', approved: false, reason: 'PROVIDER_NOT_APPROVED' },
        { id: 'CAMBRIDGE', approved: false, reason: 'PROVIDER_NOT_APPROVED' },
      ],
    };

    const caps = normalizeCapabilities(raw04A);
    const free = caps.providers.find((p) => p.id === 'FREE_DICTIONARY');
    const oxford = caps.providers.find((p) => p.id === 'OXFORD');

    expect(free?.lookupAllowed).toBe(false);
    expect(free?.reasonCode).toBe('PROVIDER_NOT_APPROVED');
    expect(oxford?.lookupAllowed).toBe(false);
    expect(oxford?.reasonCode).toBe('PROVIDER_NOT_APPROVED');
  });

  test('3. Generates human-friendly, non-sensitive error guidance without revealing secrets', () => {
    // Oxford missing credentials
    const oxfordGuidance = getProviderErrorGuidance(
      'MISSING_CREDENTIALS',
      'OXFORD',
    );
    expect(oxfordGuidance.title).toBe('Chưa cấu hình API Credentials');
    expect(oxfordGuidance.message).toContain('OXFORD_APP_ID');
    expect(oxfordGuidance.message).toContain('OXFORD_APP_KEY');
    expect(oxfordGuidance.isRetryable).toBe(false);

    // Cambridge missing credentials
    const cambridgeGuidance = getProviderErrorGuidance(
      'MISSING_CREDENTIALS',
      'CAMBRIDGE',
    );
    expect(cambridgeGuidance.message).toContain('CAMBRIDGE_API_KEY');
    expect(cambridgeGuidance.isRetryable).toBe(false);

    // License restricted
    const licenseGuidance = getProviderErrorGuidance(
      'LICENSE_NOT_APPROVED',
      'FREE_DICTIONARY',
    );
    expect(licenseGuidance.title).toBe('Giấy phép chưa được phê duyệt');
    expect(licenseGuidance.actionHint).toContain(
      'STAGE4_SOURCE_LICENSE_DECISIONS',
    );
    expect(licenseGuidance.isRetryable).toBe(false);

    // Rate limit 429 is retryable
    const rateLimitGuidance = getProviderErrorGuidance(
      'RATE_LIMITED',
      'FREE_DICTIONARY',
    );
    expect(rateLimitGuidance.title).toContain('429');
    expect(rateLimitGuidance.isRetryable).toBe(true);

    // Upstream unavailable is retryable
    const upstreamGuidance = getProviderErrorGuidance(
      'UPSTREAM_UNAVAILABLE',
      'OXFORD',
    );
    expect(upstreamGuidance.isRetryable).toBe(true);

    // Feature disabled
    const disabledGuidance = getProviderErrorGuidance(
      'FEATURE_DISABLED',
      'OXFORD',
    );
    expect(disabledGuidance.actionHint).toContain('ENRICHMENT_ENABLED=true');
    expect(disabledGuidance.isRetryable).toBe(false);

    // Live lookup disabled
    const liveDisabledGuidance = getProviderErrorGuidance(
      'LIVE_LOOKUP_DISABLED',
      'CAMBRIDGE',
    );
    expect(liveDisabledGuidance.title).toBe(
      'Tra cứu trực tiếp qua mạng đang tắt',
    );
  });

  test('4. Sanitizes HTML/markup against XSS and decodes safe plain text', () => {
    // Script tag injection
    const xss1 = "<script>alert('xss')</script>A financial institution";
    expect(sanitizeHtmlToPlainText(xss1)).toBe('A financial institution');

    // Onerror image injection
    const xss2 = '<img src="x" onerror="stealCookie()" />Money deposited';
    expect(sanitizeHtmlToPlainText(xss2)).toBe('Money deposited');

    // Cambridge markup styling tags
    const cambridgeMarkup =
      '<span class="def-block"><span class="def">An organization where people and businesses can invest or borrow money.</span></span>';
    expect(sanitizeHtmlToPlainText(cambridgeMarkup)).toBe(
      'An organization where people and businesses can invest or borrow money.',
    );

    // HTML entities
    const entities = 'AT&amp;T &lt;corp&gt; &quot;quote&#39;s&quot; &nbsp;';
    expect(sanitizeHtmlToPlainText(entities)).toBe("AT&T <corp> \"quote's\"");

    // Null and undefined safety
    expect(sanitizeHtmlToPlainText(null)).toBe('');
    expect(sanitizeHtmlToPlainText(undefined)).toBe('');
    expect(sanitizeHtmlToPlainText('')).toBe('');
  });

  test('5. Mandatory test case: Free Dictionary response without Vietnamese meaning or CEFR preserves missing indicators', () => {
    const rawCandidate: BackendCandidate = {
      id: 'free-dict-bank-1',
      providerSenseId: 'sense-fd-1',
      values: {
        headword: 'bank',
        ipa: '/bæŋk/',
        partOfSpeech: 'noun',
        definitionEn:
          'A financial institution where customers deposit and withdraw funds.',
        // meaningVi is absent upstream
        meaningVi: undefined,
        // cefrLevel is absent upstream
        cefrLevel: undefined,
        exampleSentence: 'I went to the bank to deposit my paycheck.',
      },
      provenance: {
        definitionEn: {
          provider: 'FREE_DICTIONARY',
          dataset: 'wiktionary-2024',
          sourceRef: 'https://api.dictionaryapi.dev/api/v2/entries/en/bank',
          fetchedAt: '2026-10-21T08:00:00Z',
          rights: {
            verification: 'UNVERIFIED',
            display: true,
            persist: false,
            redistribute: false,
            commercial: false,
            attribution: 'Free Dictionary API / Wiktionary CC-BY-SA',
          },
          kind: 'provider_evidence',
          evidence: 'Free Dictionary API entry lookup',
        },
      },
      unavailable: ['meaningVi', 'cefrLevel'],
      review: 'NEEDS_REVIEW',
    };

    const candidate = normalizeBackendCandidate(rawCandidate, 'bank');

    // Asserts that no fake Vietnamese translation is created
    expect(candidate.meaningVi).toBeNull();

    // Asserts that no fake CEFR is created
    expect(candidate.cefrSuggestion.level).toBe('UNKNOWN');
    expect(candidate.cefrSuggestion.note).toBe('Chưa có thông tin CEFR');

    // Asserts live provenance flag
    expect(candidate.isLive).toBe(true);
    expect(candidate.provenance.provider).toBe('FREE_DICTIONARY');

    // License is unverified for direct application
    expect(candidate.provenance.licenseStatus).toBe('UNVERIFIED_LICENSE');
    expect(candidate.provenance.licenseNotice).toContain('CHẶN ÁP DỤNG');
  });

  test('6. Candidate normalization marks synthetic candidates as isLive: false and approved test license', () => {
    const rawSynthetic: BackendCandidate = {
      id: 'synth-bank-1',
      providerSenseId: 'sense-synth-1',
      values: {
        headword: 'bank',
        ipa: '/bæŋk/',
        partOfSpeech: 'noun',
        definitionEn: 'An institution for receiving and lending money.',
        meaningVi: 'ngân hàng',
        cefrLevel: 'A1',
      },
      provenance: {
        definitionEn: {
          provider: 'SYNTHETIC',
          dataset: 'synthetic-v1',
          sourceRef: 'vocastep://synthetic/bank',
          fetchedAt: '2026-10-21T08:00:00Z',
          rights: {
            verification: 'APPROVED',
            display: true,
            persist: true,
            redistribute: true,
            commercial: true,
            attribution: 'VocaStep Internal Synthetic Lexicon',
          },
          kind: 'provider_evidence',
          evidence: 'Internal synthetic dictionary',
        },
      },
      unavailable: [],
      review: 'NEEDS_REVIEW',
    };

    const candidate = normalizeBackendCandidate(rawSynthetic, 'bank');
    expect(candidate.isLive).toBe(false);
    expect(candidate.provenance.isLive).toBe(false);
    expect(candidate.provenance.licenseStatus).toBe('APPROVED_TEST_ONLY');
  });

  test('7. Strict non-fallback: Calling lookup for a live provider never masks errors with synthetic data', async () => {
    // If we call lookup for a live provider with an invalid host or missing endpoint,
    // the API client must rethrow and never fall back to synthetic
    await expect(
      adminEnrichmentApi.lookup('invalid-token', {
        headword: 'bank',
        entryId: 'entry-1',
        provider: 'OXFORD',
      }),
    ).rejects.toThrow();

    await expect(
      adminEnrichmentApi.lookup('invalid-token', {
        headword: 'bank',
        entryId: 'entry-1',
        provider: 'FREE_DICTIONARY',
      }),
    ).rejects.toThrow();
  });

  test('8. 404 NOT_FOUND Guidance clearly distinguishes domain resource not found from NO_MATCH', () => {
    // Domain 404: Topic, Entry, or Sense does not exist or are not associated
    const notFoundGuidance = getProviderErrorGuidance(
      'NOT_FOUND',
      'FREE_DICTIONARY',
      'Resource not found',
    );
    expect(notFoundGuidance.title).toBe(
      'Mục tiêu tra cứu không tìm thấy (404 Not Found)',
    );
    expect(notFoundGuidance.message).toContain(
      'chưa được liên kết với chủ đề',
    );
    expect(notFoundGuidance.isRetryable).toBe(false);

    // Dictionary NO_MATCH: Headword does not exist in upstream provider (returns 200 with empty candidates)
    const noMatchGuidance = getProviderErrorGuidance(
      'NO_MATCH',
      'FREE_DICTIONARY',
    );
    expect(noMatchGuidance.title).toBe('Không tìm thấy dữ liệu phù hợp');
    expect(noMatchGuidance.message).toContain(
      'không có mục từ phù hợp cho từ khóa tìm kiếm',
    );
    expect(noMatchGuidance.isRetryable).toBe(false);

    // Route / Endpoint 404
    const routeNotFoundGuidance = getProviderErrorGuidance(
      'ROUTE_NOT_FOUND',
      'FREE_DICTIONARY',
    );
    expect(routeNotFoundGuidance.title).toBe('Không tìm thấy API endpoint');
    expect(routeNotFoundGuidance.message).toContain('cấu hình proxy Next.js');
    expect(routeNotFoundGuidance.isRetryable).toBe(false);
  });

  test('9. Next.js config includes rewrites rule proxying /api/v1/:path* to backend', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('node:fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('node:path');
    const content = fs.readFileSync(
      path.resolve(__dirname, '../next.config.ts'),
      'utf8',
    );
    expect(content).toContain('async rewrites()');
    expect(content).toContain("source: '/api/v1/:path*'");
    expect(content).toContain(':path*');
  });

  test('10. Decoupled Topic Context: Allows dictionary lookup without topicId for read-only preview', async () => {
    const originalFetch = global.fetch;
    try {
      global.fetch = async (input, init) => {
        const body = JSON.parse((init?.body as string) || '{}');
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: {
              id: 'sug-mock-123',
              provider: body.provider || 'FREE_DICTIONARY',
              mode: 'LIVE',
              target: {
                topicId: body.target.topicId ?? null,
                entryId: body.target.entryId,
                senseId: body.target.senseId ?? null,
              },
              targetHash: 'a'.repeat(64),
              revision: 1,
              status: 'CANDIDATES_AVAILABLE',
              expired: false,
              failureCode: null,
              expiresAt: '2026-10-28T00:00:00.000Z',
              decisions: [],
              candidates: [
                {
                  id: 'cand-1',
                  providerSenseId: 'sense-cand-1',
                  values: {
                    headword: 'bank',
                    partOfSpeech: 'noun',
                    definitionEn: 'Financial institution',
                    meaningVi: 'Ngân hàng',
                    cefrLevel: 'A1',
                  },
                  provenance: {
                    definitionEn: {
                      provider: 'FREE_DICTIONARY',
                      dataset: 'free-dict-v1',
                      sourceRef: 'dict:bank:1',
                      fetchedAt: '2026-10-21T00:00:00.000Z',
                      rights: {
                        verification: 'APPROVED',
                        display: true,
                        persist: true,
                        redistribute: true,
                        commercial: true,
                        attribution: 'Free Dictionary API',
                      },
                      kind: 'provider_evidence',
                      evidence: 'Dictionary API entry',
                    },
                  },
                  unavailable: [],
                  review: 'NEEDS_REVIEW',
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      };

      // Missing topicId: Lookup succeeds without requiring topic context
      const lookupResult = await adminEnrichmentApi.lookup('mock-token', {
        headword: 'bank',
        entryId: 'cmvfgoor0003lhgu1yh6fkh1x',
        senseId: 'cmvfgoora003nhgu19cpegg04',
        provider: 'FREE_DICTIONARY',
      });
      expect(lookupResult.query).toBe('bank');
      expect(lookupResult.candidates.length).toBeGreaterThanOrEqual(1);

      // Whitespace only topicId is normalized to null/transient
      const whitespaceTopicResult = await adminEnrichmentApi.lookup('mock-token', {
        headword: 'bank',
        topicId: '   ',
        entryId: 'cmvfgoor0003lhgu1yh6fkh1x',
        senseId: 'cmvfgoora003nhgu19cpegg04',
        provider: 'FREE_DICTIONARY',
      });
      expect(whitespaceTopicResult.query).toBe('bank');
      expect(whitespaceTopicResult.candidates.length).toBeGreaterThanOrEqual(1);
    } finally {
      global.fetch = originalFetch;
    }

    // Guidance check for MISSING_TOPIC_CONTEXT remains available for apply flows
    const guidance = getProviderErrorGuidance(
      'MISSING_TOPIC_CONTEXT',
      'FREE_DICTIONARY',
    );
    expect(guidance.title).toBe('Chưa chọn Chủ đề mục tiêu');
    expect(guidance.isRetryable).toBe(false);
  });
});

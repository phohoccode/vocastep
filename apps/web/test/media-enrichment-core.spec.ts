import { test, expect } from '@playwright/test';
import {
  isImageCandidate,
  isImageSearchResponse,
  isTTSGenerateResult,
  type ImageCandidate,
  type TTSGenerateRequest,
} from '../src/lib/admin-media-enrichment-contracts';
import { adminMediaEnrichmentApi } from '../src/lib/admin-media-enrichment-api';

test.describe('Media Enrichment Core — Contracts, Rights Validation & API Adapter', () => {
  test('Runtime type guards validate ImageCandidate shape correctly', () => {
    const validCandidate: ImageCandidate = {
      id: 'img-1',
      provider: 'OPENVERSE',
      title: 'A river bank in spring',
      url: 'https://images.example.test/bank.jpg',
      thumbnailUrl: 'https://images.example.test/bank-thumb.jpg',
      creator: 'Photographer',
      license: 'CC_BY',
      licenseName: 'CC BY 4.0',
      attribution: 'Photo by Photographer (CC BY 4.0)',
      sourceUrl: 'https://openverse.org/image/1',
      rightsStatus: 'ELIGIBLE',
    };

    expect(isImageCandidate(validCandidate)).toBe(true);
    expect(isImageCandidate(null)).toBe(false);
    expect(isImageCandidate({ id: 'bad' })).toBe(false);
  });

  test('Runtime type guards validate ImageSearchResponse structure', () => {
    const validResponse = {
      query: 'river bank',
      candidates: [],
      total: 0,
      page: 1,
      totalPages: 1,
      provider: 'OPENVERSE',
      isLive: false,
      mode: 'DEV_FIXTURE_ONLY',
    };

    expect(isImageSearchResponse(validResponse)).toBe(true);
    expect(isImageSearchResponse({ candidates: 'not-array' })).toBe(false);
  });

  test('Runtime type guards validate TTSGenerateResult structure and enforce DRAFT status', () => {
    const validResult = {
      asset: {
        id: 'audio-tts-1',
        type: 'AUDIO',
        status: 'DRAFT',
        publicUrl: 'https://media.example.test/audio.mp3',
        source: 'Google Cloud TTS',
        attribution: 'VocaStep TTS Engine',
        license: 'Operator Rights',
      },
      isDraft: true,
      voiceId: 'en-GB-Neural2-B',
      locale: 'en-GB',
      accent: 'British English',
      message: 'Generated audio draft',
    };

    expect(isTTSGenerateResult(validResult)).toBe(true);
    expect(isTTSGenerateResult({ isDraft: false })).toBe(false);
  });

  test('Dev fixture adapter exposes explicit mode DEV_FIXTURE_ONLY and never presents mocks as live', async () => {
    const capabilities = await adminMediaEnrichmentApi.getCapabilities('dummy-token');

    expect(capabilities.imageEnabled).toBe(true);
    expect(capabilities.ttsEnabled).toBe(true);
    expect(capabilities.mode).toBe('DEV_FIXTURE_ONLY');
    expect(capabilities.isLiveBackend).toBe(false);
    expect(capabilities.notice).toContain('Dev Adapter');
  });

  test('Image search with sense context suggests sense-aware candidates and flags polysemous mismatch', async () => {
    const bankRiverResult = await adminMediaEnrichmentApi.searchImages('dummy-token', {
      query: 'bank',
      meaningVi: 'bờ sông / dải đất ven sông',
      headword: 'bank',
    });

    expect(bankRiverResult.candidates.length).toBeGreaterThan(0);
    // Find candidate matching river bank
    const riverCand = bankRiverResult.candidates.find((c) =>
      c.title.toLowerCase().includes('river'),
    );
    expect(riverCand).toBeDefined();
    expect(riverCand?.rightsStatus).toBe('ELIGIBLE');

    // Financial skyscraper candidate should be BLOCKED due to sense mismatch
    const financeCand = bankRiverResult.candidates.find((c) =>
      c.title.toLowerCase().includes('finance') || c.title.toLowerCase().includes('commercial'),
    );
    expect(financeCand).toBeDefined();
    expect(financeCand?.rightsStatus).toBe('BLOCKED');
    expect(financeCand?.restrictionReason).toContain('Ngân hàng');
  });

  test('License filters restrict candidates to CC0 or Approved licenses', async () => {
    const cc0OnlyResult = await adminMediaEnrichmentApi.searchImages('dummy-token', {
      query: 'apple',
      meaningVi: 'quả táo',
      licenseFilter: 'CC0_ONLY',
    });

    for (const c of cc0OnlyResult.candidates) {
      expect(['CC0', 'PDM']).toContain(c.license);
    }
  });

  test('TTS Options provides en-GB and en-US voices with recommended flags', async () => {
    const ttsOpts = await adminMediaEnrichmentApi.getTTSOptions('dummy-token');

    expect(ttsOpts.supportedLocales).toContain('en-GB');
    expect(ttsOpts.supportedLocales).toContain('en-US');

    const britishVoices = ttsOpts.voices.filter((v) => v.locale === 'en-GB');
    expect(britishVoices.length).toBeGreaterThan(0);
    expect(britishVoices.some((v) => v.isRecommended)).toBe(true);
  });

  test('TTS synthesis requires explicit idempotency UUID and produces DRAFT asset', async () => {
    const req: TTSGenerateRequest = {
      key: '550e8400-e29b-41d4-a716-446655440000',
      entryId: 'entry-test-1',
      text: 'pronunciation',
      locale: 'en-GB',
      voiceId: 'en-GB-Neural2-B',
      speed: 1.0,
    };

    const res = await adminMediaEnrichmentApi.generateTTS('dummy-token', req);

    expect(res.isDraft).toBe(true);
    expect(res.asset.status).toBe('DRAFT');
    expect(res.locale).toBe('en-GB');
    expect(res.asset.altText).toContain('pronunciation');
    expect(res.asset.reviewedAt).toBeNull();
  });
});

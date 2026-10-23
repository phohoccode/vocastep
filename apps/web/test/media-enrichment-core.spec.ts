import { test, expect } from '@playwright/test';
import {
  isImageCandidate,
  isImageSearchResponse,
  isTTSGenerateResult,
  normalizeLicense,
  formatRestrictionReasons,
  isRasterMimeOrUrl,
  type ImageCandidate,
  type TTSGenerateRequest,
} from '../src/lib/admin-media-enrichment-contracts';
import { adminMediaEnrichmentApi } from '../src/lib/admin-media-enrichment-api';

import { ApiClientError } from '../src/lib/api-client';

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

  test.describe('adminMediaEnrichmentApi — Live Backend Contracts & No Mock Fallbacks', () => {
    let originalFetch: typeof global.fetch;

    test.beforeEach(() => {
      originalFetch = global.fetch;
    });

    test.afterEach(() => {
      global.fetch = originalFetch;
    });

    test('getCapabilities: reflects real backend capabilities and never defaults to dev fixtures', async () => {
      global.fetch = async () => {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: {
              enabled: true,
              storageConfigured: true,
              providers: [
                {
                  id: 'WIKIMEDIA',
                  displayName: 'Wikimedia Commons',
                  configured: true,
                  mode: 'live',
                },
                {
                  id: 'GOOGLE_TTS',
                  displayName: 'Google Cloud Text-to-Speech',
                  configured: true,
                  mode: 'live',
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      };

      const capabilities = await adminMediaEnrichmentApi.getCapabilities('dummy-token');
      expect(capabilities.imageEnabled).toBe(true);
      expect(capabilities.ttsEnabled).toBe(true);
      expect(capabilities.isLiveBackend).toBe(true);
      expect(capabilities.mode).toBe('LIVE');
    });

    test('getCapabilities: handles disabled/unconfigured backend gracefully without injecting synthetic fixtures', async () => {
      global.fetch = async () => {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: {
              enabled: false,
              storageConfigured: false,
              providers: [
                {
                  id: 'WIKIMEDIA',
                  displayName: 'Wikimedia Commons',
                  configured: false,
                  mode: 'disabled',
                },
                {
                  id: 'GOOGLE_TTS',
                  displayName: 'Google Cloud Text-to-Speech',
                  configured: false,
                  mode: 'disabled',
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      };

      const capabilities = await adminMediaEnrichmentApi.getCapabilities('dummy-token');
      expect(capabilities.imageEnabled).toBe(false);
      expect(capabilities.ttsEnabled).toBe(false);
      expect(capabilities.isLiveBackend).toBe(true);
      expect(capabilities.imageProviders[0].status).toBe('DISABLED');
      expect(capabilities.ttsCapabilities.providers[0].status).toBe('DISABLED');
    });

    test('searchImages: requires senseId and rejects without calling backend', async () => {
      await expect(
        adminMediaEnrichmentApi.searchImages('dummy-token', {
          query: 'bank',
        }),
      ).rejects.toThrow('Tìm kiếm ảnh minh họa yêu cầu ngữ cảnh nét nghĩa (senseId).');
    });

    test('searchImages: handles empty results correctly without populating fake items', async () => {
      global.fetch = async (url) => {
        expect(String(url)).toContain('/admin/media-enrichment/images/search');
        expect(String(url)).toContain('senseId=sense-1');
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: {
              candidates: [],
              total: 0,
              page: 1,
              totalPages: 0,
              provider: 'WIKIMEDIA',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      };

      const res = await adminMediaEnrichmentApi.searchImages('dummy-token', {
        query: 'rare_term_xyz',
        senseId: 'sense-1',
      });
      expect(res.candidates).toEqual([]);
      expect(res.total).toBe(0);
      expect(res.isLive).toBe(true);
    });

    test('searchImages: propagates 401/403/500 backend errors and never falls back to demo data', async () => {
      global.fetch = async () => {
        return new Response(
          JSON.stringify({
            error: { code: 'UNAUTHORIZED' },
            message: 'Phiên đăng nhập không hợp lệ.',
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        );
      };

      await expect(
        adminMediaEnrichmentApi.searchImages('dummy-token', {
          query: 'bank',
          senseId: 'sense-1',
        }),
      ).rejects.toThrow(ApiClientError);
    });

    test('searchImages: parses and maps real candidates with license and rights status', async () => {
      global.fetch = async () => {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: {
              candidates: [
                {
                  candidateId: 'cand-real-1',
                  title: 'A river bank in spring',
                  url: 'https://images.example.test/bank.jpg',
                  thumbnailUrl: 'https://images.example.test/bank-thumb.jpg',
                  author: 'Nature Photographer',
                  license: 'CC_BY',
                  attribution: 'Nature Photographer (CC BY 4.0)',
                  pageUrl: 'https://commons.wikimedia.org/wiki/File:Bank.jpg',
                  rightsStatus: 'ELIGIBLE',
                },
              ],
              page: 1,
              hasMoreUnknown: false,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      };

      const res = await adminMediaEnrichmentApi.searchImages('dummy-token', {
        query: 'bank',
        senseId: 'sense-1',
      });

      expect(res.candidates.length).toBe(1);
      expect(res.candidates[0].id).toBe('cand-real-1');
      expect(res.candidates[0].rightsStatus).toBe('ELIGIBLE');
      expect(res.candidates[0].license).toBe('CC_BY');
    });

    test('getTTSOptions: fetches live voice options from backend', async () => {
      global.fetch = async () => {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: {
              voices: [
                {
                  name: 'en-GB-Neural2-B',
                  locale: 'en-GB',
                  gender: 'MALE',
                },
                {
                  name: 'en-US-Neural2-C',
                  locale: 'en-US',
                  gender: 'FEMALE',
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      };

      const ttsOpts = await adminMediaEnrichmentApi.getTTSOptions('dummy-token');
      expect(ttsOpts.supportedLocales).toContain('en-GB');
      expect(ttsOpts.supportedLocales).toContain('en-US');
      expect(ttsOpts.voices.length).toBe(2);
      expect(ttsOpts.voices[0].isRecommended).toBe(true);
    });

    test('generateTTS: requires idempotency header and produces real DRAFT asset', async () => {
      let capturedHeaders: HeadersInit | undefined;
      global.fetch = async (url, init) => {
        capturedHeaders = init?.headers;
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: {
              status: 'COMPLETED',
              media: {
                id: 'media-audio-real-1',
                type: 'AUDIO',
                status: 'DRAFT',
                publicUrl: 'https://r2.vocastep.test/audio/real.mp3',
                source: 'Google Cloud TTS',
                attribution: 'VocaStep TTS Engine',
                license: 'Operator Rights',
                altText: 'Audio for pronunciation',
                reviewedAt: null,
              },
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      };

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
      expect((capturedHeaders as Record<string, string>)?.['Idempotency-Key']).toBe(
        '550e8400-e29b-41d4-a716-446655440000',
      );
    });

    test('generateTTS: fails when backend errors without producing fake audio', async () => {
      global.fetch = async () => {
        return new Response(
          JSON.stringify({
            error: { code: 'SERVICE_UNAVAILABLE' },
            message: 'TTS provider is currently unavailable.',
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        );
      };

      const req: TTSGenerateRequest = {
        key: '550e8400-e29b-41d4-a716-446655440000',
        entryId: 'entry-test-1',
        text: 'fail text',
        locale: 'en-GB',
        voiceId: 'en-GB-Neural2-B',
      };

      await expect(adminMediaEnrichmentApi.generateTTS('dummy-token', req)).rejects.toThrow(
        ApiClientError,
      );
    });

    test('searchImages: maps live Wikimedia backend shape with originalAssetUrl fallback when thumbnailUrl is null', async () => {
      global.fetch = async () => {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: {
              provider: 'WIKIMEDIA',
              mode: 'live',
              query: 'accommodation',
              page: 1,
              limit: 5,
              candidates: [
                {
                  id: '20943639',
                  provider: 'WIKIMEDIA',
                  title: 'File:Accommodation myopie.png',
                  thumbnailUrl: null,
                  originalAssetUrl:
                    'https://upload.wikimedia.org/wikipedia/commons/c/c2/Accommodation_myopie.png',
                  sourcePageUrl:
                    'https://commons.wikimedia.org/wiki/File:Accommodation_myopie.png',
                  creator: 'Rama',
                  licenseId: 'CC BY-SA 3.0',
                  licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
                  attributionText:
                    'File:Accommodation myopie.png — Rama — CC BY-SA 3.0. https://commons.wikimedia.org/wiki/File:Accommodation_myopie.png',
                  rightsStatus: 'REVIEW_REQUIRED',
                  restrictions: ['SHARE_ALIKE', 'SOURCE_AND_PERSONAL_RIGHTS_REVIEW'],
                  mime: 'image/png',
                },
              ],
              hasMoreUnknown: true,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      };

      const res = await adminMediaEnrichmentApi.searchImages('dummy-token', {
        query: 'accommodation',
        senseId: 'sense-101',
      });

      expect(res.candidates.length).toBe(1);
      const c = res.candidates[0];
      expect(c.id).toBe('20943639');
      expect(c.title).toBe('File:Accommodation myopie.png');
      expect(c.url).toBe(
        'https://upload.wikimedia.org/wikipedia/commons/c/c2/Accommodation_myopie.png',
      );
      expect(c.thumbnailUrl).toBe(
        'https://upload.wikimedia.org/wikipedia/commons/c/c2/Accommodation_myopie.png',
      );
      expect(c.creator).toBe('Rama');
      expect(c.license).toBe('CC_BY_SA');
      expect(c.licenseName).toBe('CC BY-SA 3.0');
      expect(c.rightsStatus).toBe('REVIEW_REQUIRED');
      expect(c.restrictions).toContain('SHARE_ALIKE');
      expect(c.restrictionReason).toContain('chia sẻ tương tự');
      expect(c.sourcePageUrl).toContain('commons.wikimedia.org');
    });

    test('searchImages: handles SVG candidate with thumbnailUrl=null without raw SVG preview and marks BLOCKED', async () => {
      global.fetch = async () => {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: {
              provider: 'WIKIMEDIA',
              mode: 'live',
              query: 'accommodation',
              page: 1,
              limit: 5,
              candidates: [
                {
                  id: '83307615',
                  provider: 'WIKIMEDIA',
                  title: 'File:Accommodation-far-point-near-point.svg',
                  thumbnailUrl: null,
                  originalAssetUrl:
                    'https://upload.wikimedia.org/wikipedia/commons/a/a1/Accommodation-far-point-near-point.svg',
                  sourcePageUrl:
                    'https://commons.wikimedia.org/wiki/File:Accommodation-far-point-near-point.svg',
                  creator: '',
                  licenseId: 'CC BY-SA 4.0',
                  licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
                  attributionText:
                    'File:Accommodation-far-point-near-point.svg — CC BY-SA 4.0',
                  rightsStatus: 'BLOCKED',
                  restrictions: ['UNSUPPORTED_IMAGE', 'CREATOR_MISSING', 'SHARE_ALIKE'],
                  mime: 'image/svg+xml',
                },
              ],
              hasMoreUnknown: true,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      };

      const res = await adminMediaEnrichmentApi.searchImages('dummy-token', {
        query: 'accommodation',
        senseId: 'sense-101',
      });

      expect(res.candidates.length).toBe(1);
      const c = res.candidates[0];
      expect(c.id).toBe('83307615');
      // No raster preview available for SVG when thumbnailUrl is null; raw SVG is not loaded
      expect(c.url).toBe('');
      expect(c.thumbnailUrl).toBe('');
      expect(c.rightsStatus).toBe('BLOCKED');
      expect(c.restrictions).toContain('UNSUPPORTED_IMAGE');
      expect(c.restrictionReason).toContain('Định dạng hình ảnh không được hỗ trợ');
      expect(c.creator).toBe('');
    });

    test('importImage: rejects when candidateId is missing', async () => {
      await expect(
        adminMediaEnrichmentApi.importImage('dummy-token', {
          candidateId: '',
          provider: 'WIKIMEDIA',
          targetSenseId: 'sense-1',
          confirmRights: true,
        }),
      ).rejects.toThrow('Nhập ảnh yêu cầu mã nhận diện ảnh hợp lệ (candidateId).');
    });

    test('Helper functions: normalizeLicense, formatRestrictionReasons, isRasterMimeOrUrl', () => {
      expect(normalizeLicense('CC BY 4.0')).toBe('CC_BY');
      expect(normalizeLicense('CC BY-SA 3.0')).toBe('CC_BY_SA');
      expect(normalizeLicense('CC0 1.0')).toBe('CC0');
      expect(normalizeLicense('Public Domain')).toBe('PDM');
      expect(normalizeLicense('CC BY-NC 4.0')).toBe('CC_BY_NC');
      expect(normalizeLicense(undefined)).toBe('UNKNOWN');

      const reasons = formatRestrictionReasons(['UNSUPPORTED_IMAGE', 'SHARE_ALIKE']);
      expect(reasons).toContain('Định dạng hình ảnh không được hỗ trợ');
      expect(reasons).toContain('Share-Alike');

      expect(isRasterMimeOrUrl('https://example.com/test.png', 'image/png')).toBe(true);
      expect(isRasterMimeOrUrl('https://example.com/test.jpg')).toBe(true);
      expect(isRasterMimeOrUrl('https://example.com/test.svg', 'image/svg+xml')).toBe(false);
      expect(isRasterMimeOrUrl(null, undefined)).toBe(false);
    });
  });
});

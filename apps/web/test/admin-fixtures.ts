import type { Page, Route } from '@playwright/test';
import type {
  AdminEntry,
  AdminMedia,
  AdminSense,
  AdminTopic,
} from '../src/lib/admin-types';
import type { ImportPersistedRow } from '../src/lib/admin-import-contracts';

// Synthetic browser-only editorial fixtures. These never reach a real API/DB.
const time = '2026-01-01T00:00:00.000Z';
export const identity = (role: 'ADMIN' | 'STUDENT' | 'TEACHER') => ({
  id: `${role.toLowerCase()}-1`,
  email: `${role.toLowerCase()}@example.test`,
  displayName: role === 'ADMIN' ? 'Editor' : 'Learner',
  role,
  learnerProfile: role === 'ADMIN' ? null : { selectedCefrLevel: null },
});
export const envelope = (data: unknown, meta?: unknown) => ({
  success: true,
  message: 'Browser fixture response',
  data,
  ...(meta ? { meta } : {}),
});
export const failure = (status: number, details: unknown[] = []) => ({
  success: false,
  message: 'Safe API failure',
  error: {
    code:
      status === 400
        ? 'VALIDATION_ERROR'
        : status === 409
          ? 'CONFLICT'
          : 'HTTP_ERROR',
    details,
  },
  requestId: 'admin-browser-fixture',
});
export function topicFixture(): AdminTopic {
  return {
    id: 'topic-1',
    slug: 'editor-topic',
    title: 'Editor topic',
    description: 'Browser fixture description.',
    cefrLevel: 'A1',
    status: 'DRAFT',
    displayOrder: 0,
    publishedAt: null,
    coverMediaId: null,
    vocabulary: [],
    vocabularyCount: 0,
    createdAt: time,
    updatedAt: time,
  };
}
export function mediaFixture(type: 'IMAGE' | 'AUDIO' = 'IMAGE'): AdminMedia {
  return {
    id: type === 'IMAGE' ? 'media-1' : 'audio-1',
    type,
    status: 'DRAFT',
    publicUrl: `https://media.example.test/${type === 'IMAGE' ? 'image.webp' : 'audio.mp3'}`,
    storageKey: null,
    mimeType: type === 'IMAGE' ? 'image/webp' : 'audio/mpeg',
    altText: type === 'IMAGE' ? 'Browser fixture image' : null,
    locale: type === 'AUDIO' ? 'en-GB' : null,
    accent: type === 'AUDIO' ? 'British English' : null,
    source: 'Editor source',
    attribution: 'Editor attribution',
    license: 'Editor licence',
    reviewedById: null,
    reviewedAt: null,
    rejectionReason: null,
    createdAt: time,
    updatedAt: time,
  };
}
export function senseFixture(): AdminSense {
  return {
    id: 'sense-1',
    entryId: 'entry-1',
    meaningVi: 'Nghĩa kiểm thử',
    cefrLevel: 'A1',
    status: 'DRAFT',
    definitionEn: null,
    partOfSpeech: null,
    exampleSentence: null,
    exampleTranslationVi: null,
    imageMediaId: null,
    createdAt: time,
    updatedAt: time,
  };
}
export function entryFixture(): AdminEntry {
  return {
    id: 'entry-1',
    headword: 'fixture',
    normalizedHeadword: 'fixture',
    status: 'DRAFT',
    ipa: null,
    pronunciationAudioId: null,
    senses: [senseFixture()],
    createdAt: time,
    updatedAt: time,
  };
}
export async function auth(page: Page, role: 'ADMIN' | 'STUDENT' | 'TEACHER') {
  await page.route('**/api/v1/auth/refresh', (route) =>
    route.fulfill({
      json: envelope({
        user: identity(role),
        accessToken: `browser-test-${role}`,
        tokenType: 'Bearer',
        expiresIn: 900,
      }),
    }),
  );
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: envelope(identity(role)) }),
  );
}
export type Mutation = {
  method: string;
  path: string;
  body: Record<string, unknown> | null;
};
export async function mockAdmin(page: Page) {
  const state = {
    topic: topicFixture(),
    entry: entryFixture(),
    media: [mediaFixture()],
    calls: [] as Mutation[],
    reads: [] as string[],
    unexpected: [] as string[],
    publishError: false,
    importRows: null as ImportPersistedRow[] | null,
    importBatchStatus: 'SUCCEEDED',
  };
  let revision = 0;
  const stamp = () =>
    new Date(Date.parse(time) + ++revision * 1000).toISOString();
  const reply = (route: Route, data: unknown, status = 200) =>
    route.fulfill({ status, json: envelope(data) });
  const paged = (route: Route, records: unknown[]) =>
    route.fulfill({
      json: envelope(records, {
        page: 1,
        limit: 20,
        total: records.length,
        totalPages: records.length ? 1 : 0,
      }),
    });
  await page.route('**/api/v1/admin/**', async (route) => {
    const req = route.request(),
      method = req.method();
    const url = new URL(req.url()),
      path = url.pathname.replace('/api/v1/admin', '');
    if (method === 'GET') {
      state.reads.push(path + url.search);
      if (path === '/topics') return paged(route, [state.topic]);
      if (path === '/topics/topic-1') return reply(route, state.topic);
      if (path === '/vocabulary-entries')
        return paged(route, [
          {
            ...state.entry,
            senses: state.entry.senses?.map((s) => ({
              id: s.id,
              meaningVi: s.meaningVi,
              cefrLevel: s.cefrLevel,
              status: s.status,
            })),
          },
        ]);
      if (path === '/vocabulary-entries/entry-1')
        return reply(route, state.entry);
      if (path === '/media-assets') {
        const type = url.searchParams.get('type');
        const status = url.searchParams.get('status');
        const search = url.searchParams.get('search')?.toLowerCase();
        const page = Math.max(1, Number(url.searchParams.get('page') || '1'));
        const limit = Math.min(
          50,
          Math.max(1, Number(url.searchParams.get('limit') || '20')),
        );
        let items = state.media;
        if (type) items = items.filter((m) => m.type === type);
        if (status) items = items.filter((m) => m.status === status);
        if (search)
          items = items.filter(
            (m) =>
              (m.id && m.id.toLowerCase().includes(search)) ||
              (m.altText && m.altText.toLowerCase().includes(search)) ||
              (m.locale && m.locale.toLowerCase().includes(search)) ||
              (m.accent && m.accent.toLowerCase().includes(search)) ||
              (m.source && m.source.toLowerCase().includes(search)) ||
              (m.license && m.license.toLowerCase().includes(search)) ||
              (m.attribution && m.attribution.toLowerCase().includes(search)),
          );
        const startIndex = (page - 1) * limit;
        const pageItems = items.slice(startIndex, startIndex + limit);
        return route.fulfill({
          json: envelope(pageItems, {
            page,
            limit,
            total: items.length,
            totalPages: Math.max(1, Math.ceil(items.length / limit)),
          }),
        });
      }
      if (/^\/content-imports\/[a-z0-9-]+\/rows$/.test(path)) {
        const page = Math.max(1, Number(url.searchParams.get('page') || '1'));
        const limit = Math.min(
          50,
          Math.max(1, Number(url.searchParams.get('limit') || '20')),
        );
        const allRows = state.importRows?.length
          ? state.importRows
          : [
              {
                id: 'row-server-1',
                clientRowId: 'row_1',
                rowNumber: 1,
                revision: 1,
                candidate: {
                  headword: 'apple',
                  meaningVi: 'quả táo',
                  cefrLevel: 'A1',
                  ipa: '/ˈæp.əl/',
                  partOfSpeech: 'noun',
                },
                diagnostics: [],
                status: 'READY',
                attempts: 0,
                retryable: false,
              },
              {
                id: 'row-server-2',
                clientRowId: 'row_2',
                rowNumber: 2,
                revision: 1,
                candidate: {
                  headword: 'banana',
                  meaningVi: 'quả chuối',
                  cefrLevel: 'A1',
                  ipa: '/bəˈnæn.ə/',
                  partOfSpeech: 'noun',
                },
                diagnostics: [],
                status: 'READY',
                attempts: 0,
                retryable: false,
              },
              {
                id: 'row-server-3',
                clientRowId: 'row_3',
                rowNumber: 3,
                revision: 1,
                candidate: {
                  headword: 'cat',
                  meaningVi: 'con mèo',
                  cefrLevel: 'C2',
                },
                diagnostics: [
                  {
                    field: 'cefrLevel',
                    code: 'CEFR_MISMATCH',
                    message: 'The sense level must match the target topic.',
                    severity: 'ERROR',
                    stage: 'VALIDATE',
                    retryable: false,
                  },
                ],
                status: 'INVALID',
                attempts: 0,
                retryable: false,
              },
            ];
        const startIndex = (page - 1) * limit;
        const pageRows = allRows.slice(startIndex, startIndex + limit);
        return route.fulfill({
          json: envelope(pageRows, {
            page,
            limit,
            total: allRows.length,
            totalPages: Math.max(1, Math.ceil(allRows.length / limit)),
          }),
        });
      }
      if (/^\/content-imports\/[a-z0-9-]+$/.test(path)) {
        const total = state.importRows?.length || 3;
        const invalid =
          state.importRows?.filter((r) => r.status === 'INVALID').length || 1;
        const valid = total - invalid;
        return reply(route, {
          batchId: 'batch-test-1',
          status: state.importBatchStatus || 'SUCCEEDED',
          phase: 'COMMIT',
          revision: 2,
          previewHash: 'hash-preview-mock',
          policyVersion: 'text-import-v1',
          counts: {
            totalRows: total,
            COMMITTED_DRAFT: valid,
            SKIPPED: invalid,
            FAILED: 0,
          },
          progress: { selectedRows: valid, settledRows: total },
          topicId: 'topic-1',
          mediaStatus: 'NOT_REQUESTED',
          allowedActions: [],
          createdAt: time,
          updatedAt: stamp(),
        });
      }
      if (path === '/media-enrichment/images/search') {
        const query = (url.searchParams.get('query') || '').toLowerCase();
        let candidates: Array<Record<string, unknown>> = [
          {
            id: 'openverse-apple-fruit-1',
            candidateId: 'openverse-apple-fruit-1',
            provider: 'OPENVERSE',
            title: 'Apple fruit on branch',
            url: 'https://images.example.test/apple.jpg',
            thumbnailUrl: 'https://images.example.test/apple-thumb.jpg',
            originalAssetUrl: 'https://images.example.test/apple.jpg',
            sourcePageUrl: 'https://openverse.org/image/apple-fruit-1',
            creator: 'Photographer',
            licenseId: 'CC0 1.0',
            license: 'CC0',
            licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
            attributionText:
              'Apple fruit on branch — Photographer — CC0. https://openverse.org/image/apple-fruit-1',
            rightsStatus: 'ELIGIBLE',
            restrictions: [] as string[],
            mime: 'image/jpeg',
          },
        ];
        if (query.includes('bank')) {
          candidates = [
            {
              id: 'restricted-bank-finance-4',
              candidateId: 'restricted-bank-finance-4',
              provider: 'WIKIMEDIA',
              title: 'Bank finance building',
              url: 'https://images.example.test/bank.jpg',
              thumbnailUrl: 'https://images.example.test/bank-thumb.jpg',
              originalAssetUrl: 'https://images.example.test/bank.jpg',
              sourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Bank.jpg',
              creator: 'Photographer',
              licenseId: 'CC BY-NC 4.0',
              license: 'CC_BY_NC',
              licenseUrl: 'https://creativecommons.org/licenses/by-nc/4.0/',
              attributionText:
                'Bank finance building — Photographer — CC BY-NC 4.0',
              rightsStatus: 'BLOCKED',
              restrictions: ['LICENSE_BLOCKED'],
              restrictionReason:
                'Giấy phép không đủ điều kiện cho mục đích giáo dục hoặc thương mại (NC).',
              mime: 'image/jpeg',
            },
          ];
        }
        if (query.includes('accommodation')) {
          candidates = [
            {
              id: 'wikimedia-accommodation-hotel-1',
              candidateId: 'wikimedia-accommodation-hotel-1',
              provider: 'WIKIMEDIA',
              title: 'Accommodation room in hotel',
              thumbnailUrl: null,
              originalAssetUrl:
                'https://upload.wikimedia.org/wikipedia/commons/a/a1/Hotel_room.jpg',
              sourcePageUrl:
                'https://commons.wikimedia.org/wiki/File:Hotel_room.jpg',
              creator: 'John Doe',
              licenseId: 'CC-BY-SA 4.0',
              license: 'CC_BY_SA',
              licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
              attributionText: 'Hotel room — John Doe — CC-BY-SA 4.0',
              rightsStatus: 'ELIGIBLE',
              restrictions: ['SHARE_ALIKE'],
              verificationStatus: 'VERIFIED',
              mime: 'image/jpeg',
            },
            {
              id: 'wikimedia-eye-accommodation-svg',
              candidateId: 'wikimedia-eye-accommodation-svg',
              provider: 'WIKIMEDIA',
              title: 'Accommodation-far-point-near-point.svg',
              thumbnailUrl: null,
              originalAssetUrl:
                'https://upload.wikimedia.org/wikipedia/commons/e/e2/Accommodation-far-point-near-point.svg',
              sourcePageUrl:
                'https://commons.wikimedia.org/wiki/File:Accommodation-far-point-near-point.svg',
              creator: null,
              licenseId: 'CC-BY-SA 3.0',
              license: 'CC_BY_SA',
              licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
              attributionText:
                'Accommodation far point near point — CC-BY-SA 3.0',
              rightsStatus: 'BLOCKED',
              restrictions: [
                'UNSUPPORTED_IMAGE',
                'CREATOR_MISSING',
                'LICENSE_BLOCKED',
              ],
              restrictionReason:
                'Định dạng vector SVG hoặc thông tin quyền không đủ điều kiện nhập trực tiếp.',
              verificationStatus: 'PROVIDER_METADATA_UNVERIFIED',
              mime: 'image/svg+xml',
            },
            {
              id: 'wikimedia-accommodation-broken-404',
              candidateId: 'wikimedia-accommodation-broken-404',
              provider: 'WIKIMEDIA',
              title: 'Broken Archive Photo',
              thumbnailUrl: 'https://images.example.test/broken-404.jpg',
              originalAssetUrl: 'https://images.example.test/broken-404.jpg',
              sourcePageUrl:
                'https://commons.wikimedia.org/wiki/File:Broken.jpg',
              creator: 'Unknown Archivist',
              licenseId: 'CC0 1.0',
              license: 'CC0',
              rightsStatus: 'ELIGIBLE',
              restrictions: [] as string[],
              mime: 'image/jpeg',
            },
          ];
        }
        return reply(route, {
          provider: 'WIKIMEDIA',
          mode: 'live',
          query,
          page: 1,
          limit: 5,
          candidates,
          senseContext: {
            senseId: 'sense-1',
            entryId: 'entry-1',
            headword: state.entry.headword,
            meaningVi: 'quả táo',
          },
          hasMoreUnknown: false,
        });
      }
      if (path === '/media-enrichment/tts/voices') {
        return reply(route, {
          provider: 'GOOGLE_TTS',
          mode: 'live',
          voices: [
            {
              name: 'en-US-Standard-A',
              locale: 'en-US',
              gender: 'FEMALE',
              naturalSampleRateHertz: 24000,
            },
            {
              name: 'en-GB-Standard-A',
              locale: 'en-GB',
              gender: 'FEMALE',
              naturalSampleRateHertz: 24000,
            },
          ],
          formats: ['MP3'],
          speakingRate: { min: 0.75, max: 1.25 },
        });
      }
    } else {
      const body = req.postData()
        ? (req.postDataJSON() as Record<string, unknown>)
        : null;
      state.calls.push({ method, path, body });
      if (method === 'POST' && path === '/media-enrichment/images/import') {
        const asset = mediaFixture('IMAGE');
        asset.altText = (body?.altText as string) || 'Minh họa';
        return reply(route, {
          id: 'op-img-1',
          kind: 'IMAGE',
          status: 'SUCCEEDED',
          media: asset,
        });
      }
      if (method === 'POST' && path === '/media-enrichment/tts/estimate') {
        return reply(route, {
          provider: 'GOOGLE_TTS',
          mode: 'live',
          characters: 5,
          maximumSynthesisAttempts: 2,
        });
      }
      if (method === 'POST' && path === '/media-enrichment/tts/generate') {
        const asset = mediaFixture('AUDIO');
        return reply(route, {
          id: 'op-tts-1',
          kind: 'TTS',
          status: 'SUCCEEDED',
          media: asset,
        });
      }
      if (method === 'POST' && path === '/topics') {
        Object.assign(state.topic, body, { updatedAt: stamp() });
        const created = { ...state.topic };
        delete created.vocabulary;
        delete created.vocabularyCount;
        return reply(route, created, 201);
      }
      if (method === 'PATCH' && path === '/topics/topic-1') {
        Object.assign(state.topic, body, { updatedAt: stamp() });
        return reply(route, state.topic);
      }
      if (
        method === 'POST' &&
        /^\/topics\/topic-1\/(publish|unpublish|archive)$/.test(path)
      ) {
        if (path.endsWith('/publish') && state.publishError)
          return route.fulfill({
            status: 400,
            json: failure(400, [
              {
                field: 'vocabulary',
                codes: ['minimumFiveSenses'],
                messages: [
                  'Attach at least five distinct vocabulary senses before publishing.',
                ],
              },
            ]),
          });
        state.topic.status = path.endsWith('/unpublish')
          ? 'DRAFT'
          : path.endsWith('/archive')
            ? 'ARCHIVED'
            : 'PUBLISHED';
        state.topic.publishedAt =
          state.topic.status === 'PUBLISHED' ? stamp() : null;
        state.topic.updatedAt = stamp();
        return reply(route, state.topic);
      }
      if (method === 'POST' && path === '/topics/topic-1/vocabulary') {
        if (
          body?.note === null ||
          (body?.note !== undefined && typeof body?.note !== 'string')
        ) {
          return route.fulfill({
            status: 400,
            json: {
              success: false,
              message: 'Request validation failed',
              error: {
                code: 'VALIDATION_ERROR',
                details: [
                  {
                    field: 'note',
                    codes: ['maxLength', 'isString'],
                    messages: [
                      'Exceeds the allowed length.',
                      'Must be a string.',
                    ],
                  },
                ],
              },
            },
          });
        }
        if (typeof body?.note === 'string' && body.note.length > 255) {
          return route.fulfill({
            status: 400,
            json: {
              success: false,
              message: 'Request validation failed',
              error: {
                code: 'VALIDATION_ERROR',
                details: [
                  {
                    field: 'note',
                    codes: ['maxLength'],
                    messages: ['Exceeds the allowed length.'],
                  },
                ],
              },
            },
          });
        }
        const sense = state.entry.senses?.find(
          (s) => s.id === body?.vocabularySenseId,
        );
        if (sense) {
          const entry = { ...state.entry };
          delete entry.senses;
          const link = {
            topicId: 'topic-1',
            vocabularySenseId: sense.id,
            displayOrder: Number(body?.displayOrder),
            note: typeof body?.note === 'string' ? body.note.trim() : null,
            vocabularySense: { ...sense, entry },
          };
          state.topic.vocabulary!.push(link);
          state.topic.updatedAt = stamp();
          return reply(route, link, 201);
        }
      }
      if (path === '/topics/topic-1/vocabulary/sense-1') {
        if (method === 'PATCH') {
          const link = state.topic.vocabulary!.find(
            (l) => l.vocabularySenseId === 'sense-1',
          );
          Object.assign(link!, body);
          state.topic.updatedAt = stamp();
          return reply(route, link);
        }
        if (method === 'DELETE') {
          state.topic.vocabulary = [];
          state.topic.updatedAt = stamp();
          return route.fulfill({ status: 204 });
        }
      }
      if (method === 'POST' && path === '/vocabulary-entries') {
        Object.assign(state.entry, body, {
          normalizedHeadword: String(body?.headword).toLowerCase(),
          updatedAt: stamp(),
        });
        const created = { ...state.entry };
        delete created.senses;
        return reply(route, created, 201);
      }
      if (method === 'PATCH' && path === '/vocabulary-entries/entry-1') {
        Object.assign(state.entry, body, { updatedAt: stamp() });
        if (body && 'pronunciationAudioId' in body) {
          state.entry.pronunciationAudioId = (body.pronunciationAudioId as string) || null;
          state.entry.pronunciationAudio = body.pronunciationAudioId
            ? state.media.find((m) => m.id === body.pronunciationAudioId) ?? null
            : null;
        }
        return reply(route, state.entry);
      }
      if (method === 'POST' && path === '/vocabulary-entries/entry-1/archive') {
        state.entry.status = 'ARCHIVED';
        state.entry.updatedAt = stamp();
        return reply(route, state.entry);
      }
      if (method === 'POST' && path === '/vocabulary-entries/entry-1/senses') {
        const sense = {
          ...senseFixture(),
          ...body,
          id: 'sense-2',
          updatedAt: stamp(),
        };
        state.entry.senses!.push(sense);
        return reply(route, sense, 201);
      }
      if (path === '/vocabulary-senses/sense-1' && method === 'PATCH') {
        const sense = state.entry.senses![0];
        Object.assign(sense, body, { updatedAt: stamp() });
        if (body && 'imageMediaId' in body) {
          sense.imageMediaId = (body.imageMediaId as string) || null;
          sense.imageMedia = body.imageMediaId
            ? state.media.find((m) => m.id === body.imageMediaId) ?? null
            : null;
        }
        return reply(route, sense);
      }
      if (path === '/vocabulary-senses/sense-1/archive' && method === 'POST') {
        const sense = state.entry.senses![0];
        sense.status = 'ARCHIVED';
        sense.updatedAt = stamp();
        return reply(route, sense);
      }
      if (path === '/media-assets' && method === 'POST') {
        const media = {
          ...mediaFixture(body?.type === 'AUDIO' ? 'AUDIO' : 'IMAGE'),
          ...body,
          id: 'media-2',
          updatedAt: stamp(),
        };
        state.media.push(media);
        return reply(route, media, 201);
      }
      const match =
        /^\/media-assets\/([a-z0-9-]+)(?:\/(approve|reject))?$/.exec(path);
      const media = state.media.find((m) => m.id === match?.[1]);
      if (media && match) {
        if (method === 'PATCH' && !match[2]) {
          Object.assign(media, body, {
            status: 'DRAFT',
            reviewedById: null,
            reviewedAt: null,
            rejectionReason: null,
            updatedAt: stamp(),
          });
          return reply(route, media);
        }
        if (method === 'POST' && match[2]) {
          media.status = match[2] === 'approve' ? 'APPROVED' : 'ARCHIVED';
          media.reviewedById = 'admin-1';
          media.reviewedAt = stamp();
          media.rejectionReason =
            match[2] === 'reject' ? String(body?.reason) : null;
          media.updatedAt = stamp();
          return reply(route, media);
        }
      }
      if (path === '/content-imports/preview' && method === 'POST') {
        return reply(route, {
          inputHash: 'hash-input-mock',
          previewHash: 'hash-preview-mock',
          policyVersion: 'text-import-v1',
          summary: {
            total: 3,
            valid: 2,
            warnings: 1,
            invalid: 1,
            duplicates: 0,
          },
          rows: [
            {
              clientRowId: 'row_1',
              rowNumber: 1,
              candidate: {
                headword: 'apple',
                meaningVi: 'quả táo',
                cefrLevel: 'A1',
                ipa: '/ˈæp.əl/',
                partOfSpeech: 'noun',
              },
              diagnostics: [
                {
                  field: 'media',
                  code: 'MEDIA_MISSING',
                  message: 'Text import does not create images or audio.',
                  severity: 'WARNING',
                  stage: 'VALIDATE',
                  retryable: false,
                },
              ],
              status: 'READY',
            },
            {
              clientRowId: 'row_2',
              rowNumber: 2,
              candidate: {
                headword: 'banana',
                meaningVi: 'quả chuối',
                cefrLevel: 'A1',
                ipa: '/bəˈnæn.ə/',
                partOfSpeech: 'noun',
              },
              diagnostics: [],
              status: 'READY',
            },
            {
              clientRowId: 'row_3',
              rowNumber: 3,
              candidate: {
                headword: 'cat',
                meaningVi: 'con mèo',
                cefrLevel: 'C2',
              },
              diagnostics: [
                {
                  field: 'cefrLevel',
                  code: 'CEFR_MISMATCH',
                  message: 'The sense level must match the target topic.',
                  severity: 'ERROR',
                  stage: 'VALIDATE',
                  retryable: false,
                },
              ],
              status: 'INVALID',
            },
          ],
          truncated: false,
          status: 'NEEDS_REVIEW',
        });
      }
      if (path === '/content-imports' && method === 'POST') {
        const total = state.importRows?.length || 3;
        const invalid =
          state.importRows?.filter((r) => r.status === 'INVALID').length || 1;
        const valid = total - invalid;
        const rows = state.importRows?.length
          ? state.importRows.slice(0, 50)
          : [
              {
                id: 'row-server-1',
                clientRowId: 'row_1',
                rowNumber: 1,
                candidate: {
                  headword: 'apple',
                  meaningVi: 'quả táo',
                  cefrLevel: 'A1',
                  ipa: '/ˈæp.əl/',
                  partOfSpeech: 'noun',
                },
                diagnostics: [],
                status: 'READY',
              },
              {
                id: 'row-server-2',
                clientRowId: 'row_2',
                rowNumber: 2,
                candidate: {
                  headword: 'banana',
                  meaningVi: 'quả chuối',
                  cefrLevel: 'A1',
                  ipa: '/bəˈnæn.ə/',
                  partOfSpeech: 'noun',
                },
                diagnostics: [],
                status: 'READY',
              },
              {
                id: 'row-server-3',
                clientRowId: 'row_3',
                rowNumber: 3,
                candidate: {
                  headword: 'cat',
                  meaningVi: 'con mèo',
                  cefrLevel: 'C2',
                },
                diagnostics: [
                  {
                    field: 'cefrLevel',
                    code: 'CEFR_MISMATCH',
                    message: 'The sense level must match the target topic.',
                    severity: 'ERROR',
                    stage: 'VALIDATE',
                    retryable: false,
                  },
                ],
                status: 'INVALID',
              },
            ];

        return reply(
          route,
          {
            batchId: 'batch-test-1',
            revision: 1,
            inputHash: 'hash-input-mock',
            previewHash: 'hash-preview-mock',
            policyVersion: 'text-import-v1',
            summary: { total, valid, warnings: 1, invalid, duplicates: 0 },
            rows,
            truncated: total > 50,
            statusUrl: '/api/v1/admin/content-imports/batch-test-1',
            status: 'NEEDS_REVIEW',
          },
          201,
        );
      }
      if (
        /^\/content-imports\/[a-z0-9-]+\/commit$/.test(path) &&
        method === 'POST'
      ) {
        const total = state.importRows?.length || 3;
        const invalid =
          state.importRows?.filter((r) => r.status === 'INVALID').length || 1;
        const valid = total - invalid;
        const rows = state.importRows?.length
          ? state.importRows.map((r) => ({
              id: r.id,
              rowNumber: r.rowNumber,
              status: r.status === 'INVALID' ? 'SKIPPED' : 'COMMITTED_DRAFT',
              diagnostics: r.diagnostics,
              result:
                r.status !== 'INVALID'
                  ? {
                      entryId: 'entry-' + r.rowNumber,
                      senseId: 'sense-' + r.rowNumber,
                      topicId: 'topic-1',
                      entryCreated: true,
                    }
                  : undefined,
            }))
          : [
              {
                id: 'row-server-1',
                rowNumber: 1,
                status: 'COMMITTED_DRAFT',
                diagnostics: [],
                result: {
                  entryId: 'entry-apple',
                  senseId: 'sense-apple',
                  topicId: 'topic-1',
                  entryCreated: true,
                },
              },
              {
                id: 'row-server-2',
                rowNumber: 2,
                status: 'COMMITTED_DRAFT',
                diagnostics: [],
                result: {
                  entryId: 'entry-banana',
                  senseId: 'sense-banana',
                  topicId: 'topic-1',
                  entryCreated: true,
                },
              },
              {
                id: 'row-server-3',
                rowNumber: 3,
                status: 'SKIPPED',
                diagnostics: [],
              },
            ];

        return reply(route, {
          batchId: 'batch-test-1',
          status: 'SUCCEEDED',
          phase: 'COMMIT',
          revision: 2,
          previewHash: 'hash-preview-mock',
          policyVersion: 'text-import-v1',
          counts: {
            totalRows: total,
            COMMITTED_DRAFT: valid,
            SKIPPED: invalid,
            FAILED: 0,
          },
          progress: { selectedRows: valid, settledRows: total },
          topicId: 'topic-1',
          mediaStatus: 'NOT_REQUESTED',
          allowedActions: [],
          createdAt: time,
          updatedAt: stamp(),
          rows,
        });
      }
      if (
        /^\/content-imports\/[a-z0-9-]+\/retry$/.test(path) &&
        method === 'POST'
      ) {
        return reply(route, {
          batchId: 'batch-test-1',
          status: 'SUCCEEDED',
          phase: 'COMMIT',
          revision: 3,
          previewHash: 'hash-preview-mock',
          policyVersion: 'text-import-v1',
          counts: { totalRows: 3, COMMITTED_DRAFT: 3, SKIPPED: 0, FAILED: 0 },
          progress: { selectedRows: 3, settledRows: 3 },
          topicId: 'topic-1',
          mediaStatus: 'NOT_REQUESTED',
          allowedActions: [],
          createdAt: time,
          updatedAt: stamp(),
          rows: [
            {
              id: 'row-server-1',
              rowNumber: 1,
              status: 'COMMITTED_DRAFT',
              diagnostics: [],
              result: { entryId: 'entry-1', senseId: 'sense-1' },
            },
          ],
        });
      }
      if (path === '/enrichments/capabilities' && method === 'GET') {
        return reply(route, {
          enabled: true,
          mode: 'SYNTHETIC_TEST_ONLY',
          fields: [
            'headword',
            'ipa',
            'partOfSpeech',
            'definitionEn',
            'meaningVi',
            'exampleSentence',
            'cefrLevel',
          ],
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
        });
      }
      if (path === '/enrichments/lookup' && method === 'POST') {
        const bodyObj = body as {
          target?: {
            topicId?: string | null;
            entryId?: string;
            senseId?: string;
          };
        } | null;
        const target = bodyObj?.target;
        const isTopicless = !target?.topicId;

        return reply(route, {
          id: isTopicless ? null : 'proposal-mock-1',
          provider: 'SYNTHETIC',
          mode: 'SYNTHETIC_TEST_ONLY',
          target: {
            entryId: target?.entryId ?? 'entry-1',
            senseId: target?.senseId ?? null,
            topicId: target?.topicId ?? null,
          },
          targetHash: 'b'.repeat(64),
          revision: isTopicless ? null : 1,
          status: 'CANDIDATES_AVAILABLE',
          expired: false,
          failureCode: null,
          lookupOnly: isTopicless,
          transient: isTopicless,
          requiresTopicForApply: isTopicless,
          expiresAt: isTopicless ? null : '2026-10-28T00:00:00.000Z',
          decisions: [],
          candidates: [
            {
              id: 'sense-mock-1',
              providerSenseId: 'sense-mock-1',
              values: {
                headword: 'bank',
                partOfSpeech: 'noun',
                definitionEn:
                  'An institution where people invest or borrow money.',
                ipa: '/bæŋk/',
                cefrLevel: 'A1',
                exampleSentence: 'She deposited cash into her bank account.',
              },
              unavailable: ['meaningVi'],
              provenance: {
                definitionEn: {
                  provider: 'SYNTHETIC',
                  dataset: 'vocastep-authored-fixtures-v1',
                  sourceRef: 'fixture:bank:definitionEn',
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
                  evidence: 'Synthetic test candidate',
                },
              },
              review: 'NEEDS_REVIEW',
            },
            {
              id: 'sense-mock-unverified',
              providerSenseId: 'sense-mock-unverified',
              values: {
                headword: 'bank',
                partOfSpeech: 'noun',
                definitionEn: 'A financial establishment.',
              },
              unavailable: ['ipa', 'meaningVi', 'cefrLevel'],
              provenance: {
                definitionEn: {
                  provider: 'FREE_DICTIONARY',
                  dataset: 'free-dictionary-v1',
                  sourceRef: 'free:bank:1',
                  fetchedAt: '2026-10-21T00:00:00.000Z',
                  rights: {
                    verification: 'UNVERIFIED',
                    display: true,
                    persist: false,
                    redistribute: false,
                    commercial: false,
                    attribution: 'UNVERIFIED',
                  },
                  kind: 'heuristic_unverified',
                  evidence: 'Unverified license',
                },
              },
              review: 'NEEDS_REVIEW',
            },
          ],
        });
      }
      if (
        /^\/enrichments\/[a-z0-9-]+\/decide$/.test(path) &&
        method === 'POST'
      ) {
        return reply(route, {
          suggestionId: 'proposal-mock-1',
          status: body?.action === 'REJECT' ? 'REJECTED' : 'ACCEPTED',
          revision: 2,
          entryId: 'entry-1',
          senseId: 'sense-1',
          appliedFields: body?.fields ?? [],
          mode: 'SYNTHETIC_TEST_ONLY',
        });
      }
    }
    state.unexpected.push(method + ' ' + path);
    return route.fulfill({ status: 404, json: failure(404) });
  });
  return state;
}

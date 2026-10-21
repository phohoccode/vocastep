import { expect, test } from '@playwright/test';
import { adminApi } from '../src/lib/admin-api';
import { ApiClientError } from '../src/lib/api-client';
import { isAdminSense, isAdminEntrySummary } from '../src/lib/admin-types';
import {
  entryFixture,
  mediaFixture,
  senseFixture,
  topicFixture,
} from './admin-fixtures';

test('all 23 Admin operations match the controller paths, methods, envelopes and credentials', async () => {
  const previous = globalThis.fetch;
  const calls: { path: string; method: string; body: unknown }[] = [];
  const entry = entryFixture(),
    sense = senseFixture(),
    topic = topicFixture(),
    media = mediaFixture();
  const association = {
    topicId: topic.id,
    vocabularySenseId: sense.id,
    displayOrder: 1,
    note: null,
  };
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(String(input)),
      path = url.pathname.replace('/api/v1/admin/', '');
    const method = options.method ?? 'GET';
    calls.push({
      path: path + url.search,
      method,
      body: options.body
        ? (JSON.parse(String(options.body)) as unknown)
        : undefined,
    });
    expect(options.credentials).toBe('include');
    expect(options.cache).toBe('no-store');
    expect(new Headers(options.headers).get('Authorization')).toBe(
      'Bearer test-marker',
    );
    if (method === 'DELETE') return new Response(null, { status: 204 });
    const list = method === 'GET' && !path.includes('/');
    let data: unknown =
      path.includes('vocabulary-senses') || path.endsWith('/senses')
        ? sense
        : path.includes('/vocabulary')
          ? association
          : path.startsWith('vocabulary-entries')
            ? entry
            : path.startsWith('media-assets')
              ? media
              : topic;
    if (list) {
      if (path === 'vocabulary-entries')
        data = {
          ...entry,
          senses: entry.senses?.map((s) => ({
            id: s.id,
            meaningVi: s.meaningVi,
            cefrLevel: s.cefrLevel,
            status: s.status,
          })),
        };
      data = [data];
    }
    return Response.json({
      success: true,
      message: 'Test response',
      data,
      ...(list
        ? { meta: { page: 1, limit: 20, total: 1, totalPages: 1 } }
        : {}),
    });
  };
  try {
    const token = 'test-marker';
    await adminApi.topics(token, {
      level: 'A1',
      status: 'DRAFT',
      search: 'a & b',
      page: 1,
      limit: 20,
    });
    await adminApi.createTopic(token, {
      slug: 'editor-topic',
      title: 'Title',
      description: 'Description',
      cefrLevel: 'A1',
    });
    await adminApi.topic(token, topic.id);
    await adminApi.patchTopic(token, topic.id, { coverMediaId: null });
    for (const action of ['publish', 'unpublish', 'archive'] as const)
      await adminApi.topicAction(token, topic.id, action);
    await adminApi.attach(token, topic.id, {
      vocabularySenseId: sense.id,
      displayOrder: 1,
    });
    await adminApi.association(token, topic.id, sense.id, {
      displayOrder: 2,
      note: 'Edited',
    });
    await adminApi.detach(token, topic.id, sense.id);
    await adminApi.entries(token);
    await adminApi.createEntry(token, { headword: 'fixture' });
    await adminApi.entry(token, entry.id);
    await adminApi.patchEntry(token, entry.id, {
      ipa: '',
      pronunciationAudioId: null,
    });
    await adminApi.archiveEntry(token, entry.id);
    await adminApi.createSense(token, entry.id, {
      meaningVi: 'Nghĩa kiểm thử',
      cefrLevel: 'A1',
    });
    await adminApi.patchSense(token, sense.id, { imageMediaId: null });
    await adminApi.archiveSense(token, sense.id);
    await adminApi.media(token, { type: 'IMAGE', status: 'DRAFT' });
    await adminApi.createMedia(token, { type: 'IMAGE' });
    await adminApi.patchMedia(token, media.id, { source: 'Editor source' });
    await adminApi.approveMedia(token, media.id);
    await adminApi.rejectMedia(token, media.id, 'Review required');
    expect(calls.map((c) => [c.method, c.path])).toEqual([
      ['GET', 'topics?level=A1&status=DRAFT&search=a+%26+b&page=1&limit=20'],
      ['POST', 'topics'],
      ['GET', 'topics/topic-1'],
      ['PATCH', 'topics/topic-1'],
      ['POST', 'topics/topic-1/publish'],
      ['POST', 'topics/topic-1/unpublish'],
      ['POST', 'topics/topic-1/archive'],
      ['POST', 'topics/topic-1/vocabulary'],
      ['PATCH', 'topics/topic-1/vocabulary/sense-1'],
      ['DELETE', 'topics/topic-1/vocabulary/sense-1'],
      ['GET', 'vocabulary-entries'],
      ['POST', 'vocabulary-entries'],
      ['GET', 'vocabulary-entries/entry-1'],
      ['PATCH', 'vocabulary-entries/entry-1'],
      ['POST', 'vocabulary-entries/entry-1/archive'],
      ['POST', 'vocabulary-entries/entry-1/senses'],
      ['PATCH', 'vocabulary-senses/sense-1'],
      ['POST', 'vocabulary-senses/sense-1/archive'],
      ['GET', 'media-assets?type=IMAGE&status=DRAFT'],
      ['POST', 'media-assets'],
      ['PATCH', 'media-assets/media-1'],
      ['POST', 'media-assets/media-1/approve'],
      ['POST', 'media-assets/media-1/reject'],
    ]);
    expect(calls[8].body).toEqual({ displayOrder: 2, note: 'Edited' });
    expect(calls[9].body).toBeUndefined();
    expect(calls[13].body).toEqual({ ipa: '', pronunciationAudioId: null });
    expect(calls[22].body).toEqual({ reason: 'Review required' });
    for (const i of [4, 5, 6, 14, 17, 21]) expect(calls[i].body).toEqual({});
  } finally {
    globalThis.fetch = previous;
  }
});

test('Admin guards distinguish sense summaries and reject malformed nested entry data', async () => {
  const sense = senseFixture(),
    entry = entryFixture();
  const summary = {
    ...entry,
    senses: [
      {
        id: sense.id,
        meaningVi: sense.meaningVi,
        cefrLevel: sense.cefrLevel,
        status: sense.status,
      },
    ],
  };
  expect(isAdminEntrySummary(summary)).toBe(true);
  expect(isAdminEntrySummary({ ...summary, senses: [{ id: sense.id }] })).toBe(
    false,
  );
  expect(
    isAdminSense({
      ...sense,
      entry: {
        headword: 'untrusted',
        pronunciationAudio: { status: 'APPROVED' },
      },
    }),
  ).toBe(false);
  expect(isAdminSense({ ...sense, entry })).toBe(true);
  expect(() => adminApi.topic('test-marker', '../bad')).toThrow(ApiClientError);
});

test('adminApi.attach strictly conforms to note contract: omits note when undefined, null or whitespace; trims and includes note when non-empty string', async () => {
  const previous = globalThis.fetch;
  const calls: { body: unknown }[] = [];
  globalThis.fetch = async (_input, options = {}) => {
    calls.push({
      body: options.body ? JSON.parse(String(options.body)) : undefined,
    });
    return new Response(
      JSON.stringify({
        success: true,
        message: 'OK',
        data: {
          topicId: 'topic-1',
          vocabularySenseId: 'sense-1',
          displayOrder: 1,
          note: null,
        },
      }),
      { status: 201, headers: { 'Content-Type': 'application/json' } },
    );
  };

  try {
    // 1. Without note: note is completely absent
    await adminApi.attach('token', 'topic-1', {
      vocabularySenseId: 'sense-1',
      displayOrder: 1,
    });
    expect(calls[0].body).toEqual({
      vocabularySenseId: 'sense-1',
      displayOrder: 1,
    });
    expect('note' in (calls[0].body as Record<string, unknown>)).toBe(false);

    // 2. With valid string note: note is trimmed and included
    await adminApi.attach('token', 'topic-1', {
      vocabularySenseId: 'sense-1',
      displayOrder: 2,
      note: '  Ghi chú biên tập  ',
    });
    expect(calls[1].body).toEqual({
      vocabularySenseId: 'sense-1',
      displayOrder: 2,
      note: 'Ghi chú biên tập',
    });

    // 3. With note: null -> sanitized to absent (not null!)
    await adminApi.attach('token', 'topic-1', {
      vocabularySenseId: 'sense-1',
      displayOrder: 3,
      note: null,
    });
    expect(calls[2].body).toEqual({
      vocabularySenseId: 'sense-1',
      displayOrder: 3,
    });
    expect('note' in (calls[2].body as Record<string, unknown>)).toBe(false);

    // 4. With empty or whitespace string -> sanitized to absent
    await adminApi.attach('token', 'topic-1', {
      vocabularySenseId: 'sense-1',
      displayOrder: 4,
      note: '   ',
    });
    expect(calls[3].body).toEqual({
      vocabularySenseId: 'sense-1',
      displayOrder: 4,
    });
    expect('note' in (calls[3].body as Record<string, unknown>)).toBe(false);
  } finally {
    globalThis.fetch = previous;
  }
});


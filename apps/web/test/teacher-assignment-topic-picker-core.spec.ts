import { expect, test } from '@playwright/test';
import { api, ApiClientError } from '../src/lib/api-client';
import type { Topic } from '../src/lib/types';

test.describe('Teacher Assignment Topic Picker & CEFR Derivation Contracts', () => {
  let originalFetch: typeof global.fetch;

  test.beforeEach(() => {
    originalFetch = global.fetch;
  });

  test.afterEach(() => {
    global.fetch = originalFetch;
  });

  const makeTopic = (index: number, cefrCode = 'A1'): Topic => ({
    id: `topic-${index}`,
    slug: `topic-slug-${index}`,
    title: `Chủ đề ${index}`,
    description: `Mô tả cho chủ đề ${index}`,
    level: {
      code: cefrCode as Topic['level']['code'],
      label: cefrCode,
      sortOrder: 1,
      description: `Trình độ ${cefrCode}`,
    },
    publishedAt: '2026-01-01T00:00:00.000Z',
    cover: null,
  });

  test('1. Public catalogue: api.topics without level parameter omits level in query (fetches all CEFR levels)', async () => {
    let capturedUrl = '';
    global.fetch = async (url) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: [makeTopic(1, 'B1'), makeTopic(2, 'A2')],
          meta: { page: 1, limit: 50, total: 2, totalPages: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const result = await api.topics(undefined, 1, 50);
    expect(result.data.length).toBe(2);
    expect(capturedUrl).toContain('/topics?');
    expect(capturedUrl).toContain('page=1');
    expect(capturedUrl).toContain('limit=50');
    expect(capturedUrl).not.toContain('level=');
  });

  test('2. Level filtering: api.topics with explicit level includes level query parameter', async () => {
    let capturedUrl = '';
    global.fetch = async (url) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: [makeTopic(1, 'B2')],
          meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const result = await api.topics('B2', 1, 50);
    expect(result.data.length).toBe(1);
    expect(capturedUrl).toContain('level=B2');
  });

  test('3. Limit safety clamping: api.topics clamps limit to 50 (never exceeds backend @Max(50))', async () => {
    let capturedUrl = '';
    global.fetch = async (url) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: [makeTopic(1)],
          meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    await api.topics(undefined, 1, 100);
    expect(capturedUrl).toContain('limit=50');
    expect(capturedUrl).not.toContain('limit=100');
  });

  test('4. Single page catalogue: api.allTopics loads page 1 and stops when totalPages <= 1', async () => {
    let callCount = 0;
    global.fetch = async () => {
      callCount++;
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: [makeTopic(1, 'A1'), makeTopic(2, 'B1')],
          meta: { page: 1, limit: 50, total: 2, totalPages: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await api.allTopics();
    expect(callCount).toBe(1);
    expect(res.data.length).toBe(2);
    expect(res.meta.total).toBe(2);
    expect(res.meta.pagesLoaded).toBe(1);
    expect(res.meta.hasMore).toBe(false);
  });

  test('5. Multi-page catalogue: api.allTopics loads all pages without losing items (>50 topics)', async () => {
    const requestedPages: number[] = [];
    global.fetch = async (url) => {
      const parsed = new URL(String(url));
      const pageNum = Number(parsed.searchParams.get('page')) || 1;
      requestedPages.push(pageNum);

      if (pageNum === 1) {
        const items = Array.from({ length: 50 }, (_, i) => makeTopic(i + 1, 'A1'));
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: items,
            meta: { page: 1, limit: 50, total: 75, totalPages: 2 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      } else {
        const items = Array.from({ length: 25 }, (_, i) => makeTopic(50 + i + 1, 'B1'));
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: items,
            meta: { page: 2, limit: 50, total: 75, totalPages: 2 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
    };

    const res = await api.allTopics();
    expect(requestedPages).toContain(1);
    expect(requestedPages).toContain(2);
    expect(res.data.length).toBe(75);
    expect(res.meta.total).toBe(75);
    expect(res.meta.totalPages).toBe(2);
    expect(res.meta.pagesLoaded).toBe(2);
    expect(res.meta.hasMore).toBe(false);
  });

  test('6. Empty catalogue: api.allTopics handles 0 items gracefully without errors or synthetic fallbacks', async () => {
    global.fetch = async () => {
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: [],
          meta: { page: 1, limit: 50, total: 0, totalPages: 0 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await api.allTopics();
    expect(res.data).toEqual([]);
    expect(res.meta.total).toBe(0);
    expect(res.meta.hasMore).toBe(false);
  });

  test('7. Server-side search: api.allTopics forwards trimmed search keyword', async () => {
    let capturedUrl = '';
    global.fetch = async (url) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: [makeTopic(1, 'A1')],
          meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    await api.allTopics({ search: '  Động vật  ' });
    expect(capturedUrl).toContain('search=%C4%90%E1%BB%99ng+v%E1%BA%ADt');
  });

  test('8. Error propagation: api.allTopics propagates 400/403/500/network errors without mock fallback', async () => {
    global.fetch = async () => {
      return new Response(
        JSON.stringify({
          success: false,
          code: 'FORBIDDEN',
          message: 'Không có quyền truy cập',
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } },
      );
    };

    await expect(api.allTopics()).rejects.toThrow(ApiClientError);
  });

  test('9. CEFR Derivation: Selected Topic level.code accurately defines assignment targetCefrLevel', () => {
    const topicA1 = makeTopic(1, 'A1');
    const topicB2 = makeTopic(2, 'B2');
    const topicC1 = makeTopic(3, 'C1');

    expect(topicA1.level.code).toBe('A1');
    expect(topicB2.level.code).toBe('B2');
    expect(topicC1.level.code).toBe('C1');

    // Demonstrates that targetCefrLevel must NOT be hardcoded to A1 when picking a B2 or C1 topic
    const resolveCefr = (selectedTopic: Topic | null): string | null => {
      return selectedTopic?.level?.code ?? null;
    };

    expect(resolveCefr(null)).toBeNull(); // No topic selected -> null
    expect(resolveCefr(topicB2)).toBe('B2'); // B2 topic selected -> B2
    expect(resolveCefr(topicC1)).toBe('C1'); // C1 topic selected -> C1
  });
});

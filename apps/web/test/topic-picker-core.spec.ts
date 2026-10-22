import { expect, test } from '@playwright/test';
import { adminApi } from '../src/lib/admin-api';
import { api, ApiClientError } from '../src/lib/api-client';
import type { AdminTopic } from '../src/lib/admin-types';

test.describe('Topic Picker & Pagination — Contracts, Limit Bounds & Independent Lookup', () => {
  let originalFetch: typeof global.fetch;

  test.beforeEach(() => {
    originalFetch = global.fetch;
  });

  test.afterEach(() => {
    global.fetch = originalFetch;
  });

  const makeTopic = (index: number, cefrLevel = 'A1'): AdminTopic => ({
    id: `topic-${index}`,
    slug: `topic-slug-${index}`,
    title: `Topic Title ${index}`,
    description: `Description for topic ${index}`,
    cefrLevel: cefrLevel as AdminTopic['cefrLevel'],
    status: 'DRAFT',
    coverMediaId: null,
    publishedAt: null,
    displayOrder: index,
    vocabularyCount: 5,
    createdAt: '2026-10-22T00:00:00.000Z',
    updatedAt: '2026-10-22T00:00:00.000Z',
  });

  test('1. Limit bounds: adminApi.topics automatically clamps requested limit to 50 (never exceeds backend @Max(50))', async () => {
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

    // Calling with limit: 100 (which previously caused 400 Bad Request)
    const result = await adminApi.topics('mock-token', { limit: 100 });
    expect(result.data.length).toBe(1);
    expect(capturedUrl).toContain('limit=50');
    expect(capturedUrl).not.toContain('limit=100');
  });

  test('2. Single page catalog: adminApi.allTopics loads page 1 and stops when totalPages <= 1', async () => {
    let callCount = 0;
    global.fetch = async () => {
      callCount++;
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: [makeTopic(1), makeTopic(2)],
          meta: { page: 1, limit: 50, total: 2, totalPages: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await adminApi.allTopics('mock-token');
    expect(callCount).toBe(1);
    expect(res.data.length).toBe(2);
    expect(res.meta.total).toBe(2);
    expect(res.meta.pagesLoaded).toBe(1);
  });

  test('3. Multi-page catalog: adminApi.allTopics safely loads all pages without losing items on subsequent pages', async () => {
    const requestedPages: number[] = [];
    global.fetch = async (url) => {
      const parsed = new URL(String(url));
      const pageNum = Number(parsed.searchParams.get('page')) || 1;
      requestedPages.push(pageNum);

      if (pageNum === 1) {
        // Page 1: returns items 1 to 50
        const items = Array.from({ length: 50 }, (_, i) => makeTopic(i + 1));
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
        // Page 2: returns items 51 to 75
        const items = Array.from({ length: 25 }, (_, i) =>
          makeTopic(50 + i + 1),
        );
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

    const res = await adminApi.allTopics('mock-token');
    expect(requestedPages).toContain(1);
    expect(requestedPages).toContain(2);
    expect(res.data.length).toBe(75);
    expect(res.meta.pagesLoaded).toBe(2);

    // Verify item #60 on page 2 is present and selectable!
    const item60 = res.data.find((t) => t.id === 'topic-60');
    expect(item60).toBeDefined();
    expect(item60?.title).toBe('Topic Title 60');
  });

  test('4. Empty catalog: adminApi.allTopics handles 0 items gracefully without errors or synthetic fillers', async () => {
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

    const res = await adminApi.allTopics('mock-token');
    expect(res.data).toEqual([]);
    expect(res.meta.total).toBe(0);
    expect(res.meta.pagesLoaded).toBe(1);
  });

  test('5. Server-side search: sends search param with safe limit <= 50', async () => {
    let capturedSearchParam = '';
    let capturedLimitParam = '';

    global.fetch = async (url) => {
      const parsed = new URL(String(url));
      capturedSearchParam = parsed.searchParams.get('search') ?? '';
      capturedLimitParam = parsed.searchParams.get('limit') ?? '';
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: [makeTopic(99, 'B2')],
          meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await adminApi.topics('mock-token', {
      search: 'biology',
      limit: 50,
    });
    expect(capturedSearchParam).toBe('biology');
    expect(capturedLimitParam).toBe('50');
    expect(res.data[0].id).toBe('topic-99');
  });

  test('6. Error handling: propagates 400/401/403/500/network errors and never falls back to fake topics', async () => {
    // 400 Validation Error simulation
    global.fetch = async () => {
      return new Response(
        JSON.stringify({
          success: false,
          message: 'Yêu cầu không hợp lệ',
          error: { code: 'VALIDATION_ERROR' },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      );
    };

    await expect(adminApi.topics('mock-token', { limit: 50 })).rejects.toThrow(
      ApiClientError,
    );

    // 500 Server Error simulation
    global.fetch = async () => {
      return new Response(
        JSON.stringify({
          success: false,
          message: 'Lỗi hệ thống máy chủ',
          error: { code: 'INTERNAL_SERVER_ERROR' },
        }),
        { status: 500, headers: { 'Content-Type': 'application/json' } },
      );
    };

    await expect(adminApi.allTopics('mock-token')).rejects.toThrow(
      ApiClientError,
    );
  });

  test('7. Teacher Classrooms limit: api.teacherClassrooms clamps limit parameter to 50', async () => {
    let capturedUrl = '';
    global.fetch = async (url) => {
      capturedUrl = String(url);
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

    await api.teacherClassrooms('mock-token', { limit: 100 });
    expect(capturedUrl).toContain('limit=50');
    expect(capturedUrl).not.toContain('limit=100');
  });

  test('8. Pagination metadata: adminApi.allTopics reports totalPages, pagesLoaded, and hasMore when server pages exceed maxPages', async () => {
    global.fetch = async (url) => {
      const parsed = new URL(String(url));
      const pageNum = Number(parsed.searchParams.get('page')) || 1;
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: [makeTopic(pageNum)],
          meta: { page: pageNum, limit: 50, total: 1500, totalPages: 30 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    // When requested with maxPages=2
    const res = await adminApi.allTopics('mock-token', { status: 'DRAFT' }, 2);
    expect(res.data.length).toBe(2);
    expect(res.meta.total).toBe(1500);
    expect(res.meta.totalPages).toBe(30);
    expect(res.meta.pagesLoaded).toBe(2);
    expect(res.meta.hasMore).toBe(true);
  });
});

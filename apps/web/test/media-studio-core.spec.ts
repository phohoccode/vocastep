import { expect, test } from '@playwright/test';
import { adminApi } from '../src/lib/admin-api';
import { isPathAllowedForRole } from '../src/lib/role-routing';
import { mediaFixture } from './admin-fixtures';

test.describe('Media Studio Core — API Client & Search Contracts', () => {
  test('serializes multi-field search and filters correctly to /admin/media-assets', async () => {
    let capturedUrl = '';
    let capturedHeaders: Record<string, string> = {};

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedHeaders = (init?.headers as Record<string, string>) || {};
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: [],
          meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      // 1. Search with query + type + status + pagination
      await adminApi.media('test-token-123', {
        search: 'en-GB British Oxford',
        type: 'AUDIO',
        status: 'DRAFT',
        page: 2,
        limit: 20,
      });

      expect(capturedUrl).toContain('/admin/media-assets?');
      expect(capturedUrl).toContain('search=en-GB+British+Oxford');
      expect(capturedUrl).toContain('type=AUDIO');
      expect(capturedUrl).toContain('status=DRAFT');
      expect(capturedUrl).toContain('page=2');
      expect(capturedUrl).toContain('limit=20');
      expect(capturedHeaders.Authorization).toBe('Bearer test-token-123');

      // 2. Search with Vietnamese diacritics and special characters
      await adminApi.media('test-token-123', {
        search: 'Quả táo đỏ & Cambridge #1',
      });
      expect(capturedUrl).toContain(
        `search=${encodeURIComponent('Quả táo đỏ & Cambridge #1').replace(/%20/g, '+')}`,
      );

      // 3. Omits empty string filters
      await adminApi.media('test-token-123', {
        search: '',
        type: '',
        status: '',
        page: 1,
      });
      expect(capturedUrl).not.toContain('search=');
      expect(capturedUrl).not.toContain('type=');
      expect(capturedUrl).not.toContain('status=');
      expect(capturedUrl).toContain('page=1');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('media review actions target exact API endpoints without client auto-approval', async () => {
    const calls: { url: string; method: string; body?: unknown }[] = [];

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        method: init?.method || 'GET',
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      });
      return new Response(
        JSON.stringify({
          success: true,
          message: 'OK',
          data: mediaFixture('IMAGE'),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      await adminApi.approveMedia('token', 'media-1');
      expect(calls[0].url).toContain('/api/v1/admin/media-assets/media-1/approve');
      expect(calls[0].method).toBe('POST');
      expect(calls[0].body).toEqual({});

      await adminApi.rejectMedia('token', 'media-1', 'Bản quyền không rõ ràng');
      expect(calls[1].url).toContain('/api/v1/admin/media-assets/media-1/reject');
      expect(calls[1].method).toBe('POST');
      expect(calls[1].body).toEqual({ reason: 'Bản quyền không rõ ràng' });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('create media metadata sends payload with DRAFT status semantics', async () => {
    let capturedBody: unknown;

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedBody = init?.body ? JSON.parse(String(init.body)) : undefined;
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Created',
          data: mediaFixture('IMAGE'),
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      await adminApi.createMedia('token', {
        type: 'IMAGE',
        publicUrl: 'https://images.unsplash.com/photo-123',
        altText: 'Quả táo đỏ',
        source: 'Unsplash',
        license: 'Unsplash License',
        attribution: 'Photo by John on Unsplash',
      });

      expect(capturedBody).toEqual({
        type: 'IMAGE',
        publicUrl: 'https://images.unsplash.com/photo-123',
        altText: 'Quả táo đỏ',
        source: 'Unsplash',
        license: 'Unsplash License',
        attribution: 'Photo by John on Unsplash',
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('role-based access control restricts /admin/content/media to ADMIN only', () => {
    expect(isPathAllowedForRole('/admin/content/media', 'ADMIN')).toBe(true);
    expect(isPathAllowedForRole('/admin/content/media', 'STUDENT')).toBe(false);
    expect(isPathAllowedForRole('/admin/content/media', 'TEACHER')).toBe(false);
  });
});

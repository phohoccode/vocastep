import { expect, test } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { api, ApiClientError } from '../src/lib/api-client';
import { AuthSession } from '../src/lib/auth-session';
import { safeNextPath } from '../src/lib/safe-next';
import { loadLevels } from '../src/lib/catalogue';
import { isCefrCode } from '../src/lib/level-preference';
import type { AccessSession, Identity } from '../src/lib/types';

const user: Identity = {
  id: 'student',
  email: 'learner@example.test',
  displayName: 'Learner',
  role: 'STUDENT',
  learnerProfile: { selectedCefrLevel: null },
};
// Shape from auth.swagger.ts and API auth HTTP contract; these are test-only opaque markers.
const session: AccessSession = {
  user,
  accessToken: 'test-memory-marker',
  tokenType: 'Bearer',
  expiresIn: 900,
};
const unauthorized = () =>
  new ApiClientError(401, 'UNAUTHORIZED', 'Authentication is required');

test('safe next accepts internal query paths and rejects external/control/backslash redirects', () => {
  expect(safeNextPath('/topics/published?page=2')).toBe(
    '/topics/published?page=2',
  );
  for (const value of [
    'https://example.test',
    '//example.test',
    '/\\example.test',
    '/%5cexample.test',
    '/\n/example.test',
    'javascript:alert(1)',
  ])
    expect(safeNextPath(value)).toBeNull();
});

test('all seven allowed codes accepted; malformed saved preferences rejected', () => {
  for (const value of ['PRE_A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
    expect(isCefrCode(value)).toBe(true);
  for (const value of ['C3', '"B1"', '{}', '', null])
    expect(isCefrCode(value)).toBe(false);
});

test('client unwraps once, preserves meta, sends exact DTOs/credentials and handles 204', async () => {
  const previous = globalThis.fetch;
  const calls: { url: string; options?: RequestInit }[] = [];
  globalThis.fetch = async (input, options) => {
    calls.push({ url: String(input), options });
    if (String(input).endsWith('/logout'))
      return new Response(null, { status: 204 });
    if (String(input).endsWith('/login'))
      return Response.json({
        success: true,
        message: 'Signed in',
        data: session,
      });
    if (String(input).endsWith('/register') || String(input).endsWith('/me'))
      return Response.json({
        success: true,
        message: 'User retrieved',
        data: user,
      });
    return Response.json({
      success: true,
      message: 'Topics retrieved',
      data: [],
      meta: { page: 2, limit: 12, total: 0, totalPages: 0 },
    });
  };
  try {
    const result = await api.topics('B1', 2, 12, '  travel  ');
    expect(result).toEqual({
      data: [],
      meta: { page: 2, limit: 12, total: 0, totalPages: 0 },
    });
    const query = new URL(calls[0].url).searchParams;
    expect(Object.fromEntries(query)).toEqual({
      level: 'B1',
      page: '2',
      limit: '12',
      search: 'travel',
    });
    await api.login({ email: user.email, password: 'opaque-test-input' });
    await api.register({
      email: user.email,
      password: 'opaque-test-input',
      displayName: user.displayName,
    });
    await api.me('memory-only');
    expect(JSON.parse(String(calls[1].options?.body))).toEqual({
      email: user.email,
      password: 'opaque-test-input',
    });
    expect(Object.keys(JSON.parse(String(calls[2].options?.body)))).toEqual([
      'email',
      'password',
      'displayName',
    ]);
    expect(calls.every((call) => call.options?.credentials === 'include')).toBe(
      true,
    );
    expect(calls[0].options?.headers).not.toHaveProperty('Authorization');
    expect(calls[3].options?.headers).toHaveProperty(
      'Authorization',
      'Bearer memory-only',
    );
    expect(await api.logout()).toEqual({ data: undefined });
  } finally {
    globalThis.fetch = previous;
  }
});

test('client safely maps validation, status, request ID and malformed/network failures', async () => {
  const previous = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      Response.json(
        {
          success: false,
          message: 'Request validation failed',
          error: {
            code: 'VALIDATION_ERROR',
            details: [
              {
                field: 'email',
                codes: ['isEmail'],
                messages: ['Must be an email address'],
              },
            ],
          },
          requestId: 'validation-test',
        },
        { status: 400 },
      );
    await expect(api.login({ email: '', password: '' })).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      requestId: 'validation-test',
      details: [{ field: 'email', codes: ['isEmail'] }],
    });
    globalThis.fetch = async () =>
      new Response('raw-private-driver-detail', { status: 500 });
    await expect(api.levels()).rejects.toMatchObject({
      status: 500,
      message: 'Yêu cầu chưa thực hiện được.',
    });
    globalThis.fetch = async () => {
      throw new Error('private network detail');
    };
    await expect(api.levels()).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });
    globalThis.fetch = async () => Response.json({ data: [] });
    await expect(api.levels()).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  } finally {
    globalThis.fetch = previous;
  }
});

test('level catalogue requires the real seven API codes and never substitutes a fallback', async () => {
  const previous = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      Response.json({ success: true, data: [{ code: 'A1' }] });
    await expect(loadLevels()).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    });
  } finally {
    globalThis.fetch = previous;
  }
});

test('bootstrap is single-flight, validates /me and never persists tokens', async () => {
  let refreshes = 0;
  let meCalls = 0;
  const auth = new AuthSession({
    ...api,
    refresh: async () => {
      refreshes++;
      return { data: session };
    },
    me: async (token) => {
      expect(token).toBe(session.accessToken);
      meCalls++;
      return { data: user };
    },
  });
  await Promise.all([auth.bootstrap(), auth.bootstrap(), auth.bootstrap()]);
  expect(refreshes).toBe(1);
  expect(meCalls).toBe(1);
  expect(auth.getSnapshot()).toMatchObject({ status: 'authenticated', user });
  expect(auth.getSnapshot()).not.toHaveProperty('accessToken');
});

for (const status of [401, 503, 0]) {
  test(`bootstrap ${status} becomes anonymous after one attempt, no loop`, async () => {
    let count = 0;
    const auth = new AuthSession({
      ...api,
      refresh: async () => {
        count++;
        throw new ApiClientError(status, 'UNAVAILABLE', 'safe');
      },
    });
    await auth.bootstrap();
    await auth.bootstrap();
    expect(count).toBe(1);
    expect(auth.getSnapshot()).toMatchObject({
      status: 'anonymous',
      error: status === 401 ? null : { status },
    });
  });
}

test('failed login never authenticates; successful login can recover from failed bootstrap', async () => {
  let succeeds = false;
  const auth = new AuthSession({
    ...api,
    refresh: async () => {
      throw unauthorized();
    },
    login: async () => {
      if (!succeeds) throw unauthorized();
      return { data: session };
    },
  });
  await expect(
    auth.login({ email: user.email, password: 'test' }),
  ).rejects.toMatchObject({ status: 401 });
  expect(auth.getSnapshot().status).toBe('anonymous');
  succeeds = true;
  await auth.login({ email: user.email, password: 'test' });
  expect(auth.getSnapshot().status).toBe('authenticated');
});

test('concurrent 401s share one refresh and retry once with the successor', async () => {
  let refreshes = 0;
  const auth = new AuthSession({
    ...api,
    refresh: async () => {
      refreshes++;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return { data: { ...session, accessToken: `token-${refreshes}` } };
    },
    me: async () => ({ data: user }),
  });
  await auth.bootstrap();
  const tokens: string[] = [];
  const operation = async (token: string) => {
    tokens.push(token);
    if (token === 'token-1') throw unauthorized();
    return 'ok';
  };
  expect(
    await Promise.all([
      auth.authenticated(operation),
      auth.authenticated(operation),
    ]),
  ).toEqual(['ok', 'ok']);
  expect(refreshes).toBe(2);
  expect(tokens.filter((token) => token === 'token-2')).toHaveLength(2);
});

test('failed refresh or retry clears memory and cannot recursively refresh', async () => {
  for (const failRefresh of [true, false]) {
    let refreshes = 0;
    const auth = new AuthSession({
      ...api,
      refresh: async () => {
        if (++refreshes > 1 && failRefresh) throw unauthorized();
        return { data: session };
      },
      me: async () => ({ data: user }),
    });
    await auth.bootstrap();
    await expect(
      auth.authenticated(async () => {
        throw unauthorized();
      }),
    ).rejects.toMatchObject({ status: 401 });
    expect(refreshes).toBe(2);
    expect(auth.getSnapshot().status).toBe('anonymous');
    let called = false;
    await expect(
      auth.authenticated(async () => {
        called = true;
      }),
    ).rejects.toMatchObject({ status: 401 });
    expect(called).toBe(false);
  }
});

test('logout failure immediately clears memory and reports unconfirmed revocation', async () => {
  const auth = new AuthSession({
    ...api,
    refresh: async () => ({ data: session }),
    me: async () => ({ data: user }),
    logout: async () => {
      throw new Error('offline');
    },
  });
  await auth.bootstrap();
  expect(await auth.logout()).toEqual({ revoked: false });
  expect(auth.getSnapshot()).toMatchObject({ status: 'anonymous', user: null });
});

test('late refresh cannot restore a logged-out identity', async () => {
  let resolveRefresh: (value: { data: AccessSession }) => void = () =>
    undefined;
  let markStarted: () => void = () => undefined;
  const started = new Promise<void>((resolve) => {
    markStarted = resolve;
  });
  const auth = new AuthSession({
    ...api,
    refresh: () =>
      new Promise((resolve) => {
        resolveRefresh = resolve;
        markStarted();
      }),
    me: async () => ({ data: user }),
    logout: async () => ({ data: undefined }),
  });
  const bootstrap = auth.bootstrap();
  await started;
  const logout = auth.logout();
  resolveRefresh({ data: session });
  await Promise.all([bootstrap, logout]);
  expect(auth.getSnapshot().status).toBe('anonymous');
});

test('public topic fixture from content.e2e-spec preserves actual detail projection', async () => {
  const previous = globalThis.fetch;
  // Same Published/B1/null cover/two vocabulary senses fixture asserted by
  // apps/api/test/content.e2e-spec.ts: projects public details and absent media.
  const fixture = {
    id: 'topic',
    slug: 'published',
    title: 'Published',
    description: null,
    level: {
      code: 'B1',
      label: 'B1',
      sortOrder: 3,
      description: 'Express experiences and everyday opinions.',
    },
    publishedAt: '2026-01-01T00:00:00.000Z',
    cover: null,
    vocabularyCount: 2,
  };
  globalThis.fetch = async () =>
    Response.json({ success: true, message: 'Topic retrieved', data: fixture });
  try {
    expect((await api.topic('published')).data).toEqual(fixture);
  } finally {
    globalThis.fetch = previous;
  }
});

test('only the CEFR preference module writes local browser storage', () => {
  function files(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((item) =>
      item.isDirectory() ? files(join(dir, item.name)) : [join(dir, item.name)],
    );
  }
  for (const file of files(join(__dirname, '../src')).filter((file) =>
    /\.[tj]sx?$/.test(file),
  )) {
    const source = readFileSync(file, 'utf8');
    if (file.endsWith('level-preference.ts')) {
      expect(source).toContain('setItem(KEY, value)');
      expect(source).not.toContain('accessToken');
      continue;
    }
    expect(source, file).not.toMatch(
      /(?:localStorage|sessionStorage|indexedDB|document\.cookie)/,
    );
  }
});

import { randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:http';
import { createServer as createTcpServer } from 'node:net';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import { inspectDatabase } from './support/database-schema';
import { verifiedTestDatabaseService } from './support/database-client';
import {
  learningTestDatabase,
  learningTestDefault,
  assertLearningTarget,
} from './support/learning-test-database';
import type { PrismaService } from '../src/prisma/prisma.service';

const root = path.resolve(__dirname, '../..', '..');
const apiBase = 'http://localhost:3001/api/v1';
const origin = 'http://localhost:3000';
const isolatedOrigin = 'http://localhost:3112';
const isolatedName =
  process.env.VOCASTEP_LEARNING_TEST_DATABASE ?? learningTestDefault;
const runId = randomBytes(8).toString('hex');
const email = `smoke-${runId}@example.invalid`;
const password = `Voca-${randomBytes(18).toString('base64url')}!`;
const displayName = `Smoke ${runId}`;
const childPort = 3111;
const timeoutMs = 8_000;
let stage = 'local target safety';

type JsonRecord = Record<string, unknown>;
type HttpResult = { status: number; body: unknown; headers: Headers };

function record(value: unknown): JsonRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Expected JSON object');
  return value as JsonRecord;
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function request(
  base: string,
  route: string,
  init: RequestInit = {},
  cookie?: string,
  requestOrigin = base === apiBase ? origin : isolatedOrigin,
): Promise<HttpResult> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  headers.set('Origin', requestOrigin);
  if (init.body) headers.set('Content-Type', 'application/json');
  if (cookie) headers.set('Cookie', cookie);
  const response = await fetch(`${base}${route}`, {
    ...init,
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    body = undefined;
  }
  return { status: response.status, body, headers: response.headers };
}

function setCookie(result: HttpResult): string {
  const values = result.headers.getSetCookie();
  assert(values.length > 0, 'Expected a Set-Cookie header');
  const first = values[0];
  const pair = first.split(';', 1)[0];
  assert(
    pair.startsWith('vocastep_refresh='),
    'Unexpected refresh cookie name',
  );
  assert(
    /httponly/i.test(first) &&
      /path=\/api\/v1\/auth/i.test(first) &&
      /samesite=lax/i.test(first),
    'Refresh cookie flags failed',
  );
  return pair;
}

async function waitForHealth(base: string, child: ChildProcess): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < 20_000) {
    if (child.exitCode !== null)
      throw new Error('Isolated API exited before health');
    try {
      if ((await request(base, '/health')).status === 200) return;
    } catch {
      // Retry while Nest starts.
    }
    await delay(250);
  }
  throw new Error('Timed out waiting for isolated API health');
}

function launchIsolatedApi(databaseUrl: string): ChildProcess {
  const secret = randomBytes(48).toString('base64url');
  return spawn(process.execPath, [path.join(root, 'apps/api/dist/main.js')], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(childPort),
      WEB_ORIGIN: isolatedOrigin,
      DATABASE_URL: databaseUrl,
      AUTH_ENABLED: 'true',
      JWT_ACCESS_SECRET: secret,
      SWAGGER_ENABLED: 'false',
    },
    stdio: 'ignore',
    windowsHide: true,
  });
}

async function readOnlyApiChecks(): Promise<number> {
  let passed = 0;
  const health = await request(apiBase, '/health');
  const healthBody = record(health.body);
  assert(
    health.status === 200 && healthBody.success === true,
    'Health contract failed',
  );
  passed++;
  assert(
    health.headers.get('access-control-allow-origin') === origin &&
      health.headers.get('access-control-allow-credentials') === 'true',
    'CORS contract failed',
  );
  passed++;
  const levels = await request(apiBase, '/cefr-levels');
  const levelData = record(levels.body).data;
  assert(
    levels.status === 200 && Array.isArray(levelData) && levelData.length === 7,
    'CEFR contract failed',
  );
  assert(
    (levelData as JsonRecord[]).map((item) => item.code).join(',') ===
      'PRE_A1,A1,A2,B1,B2,C1,C2',
    'CEFR order failed',
  );
  passed++;
  const topics = await request(apiBase, '/topics?level=A1&page=1&limit=12');
  assert(
    topics.status === 200 && Array.isArray(record(topics.body).data),
    'Topics empty-state contract failed',
  );
  passed++;
  const invalid = await request(apiBase, '/topics?level=NOPE&page=1&limit=12');
  const invalidBody = record(invalid.body);
  assert(
    invalid.status === 400 && Array.isArray(record(invalidBody.error).details),
    'Validation error contract failed',
  );
  passed++;
  const anonymous = await request(apiBase, '/auth/me');
  assert(
    anonymous.status === 401 &&
      record(record(anonymous.body).error).code === 'UNAUTHORIZED',
    'Anonymous auth contract failed',
  );
  passed++;
  const missing = await request(apiBase, '/topics/missing-smoke-topic');
  assert(
    missing.status === 404 &&
      record(record(missing.body).error).code === 'NOT_FOUND',
    'Missing content contract failed',
  );
  passed++;
  return passed;
}

async function contentReadiness(service: PrismaService) {
  // Qualified SELECTs only against the existing dev schema. All writes use
  // the independently verified isolated schema and the run's exact learner ID.
  const topicRows = await service.client.$queryRaw<
    { count: bigint }[]
  >`SELECT COUNT(*) AS count FROM vocastep_dev.Topic WHERE status = 'PUBLISHED'`;
  const mediaRows = await service.client.$queryRaw<
    { count: bigint }[]
  >`SELECT COUNT(*) AS count FROM vocastep_dev.MediaAsset WHERE status = 'APPROVED'`;
  const draftRows = await service.client.$queryRaw<
    { slug: string }[]
  >`SELECT slug FROM vocastep_dev.Topic WHERE status = 'DRAFT' ORDER BY id LIMIT 10`;
  for (const { slug } of draftRows) {
    for (const suffix of ['', '/vocabulary-preview']) {
      const response = await request(
        apiBase,
        `/topics/${encodeURIComponent(slug)}${suffix}`,
      );
      assert(response.status === 404, 'Existing draft content was exposed');
    }
  }
  return {
    topics: Number(topicRows[0].count),
    media: Number(mediaRows[0].count),
    hiddenDraftChecks: draftRows.length * 2,
  };
}

async function authChecks(
  base: string,
): Promise<{ userId: string; passed: number }> {
  let passed = 0;
  const badOrigin = await request(
    base,
    '/auth/register',
    { method: 'POST', body: JSON.stringify({ email, password, displayName }) },
    undefined,
    'https://foreign.example.invalid',
  );
  assert(badOrigin.status === 403, 'Untrusted Origin was accepted');
  passed++;
  const registered = await request(base, '/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, displayName }),
  });
  assert(registered.status === 201, 'Registration failed');
  const identity = record(record(registered.body).data);
  assert(
    typeof identity.id === 'string' && identity.role === 'STUDENT',
    'Registration identity contract failed',
  );
  passed++;
  const wrong = await request(base, '/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password: `${password}wrong` }),
  });
  assert(wrong.status === 401, 'Wrong password was accepted');
  passed++;
  const login = await request(base, '/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  assert(login.status === 200, 'Login failed');
  const loginData = record(record(login.body).data);
  assert(
    typeof loginData.accessToken === 'string' &&
      loginData.tokenType === 'Bearer',
    'Login token contract failed',
  );
  const cookie = setCookie(login);
  passed += 2;
  const token = loginData.accessToken;
  const admin = await request(base, '/admin/topics', {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert(admin.status === 403, 'STUDENT accessed ADMIN content');
  passed++;
  const me = await request(base, '/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert(
    me.status === 200 && record(record(me.body).data).id === identity.id,
    'Authenticated me failed',
  );
  passed++;
  const refresh = await request(
    base,
    '/auth/refresh',
    { method: 'POST', body: '{}' },
    cookie,
  );
  assert(refresh.status === 200, 'Refresh failed');
  const rotatedCookie = setCookie(refresh);
  assert(rotatedCookie !== cookie, 'Refresh token did not rotate');
  passed++;
  const logout = await request(
    base,
    '/auth/logout',
    { method: 'POST', body: '{}' },
    rotatedCookie,
  );
  assert(logout.status === 204, 'Logout failed');
  const afterLogout = await request(
    base,
    '/auth/refresh',
    { method: 'POST', body: '{}' },
    rotatedCookie,
  );
  assert(afterLogout.status === 401, 'Refresh after logout was accepted');
  passed++;
  const replay = await request(
    base,
    '/auth/refresh',
    { method: 'POST', body: '{}' },
    cookie,
  );
  assert(replay.status === 401, 'Old refresh token was accepted');
  passed++;
  return { userId: identity.id, passed };
}

/** Real Chromium HTTP cookie/CORS probe; no application UI or five-activity claim. */
async function browserCookieProbe(base: string): Promise<number> {
  // Resolve the existing web dependency without adding it to the API package.
  interface Cookie {
    name: string;
    value: string;
    httpOnly: boolean;
    path: string;
    sameSite: string;
    secure: boolean;
  }
  interface Page {
    setDefaultTimeout(ms: number): void;
    setDefaultNavigationTimeout(ms: number): void;
    goto(url: string): Promise<unknown>;
    evaluate<T, A>(fn: (arg: A) => Promise<T>, arg: A): Promise<T>;
  }
  interface Context {
    newPage(): Promise<Page>;
    cookies(): Promise<Cookie[]>;
  }
  interface Browser {
    newContext(): Promise<Context>;
    close(): Promise<void>;
  }
  interface Playwright {
    chromium: { launch(): Promise<Browser> };
  }
  const web = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end('<!doctype html><title>VocaStep HTTP probe</title>');
  });
  await new Promise<void>((resolve, reject) => {
    web.once('error', reject);
    web.listen(3112, '127.0.0.1', resolve);
  });
  const webRequire = createRequire(path.join(root, 'apps/web/package.json'));
  const { chromium } = webRequire('@playwright/test') as Playwright;
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    browser = await chromium.launch();
    const context = await browser.newContext(); // No trace/video/storage-state artifacts.
    const page = await context.newPage();
    page.setDefaultTimeout(timeoutMs);
    page.setDefaultNavigationTimeout(timeoutMs);
    await page.goto(isolatedOrigin);
    const login = await page.evaluate(
      async ({ base, email, password }) => {
        const response = await fetch(`${base}/auth/login`, {
          method: 'POST',
          credentials: 'include',
          signal: AbortSignal.timeout(8000),
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        return {
          status: response.status,
          hidden: !document.cookie.includes('vocastep_refresh'),
        };
      },
      { base, email, password },
    );
    assert(
      login.status === 200 && login.hidden,
      'Browser login/cookie visibility failed',
    );
    const before = (await context.cookies()).find(
      (item) => item.name === 'vocastep_refresh',
    );
    assert(
      before?.httpOnly &&
        before.path === '/api/v1/auth' &&
        before.sameSite === 'Lax' &&
        !before.secure,
      'Local browser cookie flags failed',
    );
    const refreshed = await page.evaluate(async (base) => {
      return (
        await fetch(`${base}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          signal: AbortSignal.timeout(8000),
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        })
      ).status;
    }, base);
    const after = (await context.cookies()).find(
      (item) => item.name === 'vocastep_refresh',
    );
    assert(
      refreshed === 200 && after && after.value !== before.value,
      'Browser refresh/rotation failed',
    );
    const loggedOut = await page.evaluate(async (base) => {
      const options: RequestInit = {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      };
      const logout = await fetch(`${base}/auth/logout`, {
        ...options,
        signal: AbortSignal.timeout(8000),
      });
      const refresh = await fetch(`${base}/auth/refresh`, {
        ...options,
        signal: AbortSignal.timeout(8000),
      });
      return { logout: logout.status, refresh: refresh.status };
    }, base);
    assert(
      loggedOut.logout === 204 && loggedOut.refresh === 401,
      'Browser logout/refresh failed',
    );
    assert(
      !(await context.cookies()).some(
        (item) => item.name === 'vocastep_refresh',
      ),
      'Browser refresh cookie survived logout',
    );
    return 5;
  } finally {
    try {
      await browser?.close();
    } finally {
      await new Promise<void>((resolve) => web.close(() => resolve()));
    }
  }
}

async function assertFreePort(port: number): Promise<void> {
  const server = createTcpServer();
  await new Promise<void>((resolve, reject) => {
    server.once('error', () =>
      reject(new Error('Smoke port unavailable; existing process preserved')),
    );
    server.listen(port, () => server.close(() => resolve()));
  });
}

async function cleanup(service: PrismaService, userId: string): Promise<void> {
  await assertLearningTarget(service);
  await service.client.$transaction(async (tx) => {
    const owned = await tx.user.findFirst({
      where: { id: userId, email, role: 'STUDENT', displayName },
    });
    assert(owned, 'Fixture identity changed; cleanup refused');
    assert(
      (await tx.learningSession.count({ where: { userId } })) === 0,
      'Unexpected learner sessions; cleanup refused',
    );
    await tx.refreshTokenSession.deleteMany({ where: { userId } });
    await tx.learnerProfile.deleteMany({ where: { userId } });
    await tx.user.delete({ where: { id: userId, email } });
  });
}

async function main(): Promise<void> {
  assert(
    process.env.NODE_ENV !== 'production',
    'Production smoke execution refused',
  );
  assert(
    !existsSync(path.join(root, '.env')),
    'Root .env present; implicit child configuration refused',
  );
  assert(
    existsSync(path.join(root, 'apps/api/dist/main.js')),
    'Build API before smoke',
  );
  await assertFreePort(childPort);
  await assertFreePort(3112);
  process.env.NODE_ENV = 'test';
  process.env.VOCASTEP_DB_MODE = 'learning-test';
  process.env.VOCASTEP_LEARNING_TEST_DATABASE = isolatedName;
  // External exact-name confirmation is mandatory; never self-confirm a write target.
  const databaseUrl = learningTestDatabase(process.env).toString();
  const db = await verifiedTestDatabaseService();
  let child: ChildProcess | undefined;
  let writeStarted = false;
  try {
    stage = 'isolated schema preflight';
    await inspectDatabase(db, 'test', false);
    stage = 'local read-only API and editorial readiness';
    const readiness = await contentReadiness(db);
    const readOnlyPassed = await readOnlyApiChecks();
    child = launchIsolatedApi(databaseUrl);
    await waitForHealth(`http://localhost:${childPort}/api/v1`, child);
    assert(child.exitCode === null, 'Owned API stopped before writes');
    writeStarted = true;
    stage = 'isolated authentication';
    const auth = await authChecks(`http://localhost:${childPort}/api/v1`);
    stage = 'Chromium HTTP cookie/CORS';
    const browserPassed = await browserCookieProbe(
      `http://localhost:${childPort}/api/v1`,
    );
    console.log(`PASS read-only API checks: ${readOnlyPassed}`);
    console.log(
      `PASS existing draft detail/preview hidden checks: ${readiness.hiddenDraftChecks}`,
    );
    console.log(`PASS isolated authentication checks: ${auth.passed}`);
    console.log(`PASS real Chromium HTTP cookie/CORS checks: ${browserPassed}`);
    console.log(
      `CONTENT_READINESS published_topics=${readiness.topics} approved_media=${readiness.media}`,
    );
    if (readiness.topics === 0 || readiness.media === 0)
      console.log(
        'BLOCKED real learning journey: no approved published topic/media',
      );
    else
      console.log(
        'NOT RUN real learning journey: dedicated editorial/media readiness and five-activity E2E required',
      );
  } finally {
    const failedStage = stage;
    stage = 'owned child shutdown and exact fixture cleanup';
    if (child) {
      child.kill();
      await delay(300);
      if (child.exitCode === null) child.kill('SIGKILL');
      const deadline = Date.now() + 5000;
      while (
        child.exitCode === null &&
        child.signalCode === null &&
        Date.now() < deadline
      )
        await delay(100);
      assert(
        child.exitCode !== null || child.signalCode !== null,
        'Owned API child did not stop; cleanup refused',
      );
    }
    try {
      if (writeStarted) {
        await assertLearningTarget(db);
        // Recover the run's exact unique fixture ID even if registration's response was lost.
        const owned = await db.client.user.findUnique({
          where: { email },
          select: { id: true },
        });
        if (owned) await cleanup(db, owned.id);
      }
      await inspectDatabase(db, 'test', false);
      console.log(
        'PASS isolated identity, migration checksums and empty-schema cleanup',
      );
      stage = failedStage;
    } finally {
      await db.onModuleDestroy();
    }
  }
}

main().catch(() => {
  // Driver/HTTP exceptions can contain private configuration. Never dump them.
  console.error(
    `FAIL real API smoke at ${stage}; private diagnostics suppressed`,
  );
  process.exitCode = 1;
});

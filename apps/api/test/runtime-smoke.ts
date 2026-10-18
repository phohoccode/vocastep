import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { once } from 'node:events';
import { testDatabaseService } from './support/database-client';
import { xamppDatabase } from './support/xampp-database';
import { inspectDatabase } from './support/database-schema';
import { JwtService } from '@nestjs/jwt';
import { validateEnvironment } from '../src/config/environment';

const root = path.resolve(__dirname, '../../..');
const origin = 'http://localhost:3000';
let stage = 'target guard';

function requireCondition(condition: unknown): asserts condition {
  if (!condition)
    throw new Error('Runtime assertion failed; sensitive details suppressed.');
}

async function launch(
  env: NodeJS.ProcessEnv,
): Promise<{ child: ChildProcess; base: string }> {
  const reservation = createServer();
  reservation.listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const address = reservation.address();
  requireCondition(address && typeof address === 'object');
  const port = address.port;
  await new Promise<void>((resolve, reject) =>
    reservation.close((error) => (error ? reject(error) : resolve())),
  );
  const child = spawn(
    process.execPath,
    [path.join(root, 'apps/api/dist/main.js')],
    {
      cwd: root,
      env: { ...env, PORT: String(port) },
      stdio: 'ignore',
      windowsHide: true,
    },
  );
  const base = `http://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < 80; attempt++) {
    if (child.exitCode !== null)
      throw new Error('Smoke child exited before readiness.');
    try {
      const response = await fetch(`${base}/api/v1/health`, {
        signal: AbortSignal.timeout(1000),
      });
      if (response.status === 200) return { child, base };
    } catch {
      /* Bounded readiness only; never emit request/connection errors. */
    }
    await delay(100);
  }
  await stop(child);
  throw new Error('Smoke readiness timed out.');
}

async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  child.kill();
  await Promise.race([exited, delay(5000)]);
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGKILL');
    await exited;
  }
}

async function main(): Promise<void> {
  const target = xamppDatabase(process.env);
  process.env.VOCASTEP_DB_MODE = 'xampp';
  const db = testDatabaseService();
  const email = `runtime-${randomBytes(12).toString('hex')}@example.test`;
  const password = randomBytes(24).toString('base64url');
  requireCondition(!existsSync(path.join(root, '.env')));
  const env = { ...process.env };
  delete env.DATABASE_URL;
  delete env.DATABASE_URL_TEST;
  delete env.JWT_ACCESS_SECRET;
  const secret = randomBytes(48).toString('base64url');
  let running: ChildProcess | undefined;
  let adminId: string | undefined;
  let topicId: string | undefined;
  try {
    await inspectDatabase(db, 'test', true);
    stage = 'no-DB production health';
    const disabled = await launch({
      ...env,
      NODE_ENV: 'production',
      WEB_ORIGIN: 'https://web.example.test',
      AUTH_ENABLED: 'false',
      SWAGGER_ENABLED: 'false',
    });
    running = disabled.child;
    const catalogue = await fetch(`${disabled.base}/api/v1/cefr-levels`);
    requireCondition(catalogue.status === 200);
    const catalogBody: unknown = await catalogue.json();
    requireCondition(
      catalogBody &&
        typeof catalogBody === 'object' &&
        'data' in catalogBody &&
        Array.isArray(catalogBody.data) &&
        catalogBody.data.length === 7,
    );
    requireCondition(
      (await fetch(`${disabled.base}/api/docs-json`)).status === 404,
    );
    requireCondition(
      (await fetch(`${disabled.base}/api/v1/auth/me`)).status === 503,
    );
    requireCondition(
      (await fetch(`${disabled.base}/api/v1/admin/topics`)).status === 503,
    );
    await stop(running);
    running = undefined;
    console.log(
      'PASS: production health and seven-band catalogue without DB/auth secret; auth disabled 503 and Swagger 404.',
    );

    stage = 'enabled auth health without DB';
    const noDb = await launch({
      ...env,
      NODE_ENV: 'test',
      WEB_ORIGIN: origin,
      AUTH_ENABLED: 'true',
      JWT_ACCESS_SECRET: secret,
    });
    running = noDb.child;
    const unavailable = await fetch(`${noDb.base}/api/v1/auth/login`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    requireCondition(unavailable.status === 503);
    await stop(running);
    running = undefined;
    console.log(
      'PASS: auth-enabled health without DB; dependent login fails safely with 503.',
    );

    stage = 'DB auth runtime';
    const local = await launch({
      ...env,
      NODE_ENV: 'test',
      WEB_ORIGIN: origin,
      AUTH_ENABLED: 'true',
      JWT_ACCESS_SECRET: secret,
      DATABASE_URL: target.toString(),
      SWAGGER_ENABLED: 'true',
    });
    running = local.child;
    const post = (route: string, body: object, cookie?: string) =>
      fetch(`${local.base}/api/v1/auth/${route}`, {
        method: 'POST',
        headers: {
          Origin: origin,
          'Content-Type': 'application/json',
          'X-Request-ID': 'auth-runtime-smoke',
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: JSON.stringify(body),
      });
    const registered = await post('register', {
      email,
      password,
      displayName: 'Runtime fixture',
    });
    requireCondition(registered.status === 201);
    const login = await post('login', { email, password });
    requireCondition(
      login.status === 200 &&
        login.headers.get('x-request-id') === 'auth-runtime-smoke',
    );
    const body: unknown = await login.json();
    requireCondition(
      body &&
        typeof body === 'object' &&
        'data' in body &&
        body.data &&
        typeof body.data === 'object' &&
        'accessToken' in body.data &&
        typeof body.data.accessToken === 'string',
    );
    const token = body.data.accessToken;
    const cookie = login.headers.get('set-cookie')?.split(';')[0];
    requireCondition(cookie);
    requireCondition(
      (
        await fetch(`${local.base}/api/v1/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        })
      ).status === 200,
    );
    const rotated = await post('refresh', {}, cookie);
    requireCondition(rotated.status === 200);
    const next = rotated.headers.get('set-cookie')?.split(';')[0];
    requireCondition(next && next !== cookie);
    stage = 'built admin authorization and draft publication gate';
    requireCondition(
      (await fetch(`${local.base}/api/v1/admin/topics`)).status === 401,
    );
    requireCondition(
      (
        await fetch(`${local.base}/api/v1/admin/topics`, {
          headers: { Authorization: `Bearer ${token}` },
        })
      ).status === 403,
    );
    adminId = randomBytes(12).toString('hex');
    await db.client.user.create({
      data: {
        id: adminId,
        email: `runtime-admin-${adminId}@example.test`,
        displayName: 'Ephemeral smoke administrator',
        passwordHash: 'disabled-test-account',
        role: 'ADMIN',
      },
    });
    const adminSettings = validateEnvironment({
      NODE_ENV: 'test',
      AUTH_ENABLED: 'true',
      JWT_ACCESS_SECRET: secret,
    }).AUTH;
    requireCondition(adminSettings);
    const adminToken = await new JwtService().signAsync(
      { tokenUse: 'access' },
      {
        secret,
        subject: adminId,
        issuer: adminSettings.issuer,
        audience: adminSettings.audience,
        expiresIn: 60,
      },
    );
    const topicSlug = `runtime-${randomBytes(8).toString('hex')}`;
    const created = await fetch(`${local.base}/api/v1/admin/topics`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        Origin: origin,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        slug: topicSlug,
        title: 'Runtime fixture',
        description: 'Isolated runtime fixture only',
        cefrLevel: 'A1',
      }),
    });
    requireCondition(created.status === 201);
    const createdBody: unknown = await created.json();
    requireCondition(
      createdBody &&
        typeof createdBody === 'object' &&
        'data' in createdBody &&
        createdBody.data &&
        typeof createdBody.data === 'object' &&
        'id' in createdBody.data &&
        typeof createdBody.data.id === 'string',
    );
    topicId = createdBody.data.id;
    requireCondition(
      (await fetch(`${local.base}/api/v1/topics/${topicSlug}`)).status === 404,
    );
    const blockedPublish = await fetch(
      `${local.base}/api/v1/admin/topics/${topicId}/publish`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          Origin: origin,
          'Content-Type': 'application/json',
        },
        body: '{}',
      },
    );
    requireCondition(blockedPublish.status === 400);
    requireCondition((await post('logout', {}, next)).status === 204);
    requireCondition((await post('refresh', {}, next)).status === 401);
    const docs = await fetch(`${local.base}/api/docs-json`);
    requireCondition(docs.status === 200);
    const schema: unknown = await docs.json();
    requireCondition(
      schema &&
        typeof schema === 'object' &&
        'paths' in schema &&
        schema.paths &&
        typeof schema.paths === 'object' &&
        '/api/v1/auth/register' in schema.paths,
    );
    requireCondition('/api/v1/admin/topics' in schema.paths);
    console.log(
      'PASS: built API auth round trip, ADMIN401/STUDENT403/ADMIN201, draft-hidden404, publication gate400, request ID and development OpenAPI.',
    );
  } finally {
    if (running) await stop(running);
    await (async () => {
      if (topicId) await db.client.topic.deleteMany({ where: { id: topicId } });
      if (adminId) {
        const audits = await db.client.auditLog.findMany({
          where: { actorId: adminId },
          select: { id: true },
        });
        await db.client.auditLog.deleteMany({
          where: { id: { in: audits.map((a) => a.id) } },
        });
        await db.client.user.deleteMany({ where: { id: adminId } });
      }
      const users = await db.client.user.findMany({
        where: { email },
        select: { id: true },
      });
      const ids = users.map((user) => user.id);
      await db.client.$transaction([
        db.client.refreshTokenSession.deleteMany({
          where: { userId: { in: ids } },
        }),
        db.client.learnerProfile.deleteMany({ where: { userId: { in: ids } } }),
        db.client.user.deleteMany({ where: { id: { in: ids }, email } }),
      ]);
    })()
      .catch(() => {
        throw new Error('Runtime fixture cleanup failed.');
      })
      .finally(() => db.onModuleDestroy());
  }
  console.log(
    "PASS: smoke child processes stopped and only this run's records removed.",
  );
}

void main().catch(() => {
  console.error(
    `FAIL: runtime smoke at ${stage}; sensitive details suppressed.`,
  );
  process.exitCode = 1;
});

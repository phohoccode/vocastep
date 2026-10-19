/* AppModule must load only after child env overrides, using ts-node's CJS hook. */
/* eslint-disable @typescript-eslint/no-require-imports */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  realpathSync,
} from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { randomBytes, createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { setTimeout } from 'node:timers/promises';
import { ConfigService } from '@nestjs/config';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { loadR2SmokeEnvironment } from '../src/media/r2-smoke-environment';
import { smokeSettings } from '../src/media/r2-smoke';
import { validateEnvironment } from '../src/config/environment';
import { prismaPreflightTarget } from '../src/config/prisma-command-policy';
import { PrismaService } from '../src/prisma/prisma.service';
import { PasswordService } from '../src/auth/password.service';
import { storageScope } from '../src/media/media.service';
import { StorageProvider } from '../src/media/storage.provider';
import { LocalE2eStorage } from './support/local-e2e-storage';
import { inspectDatabase } from './support/database-schema';
import {
  assertLearningServer,
  type LearningServerIdentity,
} from './support/learning-test-database';
import {
  assertManifest,
  isolatedDatabase,
  runDirectory,
  type LocalE2eManifest,
} from './support/local-e2e-guard';
import type { Environment } from '../src/config/environment';

const root = path.resolve(__dirname, '../../..');
const apiRoot = path.join(root, 'apps/api');
const entry = path.join(apiRoot, 'scripts/local-e2e.cjs');
const label = 'LOCAL E2E TEST ONLY - NOT PRODUCTION LEARNING CONTENT';
function stage(name: string) {
  console.log(`Local E2E stage: ${name}`);
}
function write(dir: string, name: string, value: unknown) {
  writeFileSync(path.join(dir, name), JSON.stringify(value, null, 2) + '\n', {
    mode: 0o600,
  });
}
function save(dir: string, m: LocalE2eManifest) {
  assertManifest(m);
  write(dir, 'manifest.json', m);
}
function load(run: string) {
  const dir = runDirectory(root, run);
  if (realpathSync(dir) !== dir)
    throw new Error('Linked run directory refused.');
  const m: unknown = JSON.parse(
    readFileSync(path.join(dir, 'manifest.json'), 'utf8'),
  );
  assertManifest(m);
  if (m.runId !== run) throw new Error('Run identity mismatch.');
  return { dir, m };
}
function configuration(m: LocalE2eManifest) {
  const source = loadR2SmokeEnvironment();
  if (source.NODE_ENV === 'production') throw new Error('Production refused.');
  const { storage, prefix } = smokeSettings(source);
  if (storageScope(storage) !== m.storageIdentity || prefix !== m.storagePrefix)
    throw new Error('Storage configuration changed; review required.');
  const url = isolatedDatabase(
    typeof source.DATABASE_URL === 'string' ? source.DATABASE_URL : undefined,
    m.databaseName,
  );
  url.hostname = '127.0.0.1';
  const input = {
    ...source,
    NODE_ENV: 'development',
    PORT: '3113',
    WEB_ORIGIN: m.webOrigin,
    DATABASE_URL: url.toString(),
    AUTH_ENABLED: 'true',
    JWT_ACCESS_SECRET: m.jwtSecret,
    JWT_ACCESS_ISSUER: `local-e2e-${m.runId}`,
    JWT_ACCESS_AUDIENCE: `local-e2e-${m.runId}`,
    SWAGGER_ENABLED: 'true',
    MEDIA_PUBLIC_BASE_URL: `${m.apiOrigin}/api/v1/media-assets`,
  };
  return { input, env: validateEnvironment(input), url };
}
function service(env: Environment) {
  return new PrismaService(new ConfigService<Environment, true>(env));
}
async function verifyDb(db: PrismaService, m: LocalE2eManifest) {
  const rows = await db.client.$queryRaw<
    LearningServerIdentity[]
  >`SELECT VERSION() AS version, DATABASE() AS databaseName, @@port AS port`;
  if (rows.length !== 1) throw new Error('DB identity unavailable.');
  assertLearningServer(rows[0], m.databaseName);
  const history = await db.client.$queryRaw<
    { name: string; checksum: string; complete: number }[]
  >`
    SELECT migration_name AS name, checksum, (finished_at IS NOT NULL AND rolled_back_at IS NULL) AS complete FROM _prisma_migrations`;
  const sql = path.join(apiRoot, 'prisma/migrations');
  const { readdirSync } = await import('node:fs');
  const expected = readdirSync(sql, { withFileTypes: true })
    .filter((x) => x.isDirectory())
    .map((x) => x.name);
  if (history.length !== expected.length || expected.length !== 6)
    throw new Error('Migration history incomplete.');
  for (const item of history) {
    if (
      !expected.includes(item.name) ||
      !Number(item.complete) ||
      createHash('sha256')
        .update(readFileSync(path.join(sql, item.name, 'migration.sql')))
        .digest('hex') !== item.checksum
    )
      throw new Error('Migration checksum mismatch.');
  }
}
async function portFree(port: number) {
  for (const host of ['127.0.0.1', '::1'])
    await new Promise<void>((resolve, reject) => {
      const s = net.createServer();
      s.once('error', reject);
      s.listen(port, host, () => s.close((e) => (e ? reject(e) : resolve())));
    });
}
async function request(
  m: LocalE2eManifest,
  route: string,
  body?: unknown,
  token?: string,
) {
  const response = await fetch(m.apiOrigin + '/api/v1' + route, {
    method: body === undefined ? 'GET' : 'POST',
    redirect: 'error',
    headers: {
      Origin: m.webOrigin,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(8000),
  });
  const value: unknown = response.status === 204 ? null : await response.json();
  return { response, value };
}
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object';
}
function data(value: unknown) {
  if (!record(value) || !record(value.data))
    throw new Error('Unexpected API envelope.');
  return value.data;
}
async function marker(m: LocalE2eManifest) {
  const r = await fetch(m.apiOrigin + '/__local-e2e', {
    redirect: 'error',
    signal: AbortSignal.timeout(2000),
  });
  const v: unknown = await r.json();
  if (
    r.status !== 200 ||
    !record(v) ||
    v.runId !== m.runId ||
    v.databaseName !== m.databaseName ||
    v.storage !== 'real-r2-isolated-prefix'
  )
    throw new Error('Active API is not this isolated run.');
}
async function smoke(m: LocalE2eManifest, dir: string, register: boolean) {
  await marker(m);
  const results: string[] = [];
  const health = await request(m, '/health');
  if (health.response.status !== 200 || data(health.value).status !== 'ok')
    throw new Error('Health failed.');
  results.push('health200');
  const levels = await request(m, '/cefr-levels');
  if (
    levels.response.status !== 200 ||
    !record(levels.value) ||
    !Array.isArray(levels.value.data) ||
    levels.value.data.length !== 7
  )
    throw new Error('Levels failed.');
  results.push('sevenLevels200');
  if (register) {
    const r = await request(m, '/auth/register', m.accounts.student);
    if (r.response.status !== 201 || data(r.value).role !== 'STUDENT')
      throw new Error('Student registration failed.');
    results.push('studentRegistration201');
    const rejected = await request(m, '/auth/register', {
      ...m.accounts.student,
      role: 'ADMIN',
    });
    if (rejected.response.status !== 400)
      throw new Error('Role assignment rejection failed.');
    results.push('publicAdminAssignment400');
  }
  for (const [role, account] of Object.entries(m.accounts)) {
    const r = await request(m, '/auth/login', {
      email: account.email,
      password: account.password,
    });
    const payload = data(r.value);
    if (
      r.response.status !== 200 ||
      typeof payload.accessToken !== 'string' ||
      !record(payload.user) ||
      payload.user.role !== role.toUpperCase()
    )
      throw new Error('Login failed.');
    const token = payload.accessToken;
    const me = await request(m, '/auth/me', undefined, token);
    if (
      me.response.status !== 200 ||
      data(me.value).role !== role.toUpperCase()
    )
      throw new Error('Identity failed.');
    results.push(`${role}LoginMe200`);
    const admin = await request(
      m,
      '/admin/media-uploads/limits',
      undefined,
      token,
    );
    if (admin.response.status !== (role === 'admin' ? 200 : 403))
      throw new Error('Role authorization failed.');
    results.push(`${role}MediaLimits${admin.response.status}`);
    // Only this smoke's refresh family is revoked; no cookie/token is persisted.
    const cookie = r.response.headers.get('set-cookie')?.split(';')[0];
    if (!cookie) throw new Error('Refresh cookie absent.');
    const logout = await fetch(m.apiOrigin + '/api/v1/auth/logout', {
      method: 'POST',
      headers: { Origin: m.webOrigin, Cookie: cookie },
      signal: AbortSignal.timeout(5000),
    });
    if (logout.status !== 204) throw new Error('Logout failed.');
    results.push(`${role}Logout204`);
  }
  const topics = await request(m, '/topics?level=A1&page=1&limit=1');
  if (topics.response.status !== 200) throw new Error('Catalogue read failed.');
  results.push('catalogue200');
  write(dir, 'last-smoke.json', {
    at: new Date().toISOString(),
    status: 'PASS',
    checks: results,
    browserLearningE2e: 'NOT RUN',
    storageTransfers: 'NOT RUN',
  });
  console.log(
    `PASS: isolated HTTP smoke ${results.length} checks; no topic/media created.`,
  );
}
async function serve(m: LocalE2eManifest, dir: string) {
  if (!['admin-ready', 'ready'].includes(m.phase))
    throw new Error('Run not prepared.');
  const c = configuration(m);
  const db = service(c.env);
  try {
    await verifyDb(db, m);
  } finally {
    await db.onModuleDestroy();
  }
  await portFree(3113);
  // Set validated child-only values before AppModule executes its normal loader.
  for (const [k, v] of Object.entries(c.input))
    if (typeof v === 'string') process.env[k] = v;
  const { Test } = await import('@nestjs/testing');
  const { AppModule } =
    require('../src/app.module') as typeof import('../src/app.module');
  const { configureApp } =
    require('../src/config/configure-app') as typeof import('../src/config/configure-app');
  const { configureSwagger } =
    require('../src/config/swagger') as typeof import('../src/config/swagger');
  const storage = new LocalE2eStorage(
    c.env.MEDIA!,
    m.storagePrefix,
    m.runId,
    path.join(dir, m.ledger),
  );
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ConfigService)
    .useValue(new ConfigService(c.env))
    .overrideProvider(StorageProvider)
    .useValue(storage)
    .compile();
  const app = module.createNestApplication({ logger: false });
  configureApp(app, c.env);
  configureSwagger(app, c.env);
  app
    .getHttpAdapter()
    .get('/__local-e2e', (_req: unknown, res: { json: (v: unknown) => void }) =>
      res.json({
        runId: m.runId,
        databaseName: m.databaseName,
        storage: 'real-r2-isolated-prefix',
      }),
    );
  let closing = false;
  const close = () => {
    if (closing) return;
    closing = true;
    void app
      .close()
      .then(() => {
        process.exitCode = 0;
      })
      .catch(() => {
        process.exitCode = 1;
      });
  };
  process.on('SIGINT', close);
  process.on('SIGTERM', close);
  await app.listen(3113, '127.0.0.1');
  console.log(
    `READY isolated API ${m.apiOrigin}; run ${m.runId}; Ctrl+C stops this process.`,
  );
}
async function prepare() {
  stage('configuration and free isolated port');
  await portFree(3113);
  const source = loadR2SmokeEnvironment();
  if (source.NODE_ENV === 'production') throw new Error('Production refused.');
  const { storage, prefix } = smokeSettings(source);
  const run =
    new Date().toISOString().slice(0, 10).replaceAll('-', '') +
    '-' +
    randomBytes(6).toString('hex');
  const dir = runDirectory(root, run);
  if (existsSync(dir)) throw new Error('Run collision; rerun for another ID.');
  mkdirSync(path.join(dir, 'assets'), { recursive: true, mode: 0o700 });
  if (process.platform === 'win32') {
    const sid = spawnSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        '[System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value',
      ],
      { encoding: 'utf8' },
    );
    if (sid.status !== 0 || !/^S-1-[\d-]+$/.test(sid.stdout.trim()))
      throw new Error('Private ACL unavailable.');
    const acl = spawnSync(
      'icacls.exe',
      [
        dir,
        '/inheritance:r',
        '/grant:r',
        `*${sid.stdout.trim()}:(OI)(CI)F`,
        '/T',
      ],
      { encoding: 'utf8' },
    );
    if (acl.status !== 0) throw new Error('Private ACL failed.');
  }
  const meanings = ['quả táo', 'quyển sách', 'con mèo', 'con chó', 'sữa'];
  const m: LocalE2eManifest = {
    version: 1,
    runId: run,
    databaseName: 'vocastep_e2e_' + run.replace('-', '_'),
    apiOrigin: 'http://localhost:3113',
    webOrigin: 'http://localhost:3000',
    topicPrefix: 'local-e2e-' + run,
    label,
    jwtSecret: randomBytes(48).toString('base64url'),
    storageIdentity: storageScope(storage),
    storagePrefix: prefix,
    ledger: 'object-ledger.jsonl',
    phase: 'created',
    accounts: {
      admin: {
        email: `admin-${run}@example.test`,
        password: randomBytes(32).toString('base64url'),
        displayName: 'LOCAL E2E ADMIN',
      },
      student: {
        email: `student-${run}@example.test`,
        password: randomBytes(32).toString('base64url'),
        displayName: 'LOCAL E2E STUDENT',
      },
    },
    assets: ['apple', 'book', 'cat', 'dog', 'milk'].map((word, i) => ({
      word,
      meaningVi: meanings[i],
      level: 'A1',
      image: `assets/${word}.png`,
      audio: `assets/${word}.wav`,
    })),
  };
  const check = spawnSync(
    'git',
    [
      'check-ignore',
      '--quiet',
      path.relative(root, path.join(dir, 'manifest.json')),
    ],
    { cwd: root },
  );
  if (check.status !== 0)
    throw new Error('Ignored directory required before saving secrets.');
  save(dir, m);
  writeFileSync(path.join(dir, m.ledger), '', { mode: 0o600 });
  writeFileSync(
    path.join(dir, 'README.md'),
    `${label}\n\nPrivate manifest.json contains test-only accounts and asset paths. Never paste it into chat or capture credentials in browser artifacts.\nSee docs/LOCAL_E2E.md for Gemini instructions.\n`,
    { mode: 0o600 },
  );
  console.log(`Run directory: .local-e2e/${run}`);
  stage('original images and English spoken WAV');
  const assets = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-File',
      path.join(__dirname, 'local-e2e-assets.ps1'),
      '-Directory',
      path.join(dir, 'assets'),
    ],
    { encoding: 'utf8', timeout: 60000 },
  );
  if (assets.status !== 0) throw new Error('Speech/drawing unavailable.');
  for (const a of m.assets) {
    const png = readFileSync(path.join(dir, a.image)),
      wav = readFileSync(path.join(dir, a.audio));
    if (
      png.toString('hex', 0, 8) !== '89504e470d0a1a0a' ||
      wav.toString('ascii', 0, 4) !== 'RIFF' ||
      wav.toString('ascii', 8, 12) !== 'WAVE' ||
      wav.length < 1000
    )
      throw new Error('Asset verification failed.');
  }
  const c = configuration(m);
  stage('verify local MariaDB with no selected schema; create fresh database');
  const adapter = await new PrismaMariaDb({
    host: '127.0.0.1',
    port: 3306,
    user: decodeURIComponent(c.url.username),
    password: decodeURIComponent(c.url.password),
    connectionLimit: 1,
    connectTimeout: 2000,
    acquireTimeout: 3000,
  }).connect();
  try {
    const conn = await adapter.underlyingDriver().getConnection();
    try {
      const identity = await conn.query<LearningServerIdentity[]>(
        'SELECT VERSION() AS version, DATABASE() AS databaseName, @@port AS port',
      );
      assertLearningServer(identity[0], null);
      const existing = await conn.query<{ name: string }[]>(
        'SELECT SCHEMA_NAME AS name FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?',
        [m.databaseName],
      );
      if (existing.length)
        throw new Error(
          'DB name collision; rerun prepare for another name. Never reset.',
        );
      await conn.query(
        `CREATE DATABASE \`${m.databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
      );
    } finally {
      await conn.release();
    }
  } finally {
    await adapter.dispose();
  }
  stage('normal Prisma migrate deploy to isolated DATABASE_URL');
  const cli = path.join(
    path.dirname(require.resolve('prisma/package.json')),
    'build/index.js',
  );
  const migration = spawnSync(process.execPath, [cli, 'migrate', 'deploy'], {
    cwd: apiRoot,
    env: {
      ...process.env,
      DATABASE_URL: c.url.toString(),
      VOCASTEP_PRISMA_PREFLIGHT: prismaPreflightTarget(c.url),
    },
    encoding: 'utf8',
    timeout: 60000,
    maxBuffer: 1024 * 1024,
  });
  if (migration.status !== 0)
    throw new Error('Migration failed; private CLI output suppressed.');
  const db = service(c.env);
  try {
    await verifyDb(db, m);
    await inspectDatabase(db, 'test', false);
    m.phase = 'migrated';
    save(dir, m);
    stage('test-only Argon2id ADMIN in isolated empty database');
    await db.client.user.create({
      data: {
        email: m.accounts.admin.email,
        passwordHash: await new PasswordService().hash(
          m.accounts.admin.password,
        ),
        displayName: m.accounts.admin.displayName,
        role: 'ADMIN',
        status: 'ACTIVE',
      },
    });
    m.phase = 'admin-ready';
    save(dir, m);
  } finally {
    await db.onModuleDestroy();
  }
  stage('owned temporary API; real STUDENT registration and auth/read smoke');
  const child = spawn(process.execPath, [entry, 'api', run], {
    cwd: root,
    stdio: 'pipe',
  });
  // Drain but never persist/forward child logs; they may contain request metadata.
  child.stdout?.resume();
  child.stderr?.resume();
  try {
    let ready = false;
    for (let i = 0; i < 40; i++) {
      if (child.exitCode !== null) break;
      try {
        await marker(m);
        ready = true;
        break;
      } catch {
        await setTimeout(250);
      }
    }
    if (!ready) throw new Error('Owned isolated API readiness failed.');
    await smoke(m, dir, true);
    m.phase = 'ready';
    save(dir, m);
  } finally {
    if (child.exitCode === null) {
      child.kill('SIGTERM');
      await new Promise<void>((resolve) => {
        child.once('exit', () => resolve());
        globalThis.setTimeout(resolve, 5000).unref();
      });
    }
  }
  write(dir, 'preparation.json', {
    status: 'PASS',
    databaseName: m.databaseName,
    engine: 'MariaDB 10.4.32',
    migrationCount: 6,
    images: 5,
    spokenWav: 5,
    topicsCreated: 0,
    mediaCreated: 0,
    r2ObjectsCreated: 0,
    persistentProcessesStarted: 0,
  });
  console.log(
    `PASS: prepared ${m.databaseName}; manifest .local-e2e/${run}/manifest.json; owned API stopped.`,
  );
}
async function web(m: LocalE2eManifest) {
  if (m.phase !== 'ready') throw new Error('Run not ready.');
  configuration(m);
  await marker(m);
  await portFree(3000);
  const next = path.join(
    path.dirname(
      require.resolve('next/package.json', {
        paths: [path.join(root, 'apps/web')],
      }),
    ),
    'dist/bin/next',
  );
  const child = spawn(
    process.execPath,
    [next, 'dev', '--hostname', '127.0.0.1', '--port', '3000'],
    {
      cwd: path.join(root, 'apps/web'),
      env: {
        ...process.env,
        NODE_ENV: 'development',
        NEXT_PUBLIC_API_BASE_URL: m.apiOrigin + '/api/v1',
      },
      stdio: ['inherit', 'pipe', 'pipe'],
    },
  );
  child.stdout?.resume();
  child.stderr?.resume();
  console.log(
    `Isolated web requested on ${m.webOrigin}; API ${m.apiOrigin}; Ctrl+C stops this child. Raw logs suppressed.`,
  );
  process.on('SIGINT', () => {
    child.kill('SIGTERM');
  });
  process.on('SIGTERM', () => {
    child.kill('SIGTERM');
  });
  await new Promise<void>((resolve) =>
    child.once('exit', (code) => {
      process.exitCode = code ?? 1;
      resolve();
    }),
  );
}
export async function main() {
  if (process.env.NODE_ENV === 'production')
    throw new Error('Production refused.');
  const mode = process.argv[2],
    run = process.argv[3];
  if (mode === 'prepare' && !run && process.argv.length === 3) {
    await prepare();
    return;
  }
  if (
    !['api', 'web', 'status', 'smoke'].includes(mode) ||
    !run ||
    process.argv.length !== 4
  )
    throw new Error(
      'Use prepare, or api/web/status/smoke with explicit run ID.',
    );
  const { m, dir } = load(run);
  stage(mode);
  if (mode === 'api') {
    await serve(m, dir);
    return;
  }
  if (mode === 'web') {
    await web(m);
    return;
  }
  const c = configuration(m),
    db = service(c.env);
  try {
    await verifyDb(db, m);
    const users = await db.client.user.findMany({
      select: { email: true, role: true },
    });
    if (
      users.length !== 2 ||
      !users.some(
        (u) => u.email === m.accounts.admin.email && u.role === 'ADMIN',
      ) ||
      !users.some(
        (u) => u.email === m.accounts.student.email && u.role === 'STUDENT',
      )
    )
      throw new Error('Isolated identity mismatch.');
    console.log(
      `PASS: run ${m.runId}; isolated MariaDB and six migration checksums; ADMIN/STUDENT present.`,
    );
  } finally {
    await db.onModuleDestroy();
  }
  if (mode === 'smoke') await smoke(m, dir, false);
  else {
    try {
      await marker(m);
      console.log('PASS: matching isolated API listening.');
    } catch {
      console.log(
        'API STOPPED or another process; start only with the explicit run command.',
      );
    }
  }
}

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { JwtService } from '@nestjs/jwt';
import { authApp, authEnvironment } from './support/auth-app';
import { verifiedTestDatabaseService } from './support/database-client';
import { databaseFailure } from './support/local-database';
import { PasswordService } from '../src/auth/password.service';
import { refreshHash } from '../src/auth/auth.service';
import type { Identity } from '../src/auth/auth.repository';
import type { Environment } from '../src/config/environment';
import type { PrismaService } from '../src/prisma/prisma.service';

interface AuthBody {
  success: boolean;
  data: { user: Identity; accessToken: string };
  error?: { code: string };
  requestId?: string;
}
const origin = 'http://localhost:3000';
function cookie(headers: Record<string, unknown>): string {
  const values = headers['set-cookie'];
  assert(
    Array.isArray(values) && typeof values[0] === 'string',
    'Refresh cookie missing',
  );
  return values[0].split(';')[0];
}
function raw(value: string): string {
  return value.slice(value.indexOf('=') + 1);
}

interface Fixture {
  app: INestApplication<App>;
  db: PrismaService;
  config: Environment;
  email: string;
  password: string;
  register: () => request.Test;
  login: () => request.Test;
  refresh: (value: string) => request.Test;
}

async function fixture(
  action: (fixture: Fixture) => Promise<void>,
): Promise<void> {
  const db = await verifiedTestDatabaseService();
  const email = `auth-${randomBytes(12).toString('hex')}@example.test`;
  const password = randomBytes(24).toString('base64url');
  const config = authEnvironment();
  let app: INestApplication<App> | undefined;
  try {
    app = await authApp(config, undefined, db);
    const server = app.getHttpServer();
    const registration = {
      email: ` ${email.toUpperCase()} `,
      password,
      displayName: 'Auth DB fixture',
    };
    await action({
      app,
      db,
      config,
      email,
      password,
      register: () =>
        request(server)
          .post('/api/v1/auth/register')
          .set('Origin', origin)
          .send(registration),
      login: () =>
        request(server)
          .post('/api/v1/auth/login')
          .set('Origin', origin)
          .send({ email, password }),
      refresh: (value) =>
        request(server)
          .post('/api/v1/auth/refresh')
          .set('Origin', origin)
          .set('Cookie', value)
          .send({}),
    });
  } catch (error) {
    throw databaseFailure(error, 'auth assertions');
  } finally {
    await (async () => {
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
      assert.equal(await db.client.user.count({ where: { email } }), 0);
    })()
      .catch(() => {
        throw new Error(
          'Auth test exact-record cleanup failed; details suppressed.',
        );
      })
      .finally(async () => {
        if (app)
          await app.close().catch(() => {
            throw new Error('Auth test app shutdown failed.');
          });
        else
          await db.onModuleDestroy().catch(() => {
            throw new Error('Auth test DB shutdown failed.');
          });
      });
  }
}

void describe('authentication with real local Prisma persistence', () => {
  void it(
    'registers a normalized student/profile, persists Argon2id and blocks duplicates/escalation',
    { timeout: 30000 },
    () =>
      fixture(async ({ app, db, register, email, password }) => {
        const result = await register().expect(201);
        const identity = (result.body as { data: Identity }).data;
        assert.equal(identity.email, email);
        assert.equal(identity.role, 'STUDENT');
        assert.equal(identity.learnerProfile?.selectedCefrLevel, null);
        const stored = await db.client.user.findUniqueOrThrow({
          where: { email },
          include: { learnerProfile: true },
        });
        assert.equal(stored.learnerProfile?.userId, stored.id);
        assert.match(stored.passwordHash, /^\$argon2id\$/);
        assert(
          await new PasswordService().verify(stored.passwordHash, password),
        );
        assert(!JSON.stringify(result.body).includes(password));
        assert(!JSON.stringify(result.body).includes(stored.passwordHash));
        const conflict = await register()
          .set('X-Request-ID', 'duplicate-db')
          .expect(409);
        assert.equal((conflict.body as AuthBody).error?.code, 'CONFLICT');
        assert.equal((conflict.body as AuthBody).requestId, 'duplicate-db');
        for (const extra of [{ role: 'ADMIN' }, { isAdmin: true }]) {
          await request(app.getHttpServer())
            .post('/api/v1/auth/register')
            .set('Origin', origin)
            .send({ email, password, displayName: 'Fixture', ...extra })
            .expect(400);
        }
        assert.equal(await db.client.user.count({ where: { email } }), 1);
      }),
  );

  void it(
    'logs in with access JWT and opaque cookie, authenticates me, and uses generic login errors',
    { timeout: 30000 },
    () =>
      fixture(async ({ app, db, config, register, login, email, password }) => {
        await register().expect(201);
        const logged = await login().expect(200);
        const result = logged.body as AuthBody;
        const jwt = new JwtService();
        const payload = jwt.verify<{ sub: string }>(result.data.accessToken, {
          secret: config.AUTH?.secret,
          algorithms: ['HS256'],
          issuer: config.AUTH?.issuer,
          audience: config.AUTH?.audience,
        });
        assert.equal(payload.sub, result.data.user.id);
        const value = cookie(logged.headers);
        const session = await db.client.refreshTokenSession.findUniqueOrThrow({
          where: { tokenHash: refreshHash(raw(value)) },
        });
        assert.equal(session.userId, payload.sub);
        assert.equal(session.tokenHash.length, 64);
        assert.notEqual(session.tokenHash, raw(value));
        assert(!JSON.stringify(logged.body).includes(raw(value)));
        const me = await request(app.getHttpServer())
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${result.data.accessToken}`)
          .expect(200);
        assert.deepEqual(
          (me.body as { data: Identity }).data,
          result.data.user,
        );
        const unknown = await request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .set('Origin', origin)
          .set('X-Request-ID', 'generic-db')
          .send({ email: `missing-${email}`, password })
          .expect(401);
        const wrong = await request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .set('Origin', origin)
          .set('X-Request-ID', 'generic-db')
          .send({ email, password: 'wrong-password' })
          .expect(401);
        assert.deepEqual(unknown.body as unknown, wrong.body as unknown);
        for (const token of [
          '',
          'invalid',
          jwt.sign(
            { tokenUse: 'access' },
            {
              secret: config.AUTH?.secret,
              subject: payload.sub,
              issuer: config.AUTH?.issuer,
              audience: config.AUTH?.audience,
              expiresIn: -1,
            },
          ),
        ]) {
          await request(app.getHttpServer())
            .get('/api/v1/auth/me')
            .set('Authorization', token ? `Bearer ${token}` : '')
            .expect(401);
        }
      }),
  );

  void it(
    'rotates atomically and replay revokes surviving descendants',
    { timeout: 30000 },
    () =>
      fixture(async ({ db, register, login, refresh }) => {
        await register().expect(201);
        const original = cookie((await login().expect(200)).headers);
        const next = cookie((await refresh(original).expect(200)).headers);
        const latest = cookie((await refresh(next).expect(200)).headers);
        assert.notEqual(original, next);
        assert.notEqual(next, latest);
        const prior = await db.client.refreshTokenSession.findUniqueOrThrow({
          where: { tokenHash: refreshHash(raw(original)) },
        });
        assert(prior.revokedAt);
        assert.equal(
          await db.client.refreshTokenSession.count({
            where: { familyId: prior.familyId, revokedAt: null },
          }),
          1,
        );
        await refresh(original).expect(401);
        assert.equal(
          await db.client.refreshTokenSession.count({
            where: { familyId: prior.familyId, revokedAt: null },
          }),
          0,
        );
        await refresh(latest).expect(401);
      }),
  );

  void it(
    'prevents concurrent reuse from creating multiple valid sessions',
    { timeout: 30000 },
    () =>
      fixture(async ({ db, register, login, refresh }) => {
        await register().expect(201);
        const original = cookie((await login().expect(200)).headers);
        const results = await Promise.all([
          refresh(original),
          refresh(original),
        ]);
        assert.deepEqual(
          results.map((result) => result.status).sort(),
          [200, 401],
        );
        const prior = await db.client.refreshTokenSession.findUniqueOrThrow({
          where: { tokenHash: refreshHash(raw(original)) },
        });
        assert.equal(
          await db.client.refreshTokenSession.count({
            where: { familyId: prior.familyId },
          }),
          2,
        );
        assert.equal(
          await db.client.refreshTokenSession.count({
            where: { familyId: prior.familyId, revokedAt: null },
          }),
          0,
        );
      }),
  );

  void it(
    'rejects expired/revoked refresh and inactive users, and logout is idempotent',
    { timeout: 30000 },
    () =>
      fixture(async ({ app, db, register, login, refresh, email }) => {
        await register().expect(201);
        for (const data of [
          { expiresAt: new Date(0) },
          { revokedAt: new Date() },
        ]) {
          const value = cookie((await login().expect(200)).headers);
          await db.client.refreshTokenSession.update({
            where: { tokenHash: refreshHash(raw(value)) },
            data,
          });
          await refresh(value).expect(401);
        }
        const logged = await login().expect(200);
        const value = cookie(logged.headers);
        for (const token of [value, value, '']) {
          const result = await request(app.getHttpServer())
            .post('/api/v1/auth/logout')
            .set('Origin', origin)
            .set('Cookie', token)
            .expect(204);
          assert.equal(result.text, '');
          const headers: unknown = result.headers['set-cookie'];
          assert(
            Array.isArray(headers) &&
              typeof headers[0] === 'string' &&
              headers[0].includes('Expires=Thu, 01 Jan 1970'),
          );
        }
        await refresh(value).expect(401);
        const inactive = await login().expect(200);
        await db.client.user.update({
          where: { email },
          data: { status: 'INACTIVE' },
        });
        await request(app.getHttpServer())
          .get('/api/v1/auth/me')
          .set(
            'Authorization',
            `Bearer ${(inactive.body as AuthBody).data.accessToken}`,
          )
          .expect(401);
        await refresh(cookie(inactive.headers)).expect(401);
        await login().expect(401);
      }),
  );
});

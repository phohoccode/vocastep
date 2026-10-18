import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { App } from 'supertest/types';
import request from 'supertest';
import { randomBytes } from 'node:crypto';
import { authApp, authEnvironment } from './support/auth-app';
import { MemoryAuthRepository } from './support/memory-auth.repository';
import { refreshHash } from '../src/auth/auth.service';
import type { Identity } from '../src/auth/auth.repository';
import { validateEnvironment } from '../src/config/environment';

interface Data {
  success: boolean;
  data: {
    user: Identity;
    accessToken: string;
    expiresIn: number;
    tokenType: string;
  };
  error?: { code: string };
  requestId?: string;
}
const origin = 'http://localhost:3000';
const password = randomBytes(24).toString('hex');
const cookie = (headers: Record<string, unknown>): string => {
  const values = headers['set-cookie'];
  if (!Array.isArray(values) || typeof values[0] !== 'string')
    throw new Error('Expected refresh cookie');
  return values[0];
};
const rawCookie = (value: string): string => value.split(';')[0].split('=')[1];

describe('Authentication HTTP contract (offline persistence double)', () => {
  let app: INestApplication<App>;
  let repository: MemoryAuthRepository;
  const config = authEnvironment();
  const signup = {
    email: '  LEARNER@example.test ',
    password,
    displayName: ' Learner fixture ',
  };
  beforeEach(async () => {
    repository = new MemoryAuthRepository();
    app = await authApp(config, repository);
  });
  afterEach(async () => {
    await app.close();
  });
  const register = () =>
    request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .set('Origin', origin)
      .send(signup);
  const login = () =>
    request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ email: signup.email, password });

  it('normalizes registration, creates learner/profile, hashes password and returns a single safe envelope', async () => {
    const result = await register()
      .set('X-Request-ID', 'auth-registration')
      .expect(201);
    expect(result.body as unknown).toMatchObject({
      success: true,
      message: 'Account created',
      data: {
        email: 'learner@example.test',
        displayName: 'Learner fixture',
        role: 'STUDENT',
        learnerProfile: { selectedCefrLevel: null },
      },
    });
    expect(result.headers['x-request-id']).toBe('auth-registration');
    expect(result.headers['cache-control']).toBe('no-store');
    expect(result.headers['set-cookie']).toBeUndefined();
    expect([...repository.users.values()][0].passwordHash).toMatch(
      /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/,
    );
    expect(JSON.stringify(result.body)).not.toMatch(
      /password|tokenHash|refreshToken|stack|SELECT/,
    );
    expect(JSON.stringify(result.body)).not.toContain(password);
  });

  it.each([
    { email: 'invalid' },
    { password: 'short' },
    { password: 'x'.repeat(129) },
    { displayName: ' ' },
    { displayName: 'x'.repeat(101) },
    { role: 'ADMIN' },
    { isAdmin: true },
    { passwordHash: 'injected' },
    { permissions: ['all'] },
  ])('rejects invalid input and privilege fields: %j', async (override) => {
    const result = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .set('Origin', origin)
      .send({ ...signup, ...override })
      .expect(400);
    expect((result.body as Data).error?.code).toBe('VALIDATION_ERROR');
    expect(repository.users.size).toBe(0);
    expect(JSON.stringify(result.body)).not.toContain(password);
  });

  it('maps duplicate normalized email to safe 409', async () => {
    await register().expect(201);
    const result = await register().expect(409);
    expect((result.body as Data).error?.code).toBe('CONFLICT');
    expect(JSON.stringify(result.body)).not.toMatch(
      /P2002|Prisma|SQL|Private|passwordHash/,
    );
  });

  it('redacts an unexpected persistence error and preserves request correlation', async () => {
    const privateDetail = `private-${randomBytes(16).toString('hex')}`;
    const spy = jest
      .spyOn(repository, 'register')
      .mockRejectedValueOnce(
        new Error(`SELECT passwordHash; ${privateDetail}`),
      );
    try {
      const result = await register()
        .set('X-Request-ID', 'auth-db-failure')
        .expect(500);
      const body = result.body as Data;
      expect(body.error?.code).toBe('INTERNAL_SERVER_ERROR');
      expect(body.requestId).toBe('auth-db-failure');
      expect(JSON.stringify(body)).not.toMatch(/passwordHash|SELECT|stack/);
      expect(JSON.stringify(body)).not.toContain(privateDetail);
    } finally {
      spy.mockRestore();
    }
  });

  it('signs a bounded access JWT, sets local HttpOnly cookie, and authenticates /me', async () => {
    await register().expect(201);
    const result = await login().expect(200);
    const body = result.body as Data;
    const payload = await new JwtService().verifyAsync<{
      sub: string;
      tokenUse: string;
      exp: number;
      iat: number;
    }>(body.data.accessToken, {
      secret: config.AUTH?.secret,
      issuer: config.AUTH?.issuer,
      audience: config.AUTH?.audience,
      algorithms: ['HS256'],
    });
    expect(payload.sub).toBe(body.data.user.id);
    expect(payload.tokenUse).toBe('access');
    expect(payload.exp - payload.iat).toBe(900);
    expect(body.data.tokenType).toBe('Bearer');
    const value = cookie(result.headers);
    expect(value).toContain('HttpOnly');
    expect(value).toContain('SameSite=Lax');
    expect(value).toContain('Path=/api/v1/auth');
    expect(value).toContain('Max-Age=604800');
    expect(value).not.toContain('Secure');
    expect(value).not.toContain('Domain=');
    const raw = rawCookie(value);
    expect(repository.sessions.has(refreshHash(raw))).toBe(true);
    expect(JSON.stringify([...repository.sessions.values()])).not.toContain(
      raw,
    );
    expect(JSON.stringify(body)).not.toContain(raw);
    expect(JSON.stringify(body)).not.toMatch(
      /passwordHash|tokenHash|refreshToken|familyId/,
    );
    const me = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${body.data.accessToken}`)
      .expect(200);
    expect((me.body as { data: Identity }).data).toEqual(body.data.user);
  });

  it('uses identical public login failures for unknown email, wrong password and inactive account', async () => {
    await register().expect(201);
    const results = [];
    for (const input of [
      { email: 'unknown@example.test', password },
      { email: signup.email, password: 'wrong-password' },
    ]) {
      results.push(
        await request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .set('Origin', origin)
          .set('X-Request-ID', 'same-failure')
          .send(input)
          .expect(401),
      );
    }
    [...repository.users.values()][0].status = 'INACTIVE';
    results.push(await login().set('X-Request-ID', 'same-failure').expect(401));
    expect(results[0].body).toEqual(results[1].body);
    expect(results[0].body).toEqual(results[2].body);
  });

  it('rejects missing, forged, expired, wrong issuer/audience/use and deleted/inactive users', async () => {
    await register().expect(201);
    const result = await login().expect(200);
    const user = (result.body as Data).data.user;
    const jwt = new JwtService();
    const sign = (
      payload: object,
      options: {
        issuer?: string;
        audience?: string;
        expiresIn?: number;
        algorithm?: 'HS256' | 'HS384';
      } = {},
    ) =>
      jwt.sign(
        { sub: user.id, tokenUse: 'access', ...payload },
        {
          secret: config.AUTH?.secret,
          issuer: config.AUTH?.issuer,
          audience: config.AUTH?.audience,
          expiresIn: 900,
          ...options,
        },
      );
    for (const token of [
      '',
      'malformed',
      sign({}, { expiresIn: -1 }),
      sign({}, { issuer: 'wrong' }),
      sign({}, { audience: 'wrong' }),
      sign({ tokenUse: 'refresh' }),
      sign({}, { algorithm: 'HS384' }),
    ]) {
      await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', token ? `Bearer ${token}` : '')
        .expect(401);
    }
    repository.users.get(user.id)!.status = 'INACTIVE';
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${(result.body as Data).data.accessToken}`)
      .expect(401);
    repository.users.delete(user.id);
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${(result.body as Data).data.accessToken}`)
      .expect(401);
  });

  it('rotates, rejects replay and revokes the entire family', async () => {
    await register().expect(201);
    const initial = cookie((await login().expect(200)).headers);
    const first = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', initial.split(';')[0])
      .send({})
      .expect(200);
    const next = cookie(first.headers);
    expect(rawCookie(next)).not.toBe(rawCookie(initial));
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', initial.split(';')[0])
      .send({})
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', next.split(';')[0])
      .send({})
      .expect(401);
    expect(
      [...repository.sessions.values()].every((session) => session.revokedAt),
    ).toBe(true);
  });

  it('rejects expired, revoked, missing, malformed and duplicate refresh cookies', async () => {
    await register().expect(201);
    for (const mode of ['expired', 'revoked']) {
      const initial = cookie((await login().expect(200)).headers);
      const session = repository.sessions.get(refreshHash(rawCookie(initial)))!;
      if (mode === 'expired') session.expiresAt = new Date(0);
      else session.revokedAt = new Date();
      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Origin', origin)
        .set('Cookie', initial.split(';')[0])
        .expect(401);
    }
    for (const value of [
      '',
      'vocastep_refresh=malformed',
      `vocastep_refresh=${'a'.repeat(43)}; vocastep_refresh=${'b'.repeat(43)}`,
    ]) {
      const result = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Origin', origin)
        .set('Cookie', value)
        .expect(401);
      expect(cookie(result.headers)).toContain('Expires=Thu, 01 Jan 1970');
    }
  });

  it('logout revokes/clears and remains idempotent', async () => {
    await register().expect(201);
    const initial = cookie((await login().expect(200)).headers).split(';')[0];
    for (const value of [initial, initial, '', 'vocastep_refresh=malformed']) {
      const result = await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .set('Origin', origin)
        .set('Cookie', value)
        .expect(204);
      expect(result.text).toBe('');
      expect(cookie(result.headers)).toContain('Expires=Thu, 01 Jan 1970');
    }
    expect(
      [...repository.sessions.values()].every((session) => session.revokedAt),
    ).toBe(true);
  });

  it('requires trusted Origin for every POST, rejects cross-site metadata and unknown action fields, and uses credentialed explicit CORS', async () => {
    for (const value of ['', 'null', 'https://evil.example.test']) {
      await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .set('Origin', value)
        .expect(403);
    }
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Origin', origin)
      .set('Sec-Fetch-Site', 'cross-site')
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Origin', origin)
      .send({ role: 'ADMIN' })
      .expect(400);
    const result = await request(app.getHttpServer())
      .options('/api/v1/auth/refresh')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST')
      .expect(204);
    expect(result.headers['access-control-allow-origin']).toBe(origin);
    expect(result.headers['access-control-allow-credentials']).toBe('true');
  });
});

describe('Auth deployment controls', () => {
  it('requires explicit auth configuration but health still works with auth disabled', async () => {
    const app = await authApp(
      validateEnvironment({ NODE_ENV: 'test' }),
      new MemoryAuthRepository(),
    );
    try {
      await request(app.getHttpServer()).get('/api/v1/health').expect(200);
      await request(app.getHttpServer()).get('/api/v1/auth/me').expect(503);
    } finally {
      await app.close();
    }
  });

  it('sets Secure in production and throttles repeated sensitive requests', async () => {
    const app = await authApp(
      authEnvironment({
        NODE_ENV: 'production',
        WEB_ORIGIN: 'https://web.example.test',
        AUTH_RATE_LIMIT: '2',
      }),
      new MemoryAuthRepository(),
    );
    try {
      const base = {
        email: 'limit@example.test',
        password,
        displayName: 'Limit fixture',
      };
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .set('Origin', 'https://web.example.test')
        .send(base)
        .expect(201);
      const result = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('Origin', 'https://web.example.test')
        .send({ email: base.email, password })
        .expect(200);
      expect(cookie(result.headers)).toContain('Secure');
      for (let i = 0; i < 2; i++)
        await request(app.getHttpServer())
          .post('/api/v1/auth/logout')
          .set('Origin', 'https://web.example.test')
          .expect(204);
      const limited = await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .set('Origin', 'https://web.example.test')
        .expect(429);
      expect((limited.body as Data).error?.code).toBe('TOO_MANY_REQUESTS');
      expect(limited.headers['retry-after']).toBeDefined();
      await request(app.getHttpServer()).get('/api/docs-json').expect(404);
    } finally {
      await app.close();
    }
  });
});

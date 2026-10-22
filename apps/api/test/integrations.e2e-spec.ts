import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { authApp, authEnvironment } from './support/auth-app';
import { MemoryAuthRepository } from './support/memory-auth.repository';
import { DictionaryFetch } from '../src/enrichment/dictionary-http';

describe('Real Nest integration status and runtime fixture refusal (no DB/network)', () => {
  let app: INestApplication<App>;
  const tokens = new Map<string, string>();
  const upstream = { request: jest.fn() } satisfies DictionaryFetch;
  beforeAll(async () => {
    const config = authEnvironment({
      ENRICHMENT_ENABLED: 'true',
      ENRICHMENT_SYNTHETIC_ENABLED: 'true',
      DATABASE_URL:
        'mysql://127.0.0.1:3306/vocastep_learning_engine_test_aabbcc112233',
    });
    const repository = new MemoryAuthRepository();
    for (const role of ['ADMIN', 'TEACHER', 'STUDENT'] as const) {
      const user = await repository.register(
        `${role.toLowerCase()}-status@example.test`,
        'disabled',
        'Test identity',
      );
      repository.users.get(user.id)!.role = role;
      const auth = config.AUTH!;
      tokens.set(
        role,
        await new JwtService().signAsync(
          { tokenUse: 'access' },
          {
            subject: user.id,
            secret: auth.secret,
            issuer: auth.issuer,
            audience: auth.audience,
            expiresIn: 300,
          },
        ),
      );
    }
    // Flags alone: no override of the test dictionary injection token.
    app = await authApp(config, repository, undefined, {}, upstream);
  });
  afterAll(async () => app.close());
  const get = () =>
    request(app.getHttpServer()).get('/api/v1/admin/integrations/status');
  it('requires current ADMIN identity and exposes no config to anonymous/other roles', async () => {
    await get().expect(401);
    for (const role of ['TEACHER', 'STUDENT'])
      await get()
        .set('Authorization', 'Bearer ' + tokens.get(role)!)
        .expect(403);
  });
  it('returns an authenticated nonsecret configuration snapshot without claiming health', async () => {
    const r = await get()
      .set('Authorization', 'Bearer ' + tokens.get('ADMIN')!)
      .expect(200);
    expect(r.headers['cache-control']).toContain('no-store');
    expect(r.body).toMatchObject({
      success: true,
      data: { networkProbePerformed: false },
    });
    const serialized = JSON.stringify(r.body);
    expect(serialized).not.toMatch(
      /mysql:|private_key|access_token|aabbcc112233|VOCAB_|SYNTHETIC/,
    );
    expect(upstream.request).not.toHaveBeenCalled();
  });
  it('does not expose synthetic provider choices when runtime flags request it', async () => {
    const r = await request(app.getHttpServer())
      .get('/api/v1/admin/enrichments/capabilities')
      .set('Authorization', 'Bearer ' + tokens.get('ADMIN')!)
      .expect(200);
    const data = (r.body as { data: { mode: string; providers: unknown[] } })
      .data;
    expect(data.mode).toBe('MANUAL_ONLY');
    expect(JSON.stringify(data.providers)).not.toMatch(/SYNTHETIC|synthetic/);
  });
  it.each(['bank', 'apple', 'serendipity', 'ephemeral'])(
    'cannot inject a synthetic lookup for %s using env flags',
    async (entryId) => {
      const r = await request(app.getHttpServer())
        .post('/api/v1/admin/enrichments/lookup')
        .set('Authorization', 'Bearer ' + tokens.get('ADMIN')!)
        .set('Origin', 'http://localhost:3000')
        .send({ key: randomUUID(), provider: 'SYNTHETIC', target: { entryId } })
        .expect(403);
      expect(r.body).toMatchObject({
        success: false,
        error: { code: 'PROVIDER_NOT_APPROVED', details: [] },
      });
      expect(upstream.request).not.toHaveBeenCalled();
    },
  );
});

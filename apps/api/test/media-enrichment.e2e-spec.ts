import request from 'supertest';
import { JwtService } from '@nestjs/jwt';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { randomUUID } from 'node:crypto';
import { authApp, authEnvironment } from './support/auth-app';
import { MemoryAuthRepository } from './support/memory-auth.repository';
const failure = (r: { body: unknown }) =>
  (r.body as { error: { code: string; details: { field: string }[] } }).error;

describe('Stage5 actual HTTP/auth/DTO, providers disabled', () => {
  let app: INestApplication<App>, admin: string, student: string;
  beforeAll(async () => {
    const config = authEnvironment(),
      repository = new MemoryAuthRepository();
    const sign = async (role: 'ADMIN' | 'STUDENT') => {
      const user = await repository.register(
        `${role.toLowerCase()}-media@example.test`,
        'disabled',
        'Fixture',
      );
      repository.users.get(user.id)!.role = role;
      const auth = config.AUTH!;
      return new JwtService().signAsync(
        { tokenUse: 'access' },
        {
          subject: user.id,
          secret: auth.secret,
          issuer: auth.issuer,
          audience: auth.audience,
          expiresIn: 300,
        },
      );
    };
    admin = await sign('ADMIN');
    student = await sign('STUDENT');
    app = await authApp(config, repository);
  });
  afterAll(async () => app.close());
  const post = (route: string) =>
    request(app.getHttpServer())
      .post('/api/v1/admin/media-enrichment/' + route)
      .set('Authorization', 'Bearer ' + admin)
      .set('Origin', 'http://localhost:3000')
      .set('Idempotency-Key', randomUUID())
      .set('X-Request-ID', 'stage5-http');
  const tts = {
    entryId: 'entry',
    locale: 'en-US',
    voice: 'en-US-Standard-A',
    format: 'MP3',
    speakingRate: 1,
    confirmRights: true,
  };
  it('requires authentication and current ADMIN role', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/admin/media-enrichment/capabilities')
      .expect(401);
    await request(app.getHttpServer())
      .get('/api/v1/admin/media-enrichment/capabilities')
      .set('Authorization', 'Bearer ' + student)
      .expect(403);
  });
  it('returns nonsecret disabled capabilities through existing envelope', async () => {
    const r = await request(app.getHttpServer())
      .get('/api/v1/admin/media-enrichment/capabilities')
      .set('Authorization', 'Bearer ' + admin)
      .expect(200);
    expect(r.body).toMatchObject({
      success: true,
      data: {
        enabled: false,
        providers: [
          { id: 'WIKIMEDIA', mode: 'disabled' },
          { id: 'GOOGLE_TTS', mode: 'disabled' },
        ],
      },
    });
    expect(JSON.stringify(r.body)).not.toMatch(
      /CredentialsFile|private_key|access_token/,
    );
  });
  it('requires trusted write Origin before providers', async () => {
    await post('tts/generate')
      .set('Origin', 'https://attacker.example')
      .send(tts)
      .expect(403);
  });
  it('returns structured disabled-provider error and request correlation', async () => {
    const r = await post('tts/generate').send(tts).expect(503);
    expect(r.body).toMatchObject({
      success: false,
      error: { code: 'MEDIA_ENRICHMENT_DISABLED', details: [] },
      requestId: 'stage5-http',
    });
  });
  it.each([
    { locale: 'vi-VN' },
    { voice: 'en-US-Chirp3-HD-A' },
    { speakingRate: '1' },
    { speakingRate: 1.5 },
    { format: 'WAV' },
    { confirmRights: false },
    { text: 'Vietnamese meaning' },
    { entryId: null },
  ])('rejects malformed/forged generation input %j', async (change) => {
    const r = await post('tts/generate')
      .send({ ...tts, ...change })
      .expect(400);
    expect(failure(r).code).toBe('VALIDATION_ERROR');
    expect(failure(r).details.length).toBeGreaterThan(0);
  });
  it('rejects arbitrary browser download URL and missing evidence', async () => {
    const r = await post('images/import')
      .send({
        senseId: 'sense',
        candidateId: '333',
        provider: 'WIKIMEDIA',
        confirmRights: true,
        altText: 'River bank',
        url: 'http://169.254.169.254',
      })
      .expect(400);
    expect(failure(r).details.map((d) => d.field)).toEqual(
      expect.arrayContaining(['url', 'verificationEvidence']),
    );
  });
  it('validates UUID request key independently of provider availability', async () => {
    const r = await post('tts/generate')
      .set('Idempotency-Key', 'invalid')
      .send(tts)
      .expect(400);
    expect(failure(r).code).toBe('INVALID_IDEMPOTENCY_KEY');
  });
});

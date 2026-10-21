import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module';
import { AuthRepository } from '../src/auth/auth.repository';
import { ProviderRunner } from '../src/enrichment/provider.runner';
import { configureApp } from '../src/config/configure-app';
import { authEnvironment } from './support/auth-app';
import { MemoryAuthRepository } from './support/memory-auth.repository';

describe('enrichment HTTP boundary without DB/network (real guards/DTO/filter)', () => {
  let app: INestApplication<App>,
    token: string,
    repository: MemoryAuthRepository,
    userId: string;
  const runner = { run: jest.fn() };
  const payload = {
    key: randomUUID(),
    target: { topicId: 'topic', entryId: 'entry', senseId: 'sense' },
    provider: 'SYNTHETIC',
  };
  beforeAll(async () => {
    const config = authEnvironment();
    repository = new MemoryAuthRepository();
    const user = await repository.register(
      'enrichment@example.test',
      'disabled',
      'Synthetic admin',
    );
    userId = user.id;
    repository.users.get(user.id)!.role = 'ADMIN';
    if (!config.AUTH) throw new Error('Missing auth fixture');
    token = await new JwtService().signAsync(
      { tokenUse: 'access', role: 'ADMIN' },
      {
        subject: user.id,
        secret: config.AUTH.secret,
        issuer: config.AUTH.issuer,
        audience: config.AUTH.audience,
        expiresIn: 300,
      },
    );
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService(config))
      .overrideProvider(AuthRepository)
      .useValue(repository)
      .overrideProvider(ProviderRunner)
      .useValue(runner)
      .compile();
    app = module.createNestApplication<INestApplication<App>>();
    configureApp(app, config);
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => {
    repository.users.get(userId)!.role = 'ADMIN';
    jest.clearAllMocks();
  });
  const post = (route = 'lookup') =>
    request(app.getHttpServer())
      .post('/api/v1/admin/enrichments/' + route)
      .set('Authorization', 'Bearer ' + token)
      .set('Origin', 'http://localhost:3000');
  it('feature OFF has the existing safe envelope and never invokes provider', async () => {
    const r = await post().send(payload).expect(503);
    expect(r.body).toMatchObject({
      success: false,
      error: { code: 'ENRICHMENT_DISABLED', details: [] },
    });
    expect(runner.run).not.toHaveBeenCalled();
  });
  it.each([
    '/admin/enrichments/lookup',
    '/api/v1/api/v1/admin/enrichments/lookup',
    '/api/v1/admin/enrichment/lookup',
  ])(
    'distinguishes an unregistered POST route %s from the guarded lookup',
    async (path) => {
      const r = await request(app.getHttpServer())
        .post(path)
        .send(payload)
        .expect(404);
      expect(r.body).toMatchObject({
        success: false,
        message: 'Resource not found',
        error: { code: 'NOT_FOUND', details: [] },
        requestId: r.headers['x-request-id'],
      });
      expect(runner.run).not.toHaveBeenCalled();
    },
  );
  it('capabilities remains readable by admin while disabled', async () => {
    const r = await request(app.getHttpServer())
      .get('/api/v1/admin/enrichments/capabilities')
      .set('Authorization', 'Bearer ' + token)
      .expect(200);
    expect(r.body).toMatchObject({
      success: true,
      data: { enabled: false, mode: 'SYNTHETIC_TEST_ONLY' },
    });
  });
  it('uses active DB identity rather than claimed role and checks Origin', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/admin/enrichments/lookup')
      .send(payload)
      .expect(401);
    for (const role of ['STUDENT', 'TEACHER'] as const) {
      repository.users.get(userId)!.role = role;
      await post().send(payload).expect(403);
    }
    repository.users.get(userId)!.role = 'ADMIN';
    await post()
      .set('Origin', 'https://attacker.example.test')
      .send(payload)
      .expect(403);
    await post().set('Sec-Fetch-Site', 'cross-site').send(payload).expect(403);
    expect(runner.run).not.toHaveBeenCalled();
  });
  it.each([
    { target: [] },
    { target: { ...payload.target, senseId: null } },
    { url: 'http://169.254.169.254/' },
    { provider: 'http://localhost/' },
    { key: 'bad-key' },
    { target: { ...payload.target, entryId: '' } },
    { headword: '' },
    { word: 'apple' },
    { role: 'ADMIN' },
    { status: 'ACCEPTED' },
  ])('rejects malformed or unauthorized lookup fields %p', (override) => {
    return post()
      .send({ ...payload, ...override })
      .expect(400);
  });
  it.each([
    { edits: [[{ field: 'ipa', value: 'x', evidence: 'test' }]] },
    { edits: [{ field: 'ipa', value: 'x', evidence: 'test', approved: true }] },
    { expectedRevision: '2' },
    { fields: ['ipa', 'ipa'] },
    { fields: ['audioUrl'] },
    { confirmCefr: false },
  ])('rejects malformed review DTO before business logic %p', (override) => {
    return post('suggestion/decide')
      .send({
        key: randomUUID(),
        action: 'EDIT',
        candidateId: 'sense-1',
        expectedRevision: 2,
        expectedTargetHash: 'a'.repeat(64),
        fields: ['ipa'],
        overwriteFields: [],
        edits: [{ field: 'ipa', value: '/test/', evidence: 'manual' }],
        ...override,
      })
      .expect(400);
  });
});

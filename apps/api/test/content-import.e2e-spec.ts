import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module';
import { AuthRepository } from '../src/auth/auth.repository';
import { ImportService } from '../src/content-import/import.service';
import { configureApp } from '../src/config/configure-app';
import { authEnvironment } from './support/auth-app';
import { MemoryAuthRepository } from './support/memory-auth.repository';

const origin = 'http://localhost:3000';
const payload = {
  schemaVersion: 1,
  duplicatePolicy: 'REVIEW',
  sourceDeclaration: { kind: 'SELF_AUTHORED', provider: 'Local fixture' },
  input: {
    format: 'JSON',
    rows: [{ headword: 'apple', meaningVi: 'quả táo', cefrLevel: 'A1' }],
  },
  target: {
    newTopic: {
      slug: 'test',
      title: 'Fixture',
      description: 'Self-authored test',
      cefrLevel: 'A1',
    },
  },
};
describe('text import HTTP boundary (offline)', () => {
  let app: INestApplication<App>, token: string;
  const service = {
    preview: jest.fn().mockResolvedValue({ summary: { total: 1 }, rows: [] }),
    create: jest.fn().mockResolvedValue({ batchId: 'batch' }),
    get: jest.fn(),
    rows: jest.fn(),
    commit: jest.fn().mockResolvedValue({ status: 'SUCCEEDED' }),
    retry: jest.fn(),
  };
  beforeAll(async () => {
    const config = authEnvironment();
    const repository = new MemoryAuthRepository();
    const user = await repository.register(
      'import-fixture@example.test',
      'disabled',
      'Fixture',
    );
    repository.users.get(user.id)!.role = 'ADMIN';
    if (!config.AUTH) throw new Error('Missing auth fixture');
    token = await new JwtService().signAsync(
      { tokenUse: 'access' },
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
      .overrideProvider(ImportService)
      .useValue(service)
      .compile();
    app = module.createNestApplication<INestApplication<App>>();
    configureApp(app, config);
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => jest.clearAllMocks());
  const post = (suffix = '/preview') =>
    request(app.getHttpServer())
      .post('/api/v1/admin/content-imports' + suffix)
      .set('Origin', origin)
      .set('Authorization', 'Bearer ' + token)
      .set('X-Request-ID', 'import-http');
  it('uses the existing success envelope once', async () => {
    const response = await post().send(payload).expect(200);
    expect(response.body).toMatchObject({
      success: true,
      data: { summary: { total: 1 } },
    });
  });
  it('accepts source over 100 KiB only on the scoped import route', async () => {
    await post()
      .send({ ...payload, input: { format: 'CSV', csv: 'a'.repeat(150000) } })
      .expect(200);
    const response = await request(app.getHttpServer())
      .post('/api/v1/admin/topics')
      .set('Origin', origin)
      .set('Authorization', 'Bearer ' + token)
      .send({ title: 'a'.repeat(150000) });
    // Existing default parser remains bounded (its pre-existing error mapping may be generic).
    expect(response.status).toBeGreaterThanOrEqual(400);
  });
  it('returns safe 413 and 400 for oversized or malformed JSON without calling service', async () => {
    const response = await post()
      .send({
        ...payload,
        input: { format: 'CSV', csv: 'a'.repeat(4 * 1024 * 1024) },
      })
      .expect(413);
    expect(response.headers['access-control-allow-origin']).toBe(origin);
    expect(response.headers['access-control-allow-credentials']).toBe('true');
    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'PAYLOAD_TOO_LARGE', details: [] },
      requestId: 'import-http',
    });
    const malformed = await post()
      .set('Content-Type', 'application/json')
      .send('{malformed')
      .expect(400);
    expect(malformed.headers['access-control-allow-origin']).toBe(origin);
    expect(service.preview).not.toHaveBeenCalled();
  });
  it('rejects unsupported transport and encoding', async () => {
    await post().set('Content-Type', 'text/csv').send('headword').expect(415);
    await post()
      .set('Content-Type', 'application/json')
      .send(Buffer.from([0xff, 0xfe]))
      .expect(400);
  });
  it.each([
    { ...payload, actorId: 'forged' },
    {
      ...payload,
      sourceDeclaration: {
        kind: 'LICENSED',
        provider: 'unverified',
        evidenceRef: 'fake',
      },
    },
    {
      ...payload,
      target: { newTopic: { ...payload.target.newTopic, status: 'PUBLISHED' } },
    },
    { ...payload, input: { format: 'XML', rows: [] } },
    { ...payload, target: null },
    { ...payload, sourceDeclaration: { kind: 'SELF_AUTHORED', provider: ' ' } },
  ])(
    'rejects mass assignment, unsupported rights and invalid DTOs',
    async (body) => {
      await post().send(body).expect(400);
      expect(service.preview).not.toHaveBeenCalled();
    },
  );
  it('requires UUID idempotency keys before persisting', async () => {
    await post('').send(payload).expect(400);
    await post('').set('Idempotency-Key', 'bad').send(payload).expect(400);
    await post('')
      .set('Idempotency-Key', randomUUID())
      .send(payload)
      .expect(201);
    expect(service.create).toHaveBeenCalledTimes(1);
  });
  it('rejects duplicate selection, forged confirmation and invalid revision', async () => {
    const body = {
      expectedRevision: 1,
      previewHash: 'a'.repeat(64),
      decisions: [{ rowId: 'row', action: 'CREATE', confirmCefr: false }],
    };
    await post('/batch/commit')
      .set('Idempotency-Key', randomUUID())
      .send(body)
      .expect(400);
    await post('/batch/commit')
      .set('Idempotency-Key', randomUUID())
      .send({
        ...body,
        decisions: [
          { rowId: 'row', action: 'SKIP' },
          { rowId: 'row', action: 'SKIP' },
        ],
      })
      .expect(400);
    await post('/batch/retry')
      .set('Idempotency-Key', randomUUID())
      .send({ expectedRevision: 0, rowIds: ['row'] })
      .expect(400);
    expect(service.commit).not.toHaveBeenCalled();
  });
  it('requires trusted Origin and rejects cross-site writes', async () => {
    await post()
      .set('Origin', 'https://foreign.example')
      .send(payload)
      .expect(403);
    await post().set('Sec-Fetch-Site', 'cross-site').send(payload).expect(403);
  });
  it('identifies the decision-count constraint for the 500-row 453 CREATE / 47 SKIP plan', async () => {
    const response = await post('/batch/commit')
      .set('Idempotency-Key', randomUUID())
      .send({
        expectedRevision: 1,
        previewHash: 'a'.repeat(64),
        decisions: Array.from({ length: 500 }, (_, i) =>
          i < 453
            ? {
                rowId: `row-${i}`,
                action: 'CREATE',
                confirmSourceRights: true,
                confirmCefr: true,
                confirmedFields: ['headword', 'meaningVi', 'cefrLevel'],
              }
            : { rowId: `row-${i}`, action: 'SKIP' },
        ),
      })
      .expect(400);
    expect(response.headers['x-request-id']).toBe('import-http');
    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        details: [{ field: 'decisions', codes: ['arrayMaxSize'] }],
      },
      requestId: 'import-http',
    });
    expect(service.commit).not.toHaveBeenCalled();
  });
  it.each([
    ['confirmSourceRights', false],
    ['confirmCefr', false],
    ['confirmSourceRights', null],
    ['confirmCefr', null],
    ['confirmSourceRights', 'true'],
    ['confirmCefr', ''],
    ['confirmSourceRights', 1],
  ] as const)(
    'names invalid scalar %s confirmation rather than collapsing its constraint',
    async (field, value) => {
      const response = await post('/batch/commit')
        .set('Idempotency-Key', randomUUID())
        .send({
          expectedRevision: 1,
          previewHash: 'a'.repeat(64),
          decisions: [
            {
              rowId: 'row',
              action: 'CREATE',
              confirmSourceRights: true,
              confirmCefr: true,
              [field]: value,
            },
          ],
        })
        .expect(400);
      expect(response.body).toMatchObject({
        error: {
          code: 'VALIDATION_ERROR',
          details: [{ field: `decisions.0.${field}`, codes: ['equals'] }],
        },
      });
      expect(service.commit).not.toHaveBeenCalled();
    },
  );
  it.each([null, false, 7, 'invalid', [], {}])(
    'rejects malformed commit decision items with validation 400: %j',
    async (item: unknown) => {
      const response = await post('/batch/commit')
        .set('Idempotency-Key', randomUUID())
        .send({
          expectedRevision: 1,
          previewHash: 'a'.repeat(64),
          decisions: [item],
        })
        .expect(400);
      expect(response.body).toMatchObject({
        success: false,
        error: { code: 'VALIDATION_ERROR' },
      });
      expect(service.commit).not.toHaveBeenCalled();
    },
  );
  it.each([
    { expectedRevision: '1' },
    { expectedRevision: null },
    { previewHash: '' },
    { previewHash: null },
    { decisions: [] },
    { decisions: null },
    { counts: { CREATE: 1 } },
    { confirmSourceRights: true },
  ])('rejects malformed or invented commit fields %#', async (extra) => {
    await post('/batch/commit')
      .set('Idempotency-Key', randomUUID())
      .send({
        expectedRevision: 1,
        previewHash: 'a'.repeat(64),
        decisions: [
          {
            rowId: 'row',
            action: 'CREATE',
            confirmSourceRights: true,
            confirmCefr: true,
            confirmedFields: ['headword', 'meaningVi', 'cefrLevel'],
          },
        ],
        ...extra,
      })
      .expect(400);
    expect(service.commit).not.toHaveBeenCalled();
  });
  it('bounds pagination', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/admin/content-imports/batch/rows?limit=51')
      .set('Authorization', 'Bearer ' + token)
      .expect(400);
  });
});

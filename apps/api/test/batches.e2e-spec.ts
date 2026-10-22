import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module';
import { AuthRepository } from '../src/auth/auth.repository';
import { BatchRepository } from '../src/batches/batch.repository';
import { ImportService } from '../src/content-import/import.service';
import { configureApp } from '../src/config/configure-app';
import { authEnvironment } from './support/auth-app';
import { MemoryAuthRepository } from './support/memory-auth.repository';
import type { ErrorResponse } from '../src/common/http/api-response';

describe('Stage6 actual HTTP validation/guards/strict outcome without database or network', () => {
  let app: INestApplication<App>, token: string, expired: string;
  const repository = {
    list: jest.fn().mockResolvedValue({ records: [], total: 0, counts: [] }),
  };
  const imports = { commit: jest.fn(), retry: jest.fn(), rows: jest.fn() };
  beforeAll(async () => {
    const config = authEnvironment();
    const auth = new MemoryAuthRepository();
    const user = await auth.register(
      'stage6@example.test',
      'disabled-test-hash',
      'Fixture',
    );
    auth.users.get(user.id)!.role = 'ADMIN';
    if (!config.AUTH) throw new Error('Missing fixture auth');
    const sign = (expiresIn: number) =>
      new JwtService().signAsync(
        { tokenUse: 'access' },
        {
          subject: user.id,
          secret: config.AUTH!.secret,
          issuer: config.AUTH!.issuer,
          audience: config.AUTH!.audience,
          expiresIn,
        },
      );
    token = await sign(300);
    expired = await sign(-60);
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService(config))
      .overrideProvider(AuthRepository)
      .useValue(auth)
      .overrideProvider(BatchRepository)
      .useValue(repository)
      .overrideProvider(ImportService)
      .useValue(imports)
      .compile();
    app = module.createNestApplication<INestApplication<App>>();
    configureApp(app, config);
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
  });
  beforeEach(() => jest.clearAllMocks());
  const get = (path: string, credential = token) =>
    request(app.getHttpServer())
      .get('/api/v1/admin/' + path)
      .set('Authorization', 'Bearer ' + credential)
      .set('X-Request-ID', 'stage6-http');
  const post = (operation: string, key?: string) => {
    const req = request(app.getHttpServer())
      .post('/api/v1/admin/batches/IMPORT/batch/' + operation)
      .set('Authorization', 'Bearer ' + token)
      .set('Origin', 'http://localhost:3000')
      .set('X-Request-ID', 'stage6-http');
    return key ? req.set('Idempotency-Key', key) : req;
  };
  it('06D: accepts a DTO-valid 100-decision UTF8 body above100KiB on the strict encoded-ID path', async () => {
    imports.commit.mockResolvedValue({
      status: 'SUCCEEDED',
      batchId: 'fixture',
    });
    const key = randomUUID();
    const body = {
      expectedRevision: 1,
      previewHash: 'a'.repeat(64),
      decisions: Array.from({ length: 100 }, (_, i) =>
        i === 0
          ? {
              rowId: String(i).padStart(24, '0'),
              action: 'CREATE',
              confirmSourceRights: true,
              confirmCefr: true,
              confirmedFields: ['headword', 'meaningVi', 'cefrLevel'],
            }
          : {
              rowId: String(i).padStart(24, '0'),
              action: 'SKIP',
              reason: String.fromCodePoint(0x1f600).repeat(255),
            },
      ),
    };
    expect(Buffer.byteLength(JSON.stringify(body))).toBeGreaterThan(100 * 1024);
    expect(Buffer.byteLength(JSON.stringify(body))).toBeLessThan(110 * 1024);
    await request(app.getHttpServer())
      .post('/api/v1/admin/batches/IMPORT/%66ixture/commit')
      .set('Authorization', 'Bearer ' + token)
      .set('Origin', 'http://localhost:3000')
      .set('Idempotency-Key', key)
      .set('Content-Type', 'application/json; charset=utf-8')
      .set('X-Request-ID', 'stage6-utf8')
      .send(body)
      .expect(200);
    expect(imports.commit).toHaveBeenCalledTimes(1);
    expect(imports.commit).toHaveBeenCalledWith(
      expect.any(String),
      'fixture',
      key,
      body,
    );
  });
  it.each(['commit', 'retry'])(
    '06D: strict %s maps oversize to413 and malformed JSON to400 without leaking input',
    async (operation) => {
      const marker = 'private-fixture-do-not-echo';
      const oversized = await post(operation, randomUUID())
        .send({ marker, padding: 'x'.repeat(4 * 1024 * 1024) })
        .expect(413);
      expect(oversized.body).toMatchObject({
        success: false,
        error: { code: 'PAYLOAD_TOO_LARGE', details: [] },
        requestId: 'stage6-http',
      });
      expect(oversized.headers['x-request-id']).toBe('stage6-http');
      expect(oversized.headers['access-control-allow-origin']).toBe(
        'http://localhost:3000',
      );
      expect(JSON.stringify(oversized.body)).not.toContain(marker);
      const malformed = await post(operation, randomUUID())
        .set('Content-Type', 'application/json')
        .send(`{"marker":"${marker}",broken`)
        .expect(400);
      expect(malformed.body).toMatchObject({
        success: false,
        error: { code: 'BAD_REQUEST', details: [] },
        requestId: 'stage6-http',
      });
      expect(malformed.headers['x-request-id']).toBe('stage6-http');
      expect(JSON.stringify(malformed.body)).not.toContain(marker);
      expect(imports.commit).not.toHaveBeenCalled();
      expect(imports.retry).not.toHaveBeenCalled();
    },
  );
  it.each(['commit', 'retry'])(
    '06D: strict %s rejects non-JSON, invalid UTF8 and encoded bodies before the service',
    async (operation) => {
      await post(operation, randomUUID())
        .set('Content-Type', 'text/plain')
        .send('{}')
        .expect(415);
      await post(operation, randomUUID())
        .set('Content-Type', 'application/json')
        .send(Buffer.from([0xff, 0xfe]))
        .expect(400);
      await post(operation, randomUUID())
        .set('Content-Type', 'application/json')
        .set('Content-Encoding', 'gzip')
        .send(Buffer.from([1, 2, 3]))
        .expect(415);
      expect(imports.commit).not.toHaveBeenCalled();
      expect(imports.retry).not.toHaveBeenCalled();
    },
  );
  it.each([
    '',
    'limit=1',
    'limit=50',
    'page=2&limit=50',
    'type=MEDIA&status=UNKNOWN&sort=updatedAt&order=asc',
    'from=2026-10-01T00:00:00Z&to=2026-10-02T00:00:00Z',
  ])(
    'accepts dashboard query %s and sends bounded params to persistence',
    async (query) => {
      const response = await get('batches?' + query).expect(200);
      expect(response.body).toMatchObject({
        success: true,
        data: [],
        meta: { total: 0, totalPages: 0 },
      });
      expect(repository.list).toHaveBeenCalledTimes(1);
      const args = repository.list.mock.calls[0] as [
        string,
        { limit: number; page: number },
      ];
      expect(args[1].limit).toBeGreaterThanOrEqual(1);
      expect(args[1].limit).toBeLessThanOrEqual(50);
      if (!query) expect(args[1]).toMatchObject({ limit: 20, page: 1 });
    },
  );
  it.each([
    ['limit=51', 'limit'],
    ['limit=100', 'limit'],
    ['limit=0', 'limit'],
    ['limit=-1', 'limit'],
    ['limit=1.5', 'limit'],
    ['limit=no', 'limit'],
    ['limit=1&limit=2', 'limit'],
    ['page=0', 'page'],
    ['page=100001', 'page'],
    ['type=FAKE', 'type'],
    ['status=DRAFT', 'status'],
    ['sort=ownerId', 'sort'],
    ['order=random', 'order'],
    ['ownerId=other', 'ownerId'],
    ['from=no', 'from'],
    ['from=2026-02-30T00:00:00Z', 'from'],
    ['from=2026-10-01', 'from'],
    ['from=2026-10-02T00:00:00Z&to=2026-10-01T00:00:00Z', 'to'],
    ['search=' + 'x'.repeat(101), 'search'],
  ])('rejects query %s with field %s instead of500', async (query, field) => {
    const r = await get('batches?' + query).expect(400);
    const body = r.body as ErrorResponse;
    expect(body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
      requestId: 'stage6-http',
    });
    expect(body.error.details.map((d) => d.field)).toContain(field);
    expect(repository.list).not.toHaveBeenCalled();
  });
  it('rejects expired identity, bad type/id, and returns404 for a missing owned batch', async () => {
    await get('batches', expired).expect(401);
    await get('batches/FAKE/batch').expect(400);
    await get('batches/IMPORT/bad.id').expect(400);
    await get('batches/IMPORT/missing').expect(404);
  });
  it.each(['FAILED', 'PARTIAL_FAILED'])(
    'strict commit returns409 for persisted %s, preserving legacy service result',
    async (status) => {
      imports.commit.mockResolvedValue({ status, batchId: 'batch' });
      const key = randomUUID();
      const body = {
        expectedRevision: 1,
        previewHash: 'a'.repeat(64),
        decisions: [{ rowId: 'row', action: 'SKIP' }],
      };
      for (let i = 0; i < 2; i++) {
        const response = await post('commit', key).send(body).expect(409);
        expect(response.body).toMatchObject({
          success: false,
          error: { code: 'BATCH_ITEMS_FAILED', details: [] },
          requestId: 'stage6-http',
        });
      }
      expect(imports.commit).toHaveBeenLastCalledWith(
        expect.any(String),
        'batch',
        key,
        body,
      );
    },
  );
  it('strict retry returns200 only for a successful outcome and rejects missing keys/invalid body before service', async () => {
    imports.retry.mockResolvedValue({ status: 'SUCCEEDED', batchId: 'batch' });
    const body = { expectedRevision: 1, rowIds: ['row'] };
    await post('retry').send(body).expect(400);
    await post('retry', randomUUID())
      .send({ ...body, rowIds: [] })
      .expect(400);
    expect(imports.retry).not.toHaveBeenCalled();
    await post('retry', randomUUID()).send(body).expect(200);
    imports.retry.mockResolvedValue({
      status: 'PARTIAL_FAILED',
      batchId: 'batch',
    });
    await post('retry', randomUUID()).send(body).expect(409);
  });
  it.each([
    'status=FAILED&retryable=true&limit=50',
    'status=SKIPPED&page=2&limit=1',
  ])('supports bounded existing row filters %s', async (query) => {
    await get('content-imports/batch/rows?' + query).expect(200);
    expect(imports.rows).toHaveBeenCalledTimes(1);
  });
  it.each([
    'status=FAKE',
    'retryable=yes',
    'limit=100',
    'retryable=true&retryable=false',
  ])('rejects invalid row filters %s', async (query) => {
    await get('content-imports/batch/rows?' + query).expect(400);
    expect(imports.rows).not.toHaveBeenCalled();
  });
});

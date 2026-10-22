import { Logger } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/config/configure-app';
import { validateEnvironment } from '../src/config/environment';
import type { ErrorResponse } from '../src/common/http/api-response';
import { ContractFixtureController } from './contract-fixture';

const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

describe('API HTTP contract', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ContractFixtureController],
    }).compile();
    app = module.createNestApplication();
    configureApp(app, validateEnvironment({ NODE_ENV: 'test' }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('transforms valid DTOs and wraps domain data exactly once', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/_contract-test')
      .send({ label: 'valid', count: '2' })
      .expect(201);
    expect(response.body as unknown).toEqual({
      success: true,
      message: 'Fixture accepted',
      data: { label: 'valid', count: 2 },
    });
    expect(response.headers['x-request-id']).toMatch(uuid);
  });

  it('includes metadata only when explicitly provided', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/_contract-test/meta')
      .expect(200);
    expect(response.body as unknown).toEqual({
      success: true,
      message: 'Request completed successfully',
      data: [],
      meta: { page: 1, total: 0 },
    });
  });

  it('does not serialize an envelope for HTTP 204', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/_contract-test/empty')
      .expect(204);
    expect(response.text).toBe('');
  });

  it('rejects unknown fields and invalid DTOs without echoing values', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/_contract-test')
      .set('X-Request-ID', 'validation-test-01')
      .send({
        label: 'x',
        count: 'sensitive-invalid',
        unexpected: 'do-not-expose',
      })
      .expect(400);
    const body = response.body as ErrorResponse;
    expect(body).toMatchObject({
      success: false,
      message: 'Request validation failed',
      error: { code: 'VALIDATION_ERROR' },
      requestId: 'validation-test-01',
    });
    expect(body.error.details.map((detail) => detail.field)).toEqual(
      expect.arrayContaining(['label', 'count', 'unexpected']),
    );
    expect(JSON.stringify(body)).not.toMatch(
      /sensitive-invalid|do-not-expose|custom message/,
    );
    expect(response.headers['x-request-id']).toBe(body.requestId);
  });

  it('maps malformed JSON to a safe 400 envelope', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/_contract-test')
      .set('Content-Type', 'application/json')
      .send('{"bad":')
      .expect(400);
    expect(response.body as ErrorResponse).toMatchObject({
      success: false,
      error: { code: 'BAD_REQUEST', details: [] },
      requestId: response.headers['x-request-id'],
    });
  });

  it('07C: maps the default JSON parser size limit to safe413 with correlation and CORS', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/_contract-test')
      .set('Origin', 'http://localhost:3000')
      .set('X-Request-ID', '07c-default-parser')
      .send({ label: 'private-do-not-echo', padding: 'x'.repeat(150 * 1024) })
      .expect(413);
    expect(response.body as ErrorResponse).toEqual({
      success: false,
      message: 'Request payload is too large',
      error: { code: 'PAYLOAD_TOO_LARGE', details: [] },
      requestId: '07c-default-parser',
    });
    expect(response.headers['x-request-id']).toBe('07c-default-parser');
    expect(response.headers['access-control-allow-origin']).toBe(
      'http://localhost:3000',
    );
    expect(JSON.stringify(response.body)).not.toContain('private-do-not-echo');
  });

  it.each(['name', 'type'])(
    '07C: does not trust arbitrary status413 with only a matching parser %s',
    async (kind) => {
      const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      try {
        const response = await request(app.getHttpServer())
          .get(`/api/v1/_contract-test/untrusted-status/${kind}`)
          .expect(500);
        expect(response.body as ErrorResponse).toMatchObject({
          success: false,
          error: { code: 'INTERNAL_SERVER_ERROR', details: [] },
        });
        expect(JSON.stringify(response.body)).not.toContain('private-error');
      } finally {
        log.mockRestore();
      }
    },
  );

  it.each([
    [400, 'BAD_REQUEST'],
    [401, 'UNAUTHORIZED'],
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [409, 'CONFLICT'],
    [422, 'UNPROCESSABLE_ENTITY'],
    [429, 'TOO_MANY_REQUESTS'],
  ])('preserves status %i with stable code %s', async (status, code) => {
    const response = await request(app.getHttpServer())
      .get(`/api/v1/_contract-test/http/${status}`)
      .expect(Number(status));
    expect(response.body as ErrorResponse).toMatchObject({
      success: false,
      error: { code, details: [] },
      requestId: response.headers['x-request-id'],
    });
    expect(JSON.stringify(response.body as unknown)).not.toMatch(
      /SELECT|passwordHash|do-not-expose|stack/,
    );
  });

  it('sanitizes unexpected exceptions and keeps correlated safe server diagnostics', async () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    try {
      const response = await request(app.getHttpServer())
        .get('/api/v1/_contract-test/crash')
        .set('X-Request-ID', 'crash-test-01')
        .expect(500);
      expect(response.body as ErrorResponse).toEqual({
        success: false,
        message: 'An unexpected error occurred',
        error: { code: 'INTERNAL_SERVER_ERROR', details: [] },
        requestId: 'crash-test-01',
      });
      expect(log).toHaveBeenCalledWith(
        expect.objectContaining({
          requestId: 'crash-test-01',
          statusCode: 500,
          exceptionType: 'Error',
          fingerprint: expect.any(String) as unknown,
        }),
      );
      expect(JSON.stringify(log.mock.calls)).not.toMatch(
        /SELECT|passwordHash|do-not-expose|private-host/,
      );
    } finally {
      log.mockRestore();
    }
  });

  it('generates distinct IDs and propagates safe inbound IDs', async () => {
    const first = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200);
    const second = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200);
    expect(first.headers['x-request-id']).toMatch(uuid);
    expect(second.headers['x-request-id']).not.toBe(
      first.headers['x-request-id'],
    );
    for (const id of ['trusted-client_123.abc-XYZ', 'a'.repeat(64)]) {
      const response = await request(app.getHttpServer())
        .get('/api/v1/missing')
        .set('X-Request-ID', id)
        .expect(404);
      expect(response.headers['x-request-id']).toBe(id);
      expect((response.body as ErrorResponse).requestId).toBe(id);
    }
  });

  it.each([
    '',
    'a'.repeat(65),
    'spaces are not safe',
    'duplicate,header',
    '_bad-start',
  ])('replaces invalid inbound ID %j', async (id) => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/missing')
      .set('X-Request-ID', id)
      .expect(404);
    expect(response.headers['x-request-id']).toMatch(uuid);
    expect((response.body as ErrorResponse).requestId).toBe(
      response.headers['x-request-id'],
    );
  });
});

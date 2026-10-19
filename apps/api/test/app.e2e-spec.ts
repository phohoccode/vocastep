import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { configureApp } from '../src/config/configure-app';
import { validateEnvironment } from '../src/config/environment';
import { ConfigService } from '@nestjs/config';
import { configureSwagger } from '../src/config/swagger';

describe('Health API (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    configureApp(app, validateEnvironment({ NODE_ENV: 'test' }));
    await app.init();
  });

  it('responds at the versioned health route with the documented envelope', () =>
    request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200)
      .expect({
        success: true,
        message: 'API is healthy',
        data: { status: 'ok' },
      }));

  it('does not expose an unversioned health route', () =>
    request(app.getHttpServer()).get('/health').expect(404));

  it('allows the configured web origin for CORS preflight', () =>
    request(app.getHttpServer())
      .options('/api/v1/health')
      .set('Origin', 'http://localhost:3000')
      .set('Access-Control-Request-Method', 'GET')
      .expect(204)
      .expect('Access-Control-Allow-Origin', 'http://localhost:3000'));

  it('never allows an arbitrary origin', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('Origin', 'https://untrusted.example.invalid')
      .expect(200);
    expect(response.headers['access-control-allow-origin']).toBe(
      'http://localhost:3000',
    );
    expect(response.headers['access-control-allow-origin']).not.toBe('*');
  });

  it.each(['development', 'production'] as const)(
    'keeps Swagger defaults and health independent of storage in %s',
    async (mode) => {
      const environment = validateEnvironment({
        NODE_ENV: mode,
        ...(mode === 'production'
          ? { WEB_ORIGIN: 'https://web.example.invalid' }
          : {}),
      });
      const module = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(ConfigService)
        .useValue(new ConfigService(environment))
        .compile();
      const instance = module.createNestApplication<INestApplication<App>>();
      configureApp(instance, environment);
      configureSwagger(instance, environment);
      await instance.init();
      try {
        await request(instance.getHttpServer())
          .get('/api/v1/health')
          .expect(200);
        await request(instance.getHttpServer())
          .get('/api/docs-json')
          .expect(mode === 'development' ? 200 : 404);
      } finally {
        await instance.close();
      }
    },
  );

  afterAll(async () => {
    await app.close();
  });
});

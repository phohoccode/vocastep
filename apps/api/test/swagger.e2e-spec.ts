import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { OpenAPIObject } from '@nestjs/swagger';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/config/configure-app';
import { configureSwagger } from '../src/config/swagger';
import { validateEnvironment } from '../src/config/environment';
import type { Environment } from '../src/config/environment';

async function createApp(config: Environment): Promise<INestApplication<App>> {
  const module = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = module.createNestApplication<INestApplication<App>>();
  configureApp(app, config);
  configureSwagger(app, config);
  await app.init();
  return app;
}

describe('Swagger availability and schemas', () => {
  it('serves health, envelope schemas and request ID documentation in development/test', async () => {
    const app = await createApp(validateEnvironment({ NODE_ENV: 'test' }));
    try {
      const response = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const document = response.body as OpenAPIObject;
      expect(document.info.title).toBe('VocaStep API');
      expect(document.info.version).toBe('1.0.0');
      expect(
        Object.keys(document.paths)
          .filter((path) => !path.startsWith('/api/v1/admin/'))
          .sort(),
      ).toEqual([
        '/api/v1/attendance-sessions',
        '/api/v1/attendance-sessions/{sessionId}',
        '/api/v1/attendance-sessions/{sessionId}/close',
        '/api/v1/attendance-sessions/{sessionId}/records/{studentId}',
        '/api/v1/auth/login',
        '/api/v1/auth/logout',
        '/api/v1/auth/me',
        '/api/v1/auth/refresh',
        '/api/v1/auth/register',
        '/api/v1/cefr-levels',
        '/api/v1/classrooms',
        '/api/v1/classrooms/{classroomId}',
        '/api/v1/classrooms/{classroomId}/archive',
        '/api/v1/classrooms/{classroomId}/attendance-sessions',
        '/api/v1/classrooms/{classroomId}/join-code/disable',
        '/api/v1/classrooms/{classroomId}/join-code/rotate',
        '/api/v1/classrooms/{classroomId}/members',
        '/api/v1/classrooms/{classroomId}/members/{membershipId}/remove',
        '/api/v1/classrooms/{classroomId}/reports/assignments',
        '/api/v1/classrooms/{classroomId}/reports/attendance',
        '/api/v1/classrooms/{classroomId}/reports/learning',
        '/api/v1/classrooms/{classroomId}/reports/students',
        '/api/v1/classrooms/{classroomId}/reports/students/{studentId}',
        '/api/v1/classrooms/{classroomId}/reports/summary',
        '/api/v1/classrooms/{classroomId}/unarchive',
        '/api/v1/health',
        '/api/v1/learner/assignments',
        '/api/v1/learner/assignments/{assignmentId}',
        '/api/v1/learner/assignments/{assignmentId}/start',
        '/api/v1/learner/dashboard',
        '/api/v1/learner/progress',
        '/api/v1/learner/review-words',
        '/api/v1/learner/sessions',
        '/api/v1/learning/attempts/{attemptId}',
        '/api/v1/learning/attempts/{attemptId}/answers',
        '/api/v1/learning/attempts/{attemptId}/submit',
        '/api/v1/learning/sessions',
        '/api/v1/learning/sessions/{sessionId}',
        '/api/v1/learning/sessions/{sessionId}/abandon',
        '/api/v1/learning/sessions/{sessionId}/activities/{activityType}/attempts',
        '/api/v1/learning/topics/{slug}/readiness',
        '/api/v1/media-assets/{id}',
        '/api/v1/student/attendance',
        '/api/v1/student/classrooms',
        '/api/v1/student/classrooms/join',
        '/api/v1/student/classrooms/{classroomId}',
        '/api/v1/teacher/assignments',
        '/api/v1/teacher/assignments/{assignmentId}',
        '/api/v1/teacher/assignments/{assignmentId}/archive',
        '/api/v1/teacher/assignments/{assignmentId}/publish',
        '/api/v1/teacher/assignments/{assignmentId}/results',
        '/api/v1/teacher/reports/overview',
        '/api/v1/topics',
        '/api/v1/topics/{slug}',
        '/api/v1/topics/{slug}/vocabulary-preview',
      ]);
      expect(document.paths['/api/v1/auth/me'].get?.security).toEqual([
        { accessToken: [] },
      ]);
      expect(document.paths['/api/v1/auth/refresh'].post?.security).toEqual([
        { refreshCookie: [] },
      ]);
      expect(document.components?.schemas).toHaveProperty('RegisterDto');
      for (const path of [
        '/api/v1/cefr-levels',
        '/api/v1/topics',
        '/api/v1/topics/{slug}',
        '/api/v1/topics/{slug}/vocabulary-preview',
      ]) {
        const operation = document.paths[path].get;
        expect(operation?.security ?? []).toEqual([]);
        expect(operation?.responses['200']).toHaveProperty(
          'headers.X-Request-ID',
        );
        expect(operation?.responses['200']).toHaveProperty(
          'content.application/json.schema.properties.data',
        );
      }
      expect(document.components?.schemas).toHaveProperty('CefrLevelDto');
      expect(document.components?.schemas).toHaveProperty(
        'VocabularyPreviewDto',
      );
      expect(document.components?.schemas).toHaveProperty('PaginationMetaDto');
      expect(
        document.paths['/api/v1/auth/login'].post?.responses['200'],
      ).toHaveProperty('headers.Set-Cookie');
      expect(document.paths['/api/v1/health'].get?.parameters).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ name: 'X-Request-ID', in: 'header' }),
        ]),
      );
      expect(document.components?.schemas).toHaveProperty('SuccessEnvelopeDto');
      expect(document.components?.schemas).toHaveProperty('ErrorEnvelopeDto');
      expect(document.components?.schemas).toHaveProperty('HealthDataDto');
      expect(
        document.paths['/api/v1/health'].get?.responses['200'],
      ).toHaveProperty('headers.X-Request-ID');
      const ui = await request(app.getHttpServer())
        .get('/api/docs')
        .expect(200);
      expect(ui.text).toContain('VocaStep API documentation');
      expect(ui.headers['x-request-id']).toBeDefined();
    } finally {
      await app.close();
    }
  });

  it.each([
    { NODE_ENV: 'production', WEB_ORIGIN: 'https://web.example.invalid' },
    { NODE_ENV: 'test', SWAGGER_ENABLED: 'false' },
  ])('does not expose UI or JSON with config %j', async (config) => {
    const app = await createApp(validateEnvironment(config));
    try {
      await request(app.getHttpServer()).get('/api/docs').expect(404);
      await request(app.getHttpServer()).get('/api/docs-json').expect(404);
      await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    } finally {
      await app.close();
    }
  });
});

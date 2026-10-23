import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  HttpException,
  ServiceUnavailableException,
  type INestApplication,
} from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import type { OpenAPIObject } from '@nestjs/swagger';
import { AppModule } from '../src/app.module';
import { AuthRepository } from '../src/auth/auth.repository';
import { LearningRepository } from '../src/learning/learning.repository';
import { LearningService } from '../src/learning/learning.service';
import { ACTIVITY_ORDER, readKey } from '../src/learning/learning.engine';
import { configureApp } from '../src/config/configure-app';
import { configureSwagger } from '../src/config/swagger';
import { authApp, authEnvironment } from './support/auth-app';
import { MemoryAuthRepository } from './support/memory-auth.repository';
import { MemoryLearningRepository } from './support/memory-learning.repository';
import {
  assertNoAnswerMaterial,
  learningTopic,
  managedLearningTopic,
} from './support/learning-fixture';

type SessionView = Awaited<ReturnType<LearningService['create']>>;
type AttemptView = Awaited<ReturnType<LearningService['start']>>;
const data = <T>(r: request.Response): T => (r.body as { data: T }).data;
const routes = [
  ['get', 'topics/sample-topic/readiness'],
  ['post', 'sessions'],
  ['get', 'sessions/private'],
  ['post', 'sessions/private/activities/AUDIO_TO_WORD/attempts'],
  ['get', 'attempts/private'],
  ['post', 'attempts/private/answers'],
  ['post', 'attempts/private/submit'],
  ['post', 'sessions/private/abandon'],
] as const;

describe('Learning API with real service, guards and serializers (offline)', () => {
  let app: INestApplication<App>;
  const gateway = 'https://api.example.test/api/v1/media-assets';
  const config = authEnvironment({
    MEDIA_STORAGE_PROVIDER: 's3',
    MEDIA_STORAGE_ENDPOINT: 'https://storage.example.invalid',
    MEDIA_STORAGE_REGION: 'auto',
    MEDIA_STORAGE_BUCKET: 'synthetic-test-bucket',
    MEDIA_STORAGE_ACCESS_KEY_ID: 'a'.repeat(32),
    MEDIA_STORAGE_SECRET_ACCESS_KEY: 'b'.repeat(64),
    MEDIA_PUBLIC_BASE_URL: gateway,
  });
  const auth = new MemoryAuthRepository(),
    repository = new MemoryLearningRepository();
  const tokens = new Map<string, string>();
  const call = (
    method: 'get' | 'post',
    route: string,
    body?: object,
    role = 'STUDENT',
  ) => {
    const r = request(app.getHttpServer())
      [method]('/api/v1/learning/' + route)
      .set('Origin', 'http://localhost:3000')
      .set('X-Request-ID', 'learning-http');
    const token = tokens.get(role);
    if (token) r.set('Authorization', 'Bearer ' + token);
    if (body !== undefined) r.send(body);
    return r;
  };
  const create = async () =>
    data<SessionView>(
      await call('post', 'sessions', {
        topicSlug: repository.topic.slug,
      }).expect(200),
    );
  const start = async (id: string, type = ACTIVITY_ORDER[0]) =>
    data<AttemptView>(
      await call(
        'post',
        `sessions/${id}/activities/${type}/attempts`,
        {},
      ).expect(200),
    );
  const correctResponses = (attempt: AttemptView, responseNumber = 1) =>
    attempt.questions.map((q) => ({
      questionId: q.id,
      response: readKey(repository.questions.get(q.id)!.answerKey).expected,
      responseNumber,
    }));
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService(config))
      .overrideProvider(AuthRepository)
      .useValue(auth)
      .overrideProvider(LearningRepository)
      .useValue(repository)
      .compile();
    app = module.createNestApplication<INestApplication<App>>();
    configureApp(app, config);
    configureSwagger(app, config);
    await app.init();
    for (const role of ['STUDENT', 'OTHER', 'TEACHER', 'ADMIN'] as const) {
      const user = await auth.register(
        role.toLowerCase() + '@example.test',
        'disabled-test-hash',
        'Synthetic fixture',
      );
      auth.users.get(user.id)!.role = role === 'OTHER' ? 'STUDENT' : role;
      if (!config.AUTH) throw new Error('Test auth missing');
      tokens.set(
        role,
        await new JwtService().signAsync(
          { tokenUse: 'access', role: 'ADMIN' },
          {
            subject: user.id,
            secret: config.AUTH.secret,
            issuer: config.AUTH.issuer,
            audience: config.AUTH.audience,
            expiresIn: 120,
          },
        ),
      );
    }
  });
  beforeEach(() => {
    repository.sessions.clear();
    repository.attempts.clear();
    repository.questions.clear();
    repository.answers.clear();
    repository.topic = learningTopic();
    repository.failAnswer = false;
    repository.failQuestionAt = null;
  });
  afterAll(async () => {
    await app.close();
  });
  it('07L: explains a checked missing-image rejection without persisting a learning session', async () => {
    repository.topic.vocabulary[0].vocabularySense.imageMedia = null;
    const response = await call('post', 'sessions', {
      topicSlug: repository.topic.slug,
    }).expect(422);
    expect(response.body as unknown).toMatchObject({
      success: false,
      error: {
        code: 'LEARNING_TOPIC_NOT_READY',
        details: [{ field: 'topic', codes: ['MISSING_APPROVED_IMAGES'] }],
      },
      requestId: 'learning-http',
    });
    expect(repository.sessions.size).toBe(0);
    expect(repository.attempts.size).toBe(0);
  });
  it('07L: preflight and create use the same reasons; a later content change still rejects atomically', async () => {
    const path = `topics/${repository.topic.slug}/readiness`;
    const before = await call('get', path).expect(200);
    expect(
      (before.body as { data: { learningReady: boolean } }).data.learningReady,
    ).toBe(true);
    expect(before.headers['cache-control']).toBe('no-store');
    expect(repository.sessions.size).toBe(0);
    repository.topic.vocabulary[0].vocabularySense.entry.pronunciationAudio =
      null;
    const preflight = await call('get', path).expect(200);
    const reasons = (preflight.body as { data: { reasonCodes: string[] } }).data
      .reasonCodes;
    expect(reasons).toEqual(['MISSING_APPROVED_AUDIO']);
    const rejected = await call('post', 'sessions', {
      topicSlug: repository.topic.slug,
    }).expect(422);
    expect(
      (
        rejected.body as { error: { details: { codes: string[] }[] } }
      ).error.details.flatMap((d) => d.codes),
    ).toEqual(reasons);
    expect(repository.sessions.size).toBe(0);
    expect(repository.questions.size).toBe(0);
    expect(repository.answers.size).toBe(0);
    await call('get', path + '?role=ADMIN').expect(400);
    repository.topic.status = 'DRAFT';
    await call('get', path).expect(404);
    const hidden = await call('post', 'sessions', {
      topicSlug: repository.topic.slug,
    }).expect(404);
    expect(
      (hidden.body as { error: { details: unknown[] } }).error.details,
    ).toEqual([]);
  });
  it.each([
    [new Error('private-database-secret'), 500, 'INTERNAL_SERVER_ERROR'],
    [
      new ServiceUnavailableException('private-config-secret'),
      503,
      'SERVICE_UNAVAILABLE',
    ],
    [
      new HttpException('unrelated-business-error', 422),
      422,
      'UNPROCESSABLE_ENTITY',
    ],
  ] as const)(
    '07L: preserves unrelated failure semantics %#',
    async (error, status, code) => {
      const transaction = jest
        .spyOn(repository, 'transaction')
        .mockRejectedValueOnce(error);
      try {
        const response = await call('post', 'sessions', {
          topicSlug: repository.topic.slug,
        }).expect(status);
        expect(response.body as unknown).toMatchObject({
          success: false,
          error: { code, details: [] },
          requestId: 'learning-http',
        });
        expect(JSON.stringify(response.body)).not.toContain(error.message);
        expect(repository.sessions.size).toBe(0);
        transaction.mockRejectedValueOnce(error);
        const preflight = await call(
          'get',
          `topics/${repository.topic.slug}/readiness`,
        ).expect(status);
        expect(preflight.body as unknown).toMatchObject({
          success: false,
          error: { code, details: [] },
          requestId: 'learning-http',
        });
      } finally {
        transaction.mockRestore();
      }
    },
  );
  it('uses configured gateway metadata for extensionless session create/start/resume without leaking keys', async () => {
    repository.topic = managedLearningTopic(gateway);
    const session = await create();
    const attempt = await start(session.id);
    const resumed = data<AttemptView>(
      await call('get', `attempts/${attempt.id}`).expect(200),
    );
    expect(resumed).toEqual(attempt);
    expect(attempt.questions[0].prompt.audio?.url).toMatch(
      /\/api\/v1\/media-assets\/[a-f0-9]{30}$/,
    );
    assertNoAnswerMaterial(attempt);
    const serialized = JSON.stringify(attempt);
    for (const field of [
      'storageScope',
      'storageProvider',
      'sha256',
      'mimeType',
    ])
      expect(serialized).not.toContain(field);
    repository.topic.vocabulary[0].vocabularySense.imageMedia!.mimeType =
      'image/svg+xml';
    await call('get', `attempts/${attempt.id}`).expect(422);
  });
  it.each(routes)('anonymous %s %s returns401', async (method, route) => {
    await call(method, route, {}, 'ANONYMOUS').expect(401);
  });
  it.each(routes)('TEACHER %s %s returns403', async (method, route) => {
    await call(method, route, {}, 'TEACHER').expect(403);
  });
  it.each(routes)('ADMIN %s %s returns403', async (method, route) => {
    await call(method, route, {}, 'ADMIN').expect(403);
  });
  it('preserves auth-disabled defaults', async () => {
    const disabled = await authApp(authEnvironment({ AUTH_ENABLED: 'false' }));
    try {
      await request(disabled.getHttpServer())
        .post('/api/v1/learning/sessions')
        .send({})
        .expect(503);
    } finally {
      await disabled.close();
    }
  });
  it('requires trusted Origin and rejects cross-site metadata', async () => {
    await call('post', 'sessions', {})
      .set('Origin', 'https://foreign.example.test')
      .expect(403);
    await call('post', 'sessions', {})
      .set('Sec-Fetch-Site', 'cross-site')
      .expect(403);
  });
  it.each([
    'score',
    'isCorrect',
    'correctCount',
    'userId',
    'role',
    'cefrLevel',
    'topicId',
  ])('rejects create mass assignment %s', async (key) => {
    const r = await call('post', 'sessions', {
      topicSlug: repository.topic.slug,
      [key]: 'untrusted',
    }).expect(400);
    expect(r.headers['x-request-id']).toBe('learning-http');
    expect(r.body as unknown).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
      requestId: 'learning-http',
    });
  });
  it('rejects invalid enum, IDs, stale target and nonempty actions', async () => {
    await call('post', 'sessions', { topicSlug: 'INVALID' }).expect(400);
    await call('post', 'sessions', {
      topicSlug: repository.topic.slug,
      targetLevel: 'B2',
    }).expect(400);
    const session = await create();
    await call(
      'post',
      `sessions/${session.id}/activities/UNKNOWN/attempts`,
      {},
    ).expect(400);
    await call(
      'post',
      `sessions/${session.id}/activities/AUDIO_TO_WORD/attempts`,
      { actionFields: '' },
    ).expect(400);
    await call('post', `sessions/${session.id}/abandon`, { score: 99 }).expect(
      400,
    );
  });
  it('rejects unavailable/unapproved/unsafe published content without draft leakage', async () => {
    repository.topic.status = 'DRAFT';
    await call('post', 'sessions', { topicSlug: repository.topic.slug }).expect(
      404,
    );
    repository.topic.status = 'PUBLISHED';
    repository.topic.vocabulary[0].vocabularySense.imageMedia!.status = 'DRAFT';
    await call('post', 'sessions', { topicSlug: repository.topic.slug }).expect(
      422,
    );
    repository.topic = learningTopic();
    repository.topic.vocabulary[0].vocabularySense.entry.pronunciationAudio!.publicUrl =
      'https://media.example.test/zebra.mp3';
    await call('post', 'sessions', { topicSlug: repository.topic.slug }).expect(
      422,
    );
  });
  it('completes all five, resumes stable prompts, freezes first-attempt totals and preserves retries', async () => {
    const session = await create();
    expect((await create()).id).toBe(session.id);
    await call(
      'post',
      `sessions/${session.id}/activities/DICTATION/attempts`,
      {},
    ).expect(409);
    for (const type of ACTIVITY_ORDER) {
      const attempt = await start(session.id, type);
      const progress = data<SessionView>(
        await call('get', `sessions/${session.id}`).expect(200),
      );
      expect(
        progress.activities
          .filter((activity) => activity.available)
          .map((activity) => activity.activityType),
      ).toEqual([type]);
      expect(await start(session.id, type)).toEqual(attempt);
      expect(
        data<AttemptView>(
          await call('get', `attempts/${attempt.id}`).expect(200),
        ),
      ).toEqual(attempt);
      assertNoAnswerMaterial(
        attempt,
        ['AUDIO_TO_IMAGE', 'DICTATION', 'FILL_IN'].includes(type)
          ? repository.topic.vocabulary.flatMap((v) => [
              v.vocabularySense.entry.headword,
              v.vocabularySense.meaningVi,
            ])
          : [],
      );
      await call('post', `attempts/${attempt.id}/submit`, {}).expect(409);
      const answers = correctResponses(attempt);
      const receipt = await call('post', `attempts/${attempt.id}/answers`, {
        answers,
      }).expect(200);
      assertNoAnswerMaterial(receipt.body as unknown);
      await call('post', `attempts/${attempt.id}/answers`, { answers }).expect(
        409,
      );
      const completed = data<AttemptView>(
        await call('post', `attempts/${attempt.id}/submit`, {}).expect(200),
      );
      expect(completed).toMatchObject({
        score: 5,
        maxScore: 5,
        correctCount: 5,
        questionCount: 5,
        status: 'COMPLETED',
        questions: [],
      });
      expect(completed.review).toHaveLength(5);
      expect(
        data<AttemptView>(
          await call('post', `attempts/${attempt.id}/submit`, {}).expect(200),
        ),
      ).toEqual(completed);
      await call('post', `attempts/${attempt.id}/answers`, { answers }).expect(
        409,
      );
    }
    const final = data<SessionView>(
      await call('get', `sessions/${session.id}`).expect(200),
    );
    expect(final).toMatchObject({
      status: 'COMPLETED',
      completedActivities: 5,
      totalScore: 25,
    });
    const retry = await start(session.id, 'DICTATION');
    expect(retry.attemptNumber).toBe(2);
    await call('post', `attempts/${retry.id}/answers`, {
      answers: retry.questions.map((q) => ({
        questionId: q.id,
        response: 'wrong',
        responseNumber: 1,
      })),
    }).expect(200);
    const fixed = correctResponses(retry, 2).map((a) => ({
      ...a,
      response: '  ' + a.response.toUpperCase() + '  ',
    }));
    await call('post', `attempts/${retry.id}/answers`, {
      answers: fixed,
    }).expect(200);
    const result = data<AttemptView>(
      await call('post', `attempts/${retry.id}/submit`, {}).expect(200),
    );
    expect(result.score).toBe(0);
    expect(
      result.review.every(
        (q) => !q.firstTryCorrect && q.finalCorrect && q.responses.length === 2,
      ),
    ).toBe(true);
    expect(
      data<SessionView>(await call('get', `sessions/${session.id}`).expect(200))
        .totalScore,
    ).toBe(25);
    expect(repository.answers.size).toBe(35);
  });
  it('checks matching options, one-to-one assignment, duplicate/foreign IDs and bounded telemetry', async () => {
    const attempt = await start((await create()).id);
    const answers = correctResponses(attempt);
    for (const extra of [
      { score: 100 },
      { isCorrect: true },
      { audioReplayCount: 101 },
      { audioReplayCount: null },
      { responseTimeMs: -1 },
      { responseTimeMs: 3600001 },
      { responseTimeMs: '100' },
      { response: {} },
      { response: 'x'.repeat(501) },
      { responseNumber: 0 },
      { responseNumber: 6 },
    ])
      await call('post', `attempts/${attempt.id}/answers`, {
        answers: [{ ...answers[0], ...extra }],
      }).expect(400);
    await call('post', `attempts/${attempt.id}/answers`, {
      answers: [answers[0], answers[0]],
    }).expect(400);
    await call('post', `attempts/${attempt.id}/answers`, {
      answers: [{ ...answers[0], questionId: 'foreign' }],
    }).expect(404);
    await call('post', `attempts/${attempt.id}/answers`, {
      answers: [{ ...answers[0], response: 'unknown' }],
    }).expect(400);
    await call('post', `attempts/${attempt.id}/answers`, {
      answers: answers.map((a) => ({ ...a, response: answers[0].response })),
    }).expect(400);
    const wrong = answers.map((a, i) => ({
      ...a,
      response: answers[(i + 1) % answers.length].response,
    }));
    await call('post', `attempts/${attempt.id}/answers`, {
      answers: wrong,
    }).expect(200);
    const result = data<AttemptView>(
      await call('post', `attempts/${attempt.id}/submit`, {}).expect(200),
    );
    expect(result.score).toBe(0);
  });
  it('uses safe404 for all foreign private operations', async () => {
    const session = await create(),
      attempt = await start(session.id);
    const foreignRoutes = [
      ['get', `sessions/${session.id}`],
      ['post', `sessions/${session.id}/abandon`],
      ['post', `sessions/${session.id}/activities/AUDIO_TO_WORD/attempts`],
      ['get', `attempts/${attempt.id}`],
      ['post', `attempts/${attempt.id}/answers`],
      ['post', `attempts/${attempt.id}/submit`],
    ] as const;
    for (const [method, route] of foreignRoutes) {
      const body =
        method === 'get'
          ? undefined
          : route.endsWith('/answers')
            ? { answers: correctResponses(attempt) }
            : {};
      await call(method, route, body, 'OTHER').expect(404);
    }
  });
  it('fails stale content safely, allows abandon and creates a clean replacement', async () => {
    const session = await create(),
      attempt = await start(session.id);
    repository.topic.status = 'DRAFT';
    await call('get', `attempts/${attempt.id}`).expect(409);
    await call('post', `attempts/${attempt.id}/answers`, {
      answers: correctResponses(attempt),
    }).expect(409);
    const ended = data<SessionView>(
      await call('post', `sessions/${session.id}/abandon`, {}).expect(200),
    );
    expect(ended.status).toBe('ABANDONED');
    expect(repository.attempts.get(attempt.id)?.status).toBe('ABANDONED');
    expect(
      data<SessionView>(
        await call('post', `sessions/${session.id}/abandon`, {}).expect(200),
      ),
    ).toEqual(ended);
    repository.topic.status = 'PUBLISHED';
    expect((await create()).id).not.toBe(session.id);
  });
  it('rolls back failed answer persistence and does not expose hidden data in errors', async () => {
    const attempt = await start((await create()).id);
    repository.failAnswer = true;
    const spy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    try {
      const r = await call('post', `attempts/${attempt.id}/answers`, {
        answers: correctResponses(attempt),
      }).expect(500);
      assertNoAnswerMaterial(r.body as unknown);
      expect(repository.answers.size).toBe(0);
    } finally {
      spy.mockRestore();
    }
  });
  it('documents all routes, typed responses and safe errors', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    const schema = response.body as OpenAPIObject;
    const paths = Object.keys(schema.paths).filter((p) =>
      p.startsWith('/api/v1/learning/'),
    );
    expect(paths).toHaveLength(8);
    expect(
      schema.paths['/api/v1/learning/topics/{slug}/readiness']?.get?.responses[
        '200'
      ],
    ).toBeDefined();
    for (const path of paths) {
      const operation = schema.paths[path].post ?? schema.paths[path].get;
      expect(operation?.security).toEqual([{ accessToken: [] }]);
      expect(operation?.responses['422']).toBeDefined();
    }
  });
  it.each(['FILL_IN', 'DICTATION'] as const)(
    'checks wrong/correct text, normalization and five-response bound for %s',
    async (type) => {
      const session = await create();
      for (const previous of ACTIVITY_ORDER.slice(
        0,
        ACTIVITY_ORDER.indexOf(type),
      )) {
        const attempt = await start(session.id, previous);
        await call('post', `attempts/${attempt.id}/answers`, {
          answers: correctResponses(attempt),
        }).expect(200);
        await call('post', `attempts/${attempt.id}/submit`, {}).expect(200);
      }
      const attempt = await start(session.id, type),
        correct = correctResponses(attempt);
      const target = correct.find((a) => a.response === 'ice cream')!;
      if (type === 'FILL_IN')
        await call('post', `attempts/${attempt.id}/answers`, {
          answers: [{ ...target, audioReplayCount: 1 }],
        }).expect(400);
      await call('post', `attempts/${attempt.id}/answers`, {
        answers: [{ ...target, response: 'x'.repeat(256) }],
      }).expect(400);
      for (let number = 1; number <= 5; number++) {
        const text = number === 1 ? ' ICE  CREAM ' : ' ICE CREAM ';
        await call('post', `attempts/${attempt.id}/answers`, {
          answers: [{ ...target, response: text, responseNumber: number }],
        }).expect(200);
      }
      await call('post', `attempts/${attempt.id}/answers`, {
        answers: [{ ...target, responseNumber: 6 }],
      }).expect(400);
      await call('post', `attempts/${attempt.id}/answers`, {
        answers: correct
          .filter((a) => a.questionId !== target.questionId)
          .map((a) => ({
            ...a,
            response: '  ' + a.response.toUpperCase() + '  ',
          })),
      }).expect(200);
      const result = data<AttemptView>(
        await call('post', `attempts/${attempt.id}/submit`, {}).expect(200),
      );
      expect(result.score).toBe(4);
      expect(
        result.review.find((q) => q.questionId === target.questionId),
      ).toMatchObject({ firstTryCorrect: false, finalCorrect: true });
      expect(
        result.review.find((q) => q.questionId === target.questionId)
          ?.responses,
      ).toHaveLength(5);
    },
  );
  it('rolls back the entire start operation when a dependent question write fails', async () => {
    const session = await create();
    repository.failQuestionAt = 3;
    await call(
      'post',
      `sessions/${session.id}/activities/AUDIO_TO_WORD/attempts`,
      {},
    ).expect(500);
    expect(repository.attempts.size).toBe(0);
    expect(repository.questions.size).toBe(0);
    repository.failQuestionAt = null;
    expect((await start(session.id)).questions).toHaveLength(5);
  });
  it('fails corrupt resume safely and never projects a wrong-activity headword', async () => {
    const session = await create(),
      attempt = await start(session.id);
    const question = repository.questions.get(attempt.questions[0].id)!;
    question.ordinal = 99;
    await call('get', `attempts/${attempt.id}`).expect(409);
    await call('post', `sessions/${session.id}/abandon`, {}).expect(200);
  });
});

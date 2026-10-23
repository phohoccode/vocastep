import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuthRepository } from '../src/auth/auth.repository';
import { AdminService } from '../src/admin/admin.service';
import { configureApp } from '../src/config/configure-app';
import { configureSwagger } from '../src/config/swagger';
import { authEnvironment, authApp } from './support/auth-app';
import { MemoryAuthRepository } from './support/memory-auth.repository';
import { validateEnvironment } from '../src/config/environment';
import type { OpenAPIObject } from '@nestjs/swagger';
import type { ErrorResponse } from '../src/common/http/api-response';

const origin = 'http://localhost:3000';
export const adminRoutes = [
  ['get', 'topics/topic/media-auto/plan'],
  ['post', 'topics/topic/media-auto/runs'],
  ['get', 'media-auto/runs/run'],
  ['get', 'media-auto/runs/run/items'],
  ['post', 'media-auto/runs/run/process'],
  ['post', 'media-auto/runs/run/items/item/retry'],
  ['post', 'media-auto/runs/run/items/item/attach'],
  ['get', 'batches'],
  ['post', 'batches/IMPORT/batch/commit'],
  ['post', 'batches/IMPORT/batch/retry'],
  ['get', 'batches/IMPORT/batch'],
  ['get', 'topics/topic/readiness'],
  ['get', 'integrations/status'],
  ['get', 'media-enrichment/capabilities'],
  ['get', 'media-enrichment/images/search'],
  ['post', 'media-enrichment/images/import'],
  ['get', 'media-enrichment/tts/voices'],
  ['post', 'media-enrichment/tts/estimate'],
  ['post', 'media-enrichment/tts/generate'],
  ['get', 'media-enrichment/operations/operation'],
  ['post', 'media-enrichment/operations/operation/retry'],
  ['get', 'enrichments/capabilities'],
  ['get', 'enrichments/target'],
  ['post', 'enrichments/lookup'],
  ['get', 'enrichments/proposal'],
  ['post', 'enrichments/proposal/decide'],
  ['post', 'content-imports/preview'],
  ['post', 'content-imports'],
  ['get', 'content-imports/batch'],
  ['get', 'content-imports/batch/rows'],
  ['post', 'content-imports/batch/commit'],
  ['post', 'content-imports/batch/retry'],
  ['get', 'topics'],
  ['post', 'topics'],
  ['get', 'topics/topic'],
  ['get', 'topics/topic/sense-options'],
  ['patch', 'topics/topic'],
  ['post', 'topics/topic/publish'],
  ['post', 'topics/topic/unpublish'],
  ['post', 'topics/topic/archive'],
  ['post', 'topics/topic/vocabulary'],
  ['patch', 'topics/topic/vocabulary/sense'],
  ['delete', 'topics/topic/vocabulary/sense'],
  ['get', 'vocabulary-entries'],
  ['post', 'vocabulary-entries'],
  ['get', 'vocabulary-entries/entry'],
  ['patch', 'vocabulary-entries/entry'],
  ['post', 'vocabulary-entries/entry/archive'],
  ['post', 'vocabulary-entries/entry/senses'],
  ['patch', 'vocabulary-senses/sense'],
  ['post', 'vocabulary-senses/sense/archive'],
  ['get', 'media-assets'],
  ['post', 'media-assets'],
  ['patch', 'media-assets/media'],
  ['post', 'media-assets/media/approve'],
  ['post', 'media-assets/media/reject'],
  ['get', 'media-uploads/limits'],
  ['post', 'media-uploads/intents'],
  ['post', 'media-uploads/intents/intent/finalize'],
  ['post', 'media-uploads/intents/intent/cancel'],
  ['get', 'media-uploads/intents'],
  ['get', 'media-uploads/asset/preview'],
] as const;

describe('ADMIN content authorization and DTO contracts (offline)', () => {
  let app: INestApplication<App>;
  const config = authEnvironment();
  const repository = new MemoryAuthRepository();
  const service = {
    createTopic: jest.fn(),
    patchTopic: jest.fn(),
    topics: jest.fn(),
    listTopics: jest.fn().mockResolvedValue([]),
    patchEntry: jest.fn().mockResolvedValue({}),
    patchSense: jest.fn().mockResolvedValue({}),
    publish: jest.fn().mockResolvedValue({ status: 'PUBLISHED' }),
    createEntry: jest.fn(),
    approve: jest.fn(),
    senseOptions: jest.fn().mockResolvedValue([]),
    attach: jest.fn().mockResolvedValue({}),
    patchAssociation: jest.fn().mockResolvedValue({}),
    listMedia: jest.fn().mockResolvedValue([]),
    createMedia: jest.fn().mockResolvedValue({ status: 'DRAFT' }),
    patchMedia: jest.fn().mockResolvedValue({ status: 'DRAFT' }),
  };
  let learner: string, teacher: string, admin: string;
  const send = (
    method: (typeof adminRoutes)[number][0],
    url: string,
    token?: string,
  ) => {
    const agent = request(app.getHttpServer());
    const r = agent[method]('/api/v1/admin/' + url)
      .set('Origin', origin)
      .set('X-Request-ID', 'admin-http');
    if (token) r.set('Authorization', 'Bearer ' + token);
    return r;
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService(config))
      .overrideProvider(AuthRepository)
      .useValue(repository)
      .overrideProvider(AdminService)
      .useValue(service)
      .compile();
    app = module.createNestApplication<INestApplication<App>>();
    configureApp(app, config);
    configureSwagger(app, config);
    await app.init();
    const token = async (role: 'STUDENT' | 'TEACHER' | 'ADMIN') => {
      const user = await repository.register(
        role.toLowerCase() + '@example.test',
        'disabled-test-hash',
        'Fixture',
      );
      const record = repository.users.get(user.id);
      if (!record || !config.AUTH) throw new Error('Missing fixture');
      record.role = role;
      return new JwtService().signAsync(
        { tokenUse: 'access', role: 'ADMIN' },
        {
          subject: user.id,
          secret: config.AUTH.secret,
          issuer: config.AUTH.issuer,
          audience: config.AUTH.audience,
          expiresIn: 60,
        },
      );
    };
    learner = await token('STUDENT');
    teacher = await token('TEACHER');
    admin = await token('ADMIN');
  });
  beforeEach(() => jest.clearAllMocks());
  afterAll(async () => {
    await app.close();
  });
  it.each(adminRoutes)('anonymous %s %s receives401', async (method, url) => {
    const r = await send(method, url).send({}).expect(401);
    expect(r.body).toMatchObject({
      success: false,
      error: { code: 'UNAUTHORIZED' },
      requestId: 'admin-http',
    });
  });
  it.each(adminRoutes)(
    'learner %s %s receives403 despite forged JWT role',
    async (method, url) => {
      await send(method, url, learner).send({}).expect(403);
    },
  );
  it.each(adminRoutes)('teacher %s %s receives403', async (method, url) => {
    await send(method, url, teacher).send({}).expect(403);
  });
  it('allows ADMIN reads and uses current DB identity on every request', async () => {
    await send('get', 'topics', admin).expect(200);
    expect(service.listTopics).toHaveBeenCalled();
    const record = [...repository.users.values()].find(
      (u) => u.role === 'ADMIN',
    );
    if (!record) throw new Error('Missing admin');
    record.role = 'STUDENT';
    try {
      await send('get', 'topics', admin).expect(403);
    } finally {
      record.role = 'ADMIN';
    }
  });
  it('validates and forwards paginated topic picker queries without trusting a client CEFR', async () => {
    await send(
      'get',
      'topics/topic/sense-options?search=%20bank%20&status=DRAFT&page=2&limit=50',
      admin,
    ).expect(200);
    expect(service.senseOptions).toHaveBeenCalledWith('topic', {
      search: 'bank',
      status: 'DRAFT',
      page: 2,
      limit: 50,
    });
    for (const query of [
      'level=B1',
      'status=ARCHIVED',
      'limit=51',
      'page=0',
      'search=' + 'x'.repeat(101),
    ])
      await send('get', 'topics/topic/sense-options?' + query, admin).expect(
        400,
      );
    expect(service.senseOptions).toHaveBeenCalledTimes(1);
  });
  it.each([
    { status: 'PUBLISHED' },
    { status: 'ARCHIVED' },
    { role: 'ADMIN' },
    { actorId: 'other' },
    { isAdmin: true },
    { title: null },
    { cefrLevel: 'C3' },
    { slug: 'bad_slug' },
  ])('rejects create mass assignment/invalid fields %#', async (extra) => {
    await send('post', 'topics', admin)
      .send({
        slug: ' draft-topic ',
        title: ' Topic ',
        description: 'Description',
        cefrLevel: 'A1',
        ...extra,
      })
      .expect(400);
    expect(service.createTopic).not.toHaveBeenCalled();
  });
  it.each([
    { status: 'PUBLISHED' },
    { role: 'ADMIN' },
    { cefrLevel: null },
    { title: ' ' },
    { coverMediaId: [] },
    { vocabulary: [] },
  ])('rejects patch mass assignment/invalid fields %#', async (body) => {
    await send('patch', 'topics/topic', admin).send(body).expect(400);
    expect(service.patchTopic).not.toHaveBeenCalled();
  });
  it('normalizes create input and derives actor server-side', async () => {
    service.createTopic.mockResolvedValue({ id: 'created', status: 'DRAFT' });
    const r = await send('post', 'topics', admin)
      .send({
        slug: ' DRAFT-TOPIC ',
        title: ' Topic ',
        description: ' Description ',
        cefrLevel: 'A1',
      })
      .expect(201);
    expect(service.createTopic).toHaveBeenCalledWith(expect.any(String), {
      slug: 'draft-topic',
      title: 'Topic',
      description: 'Description',
      cefrLevel: 'A1',
    });
    expect(r.body).toMatchObject({ success: true, data: { status: 'DRAFT' } });
    expect(r.headers['x-request-id']).toBe('admin-http');
  });
  it.each([undefined, 'https://wrong.example.test'])(
    'rejects admin writes without trusted Origin (%s)',
    async (originHeader) => {
      const r = request(app.getHttpServer())
        .post('/api/v1/admin/topics')
        .set('Authorization', 'Bearer ' + admin);
      if (originHeader) r.set('Origin', originHeader);
      await r.send({}).expect(403);
    },
  );
  it('rejects cross-site Fetch Metadata even with the allowed Origin', async () => {
    await send('post', 'topics', admin)
      .set('Sec-Fetch-Site', 'cross-site')
      .send({})
      .expect(403);
  });
  it('rejects action payload privilege/status fields', async () => {
    await send('post', 'topics/topic/publish', admin)
      .send({ status: 'PUBLISHED' })
      .expect(400);
    expect(service.publish).not.toHaveBeenCalled();
  });
  it('accepts a truly empty lifecycle action while rejecting the validation sentinel', async () => {
    await send('post', 'topics/topic/publish', admin).send({}).expect(200);
    expect(service.publish).toHaveBeenCalledWith(expect.any(String), 'topic');
    await send('post', 'topics/topic/publish', admin)
      .send({ actionFields: null })
      .expect(400);
  });
  it('supports sparse entry/sense patches and null attachment removal', async () => {
    await send('patch', 'vocabulary-entries/entry', admin)
      .send({ pronunciationAudioId: null })
      .expect(200);
    await send('patch', 'vocabulary-senses/sense', admin)
      .send({ imageMediaId: null })
      .expect(200);
  });
  it('forwards media picker type/status/search and bounded pagination', async () => {
    await send(
      'get',
      'media-assets?type=AUDIO&status=APPROVED&search=%20voice%20&page=2&limit=50',
      admin,
    ).expect(200);
    expect(service.listMedia).toHaveBeenCalledWith({
      type: 'AUDIO',
      status: 'APPROVED',
      search: 'voice',
      page: 2,
      limit: 50,
    });
  });
  describe.each(['post', 'patch'] as const)(
    '04M %s metadata dialog contract',
    (method) => {
      const route = `media-assets${method === 'patch' ? '/media' : ''}`;
      const target =
        method === 'post' ? service.createMedia : service.patchMedia;
      it.each(['IMAGE', 'AUDIO'] as const)(
        'accepts %s metadata and trims editorial fields',
        async (type) => {
          const input = {
            ...(method === 'post' ? { type } : {}),
            publicUrl: 'https://media.example.invalid/fixture',
            mimeType: type === 'IMAGE' ? 'image/png' : 'audio/ogg',
            source: '  Synthetic author  ',
            attribution: '  Synthetic credit  ',
            license: '  Operator assertion  ',
            ...(type === 'IMAGE'
              ? { altText: '  Một ảnh minh họa  ' }
              : { locale: '  en-GB  ', accent: '  Giọng Bắc  ' }),
          };
          const result = await send(method, route, admin)
            .send(input)
            .expect(method === 'post' ? 201 : 200);
          expect(result.body).toMatchObject({
            success: true,
            data: { status: 'DRAFT' },
          });
          const normalized = Object.fromEntries(
            Object.entries(input).map(([field, value]) => [
              field,
              value.trim(),
            ]),
          );
          expect(target).toHaveBeenLastCalledWith(
            expect.any(String),
            ...(method === 'patch' ? ['media'] : []),
            normalized,
          );
        },
      );
      it.each([
        ['altText', 'x'.repeat(256)],
        ['locale', 'x'.repeat(21)],
        ['accent', 'x'.repeat(61)],
        ['source', 'x'.repeat(256)],
        ['attribution', 'x'.repeat(501)],
        ['license', 'x'.repeat(121)],
        ['storageKey', 'x'.repeat(513)],
        ['mimeType', 'x'.repeat(121)],
        ['publicUrl', 'http://media.example.invalid/fixture'],
        ['altText', null],
        ['status', 'APPROVED'],
        ['voice', 'invented field'],
      ] as const)(
        'rejects invalid %s metadata before service',
        async (field, value) => {
          const result = await send(method, route, admin)
            .send({
              ...(method === 'post' ? { type: 'IMAGE' } : {}),
              [field]: value,
            })
            .expect(400);
          expect(result.body).toMatchObject({
            success: false,
            error: {
              code: 'VALIDATION_ERROR',
              details: [expect.objectContaining({ field })],
            },
          });
          expect(target).not.toHaveBeenCalled();
        },
      );
    },
  );
  it.each([
    ['page=0', 'page', 'min'],
    ['limit=0', 'limit', 'min'],
    ['limit=51', 'limit', 'max'],
    ['limit=100', 'limit', 'max'],
    ['page=no', 'page', 'isInt'],
    ['page=100001', 'page', 'max'],
    ['type=VIDEO', 'type', 'isEnum'],
    ['status=PENDING', 'status', 'isEnum'],
    ['search=' + 'x'.repeat(101), 'search', 'maxLength'],
    ['search[term]=voice', '[unknown]', 'whitelistValidation'],
    ['search=a&search=b', 'search', 'isString'],
    ['type=AUDIO&type=IMAGE', 'type', 'isEnum'],
    ['status=DRAFT&status=APPROVED', 'status', 'isEnum'],
    ['cursor=unknown', 'cursor', 'whitelistValidation'],
    ['sort=createdAt', 'sort', 'whitelistValidation'],
  ])('rejects malformed media picker query %s', async (query, field, code) => {
    const r = await send('get', `media-assets?${query}`, admin).expect(400);
    const error = (
      r.body as {
        error: { code: string; details: { field: string; codes: string[] }[] };
      }
    ).error;
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(
      error.details.find((detail) => detail.field === field)?.codes,
    ).toContain(code);
    expect(service.listMedia).not.toHaveBeenCalled();
  });
  describe.each([
    ['vocabulary-entries/entry', 'pronunciationAudioId', service.patchEntry],
    ['vocabulary-senses/sense', 'imageMediaId', service.patchSense],
  ] as const)('picker PATCH %s', (route, field, target) => {
    it.each(['', 'invalid/id', 'x'.repeat(31), 42, {}, ['asset']])(
      'rejects invalid media identity %# before service',
      async (value) => {
        const r = await send('patch', route, admin)
          .send({ [field]: value })
          .expect(400);
        expect(r.body).toMatchObject({
          error: {
            code: 'VALIDATION_ERROR',
            details: [expect.objectContaining({ field })],
          },
        });
        expect(target).not.toHaveBeenCalled();
      },
    );
    it('accepts a sparse selected ID and explicit null unlink', async () => {
      for (const value of ['selected-asset', null]) {
        await send('patch', route, admin)
          .send({ [field]: value })
          .expect(200);
        expect(target).toHaveBeenLastCalledWith(
          expect.any(String),
          route.split('/')[1],
          { [field]: value },
        );
      }
    });
    it.each([
      { status: 'APPROVED' },
      { role: 'ADMIN' },
      { media: { id: 'asset' } },
    ])('rejects picker mass assignment %#', async (extra) => {
      await send('patch', route, admin)
        .send({ [field]: 'selected-asset', ...extra })
        .expect(400);
      expect(target).not.toHaveBeenCalled();
    });
  });
  describe.each(['post', 'patch'] as const)(
    '%s association note contract',
    (method) => {
      const url = `topics/topic/vocabulary${method === 'patch' ? '/sense' : ''}`;
      const required =
        method === 'post'
          ? { vocabularySenseId: 'sense', displayOrder: 7 }
          : {};
      const target =
        method === 'post' ? service.attach : service.patchAssociation;

      it.each([
        ['omitted', {}, undefined],
        ['empty', { note: '' }, ''],
        ['whitespace', { note: '   ' }, ''],
        ['short', { note: '  Ghi chú biên tập  ' }, 'Ghi chú biên tập'],
        ['limit', { note: 'x'.repeat(255) }, 'x'.repeat(255)],
      ])(
        'accepts %s without coercing or truncating',
        async (_label, extra, note) => {
          await send(method, url, admin)
            .send({ ...required, ...extra })
            .expect(method === 'post' ? 201 : 200);
          const args: unknown[] = [expect.any(String), 'topic'];
          if (method === 'patch') args.push('sense');
          args.push({ ...required, ...('note' in extra ? { note } : {}) });
          expect(target).toHaveBeenCalledTimes(1);
          expect(target).toHaveBeenCalledWith(...args);
        },
      );

      it.each([
        ['null', null, ['maxLength', 'isString']],
        ['object', {}, ['maxLength', 'isString']],
        ['array', ['text'], ['maxLength', 'isString']],
        ['number', 42, ['maxLength', 'isString']],
        ['boolean', false, ['maxLength', 'isString']],
        ['over limit', 'x'.repeat(256), ['maxLength']],
      ])(
        'rejects %s before service with safe field codes',
        async (_label, note, codes) => {
          const r = await send(method, url, admin)
            .send({ ...required, note })
            .expect(400);
          expect(r.body).toEqual({
            success: false,
            message: 'Request validation failed',
            error: {
              code: 'VALIDATION_ERROR',
              details: [
                {
                  field: 'note',
                  codes,
                  messages: codes.map((code) =>
                    code === 'maxLength'
                      ? 'Exceeds the allowed length.'
                      : 'Must be a string.',
                  ),
                },
              ],
            },
            requestId: 'admin-http',
          });
          expect(target).not.toHaveBeenCalled();
        },
      );
    },
  );
  it.each([
    { displayOrder: 0 },
    { vocabularySenseId: 'sense' },
    { vocabularySenseId: 'sense', displayOrder: '0' },
    { vocabularySenseId: 'sense', displayOrder: -1 },
    { vocabularySenseId: 'sense', displayOrder: 100001 },
    { vocabularySenseId: 'sense', displayOrder: 0, cefrLevel: 'B1' },
    { senseId: 'sense', displayOrder: 0 },
    { vocabularySenseId: 'sense', displayOrder: 0, userId: 'other' },
  ])(
    'rejects invalid association identity/order/context %#',
    async (payload) => {
      await send('post', 'topics/topic/vocabulary', admin)
        .send(payload)
        .expect(400);
      expect(service.attach).not.toHaveBeenCalled();
    },
  );
  it.each([
    'page=0',
    'limit=51',
    'search=' + 'a'.repeat(101),
    'status=APPROVED',
    'level=C3',
    'role=ADMIN',
  ])('bounds admin topic query %s', async (query) => {
    await send('get', 'topics?' + query, admin).expect(400);
  });
  it.each([
    ['', 1, 20],
    ['limit=1', 1, 1],
    ['limit=50', 1, 50],
    ['page=2&limit=50', 2, 50],
    ['page=100000&limit=1', 100000, 1],
  ])(
    'forwards topic pagination defaults/boundaries %s',
    async (query, page, limit) => {
      await send('get', 'topics?' + query, admin).expect(200);
      expect(service.listTopics).toHaveBeenCalledTimes(1);
      expect(service.listTopics).toHaveBeenCalledWith({ page, limit });
    },
  );
  it.each([
    ['limit=51', 'limit', 'max'],
    ['limit=100', 'limit', 'max'],
    ['limit=0', 'limit', 'min'],
    ['limit=-1', 'limit', 'isInt'],
    ['limit=nope', 'limit', 'isInt'],
    ['limit=1.5', 'limit', 'isInt'],
    ['limit=', 'limit', 'isInt'],
    ['limit=1&limit=50', 'limit', 'isInt'],
    ['page=0', 'page', 'min'],
    ['page=-1', 'page', 'isInt'],
    ['page=nope', 'page', 'isInt'],
    ['page=1.5', 'page', 'isInt'],
    ['page=100001', 'page', 'max'],
    ['page=1&page=2', 'page', 'isInt'],
    ['offset=0', 'offset', 'whitelistValidation'],
    ['cursor=next', 'cursor', 'whitelistValidation'],
  ])(
    'rejects topic query with a safe field error before service: %s',
    async (query, field, code) => {
      const response = await send('get', 'topics?' + query, admin).expect(400);
      const body = response.body as ErrorResponse;
      expect(body).toMatchObject({
        success: false,
        message: 'Request validation failed',
        error: {
          code: 'VALIDATION_ERROR',
        },
        requestId: 'admin-http',
      });
      expect(
        body.error.details.find((detail) => detail.field === field)?.codes,
      ).toContain(code);
      if (query === 'limit=100')
        expect(body.error.details).toEqual([
          {
            field: 'limit',
            codes: ['max'],
            messages: ['Exceeds the allowed maximum.'],
          },
        ]);
      expect(service.listTopics).not.toHaveBeenCalled();
    },
  );
  it('rejects an expired ADMIN access token before listing topics', async () => {
    const user = [...repository.users.values()].find((u) => u.role === 'ADMIN');
    if (!user || !config.AUTH) throw new Error('Missing admin fixture');
    const expired = await new JwtService().signAsync(
      { tokenUse: 'access' },
      {
        subject: user.id,
        secret: config.AUTH.secret,
        issuer: config.AUTH.issuer,
        audience: config.AUTH.audience,
        expiresIn: -60,
      },
    );
    const response = await send('get', 'topics?limit=50', expired).expect(401);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'UNAUTHORIZED', details: [] },
      requestId: 'admin-http',
    });
    expect(service.listTopics).not.toHaveBeenCalled();
  });
  it('documents every admin operation as bearer-protected with envelopes and errors', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/docs-json')
      .expect(200);
    const document = response.body as OpenAPIObject;
    const operations = Object.entries(document.paths)
      .filter(([path]) => path.startsWith('/api/v1/admin/'))
      .flatMap(([, path]) =>
        Object.entries(path).filter(([method]) =>
          ['get', 'post', 'patch', 'delete'].includes(method),
        ),
      );
    expect(operations).toHaveLength(adminRoutes.length);
    for (const [, operation] of operations) {
      expect(operation).toMatchObject({ security: [{ accessToken: [] }] });
      expect(operation).toHaveProperty('responses.403');
      expect(operation).toHaveProperty('responses.409');
    }
    expect(document.components?.schemas).toHaveProperty('AdminTopicCreateDto');
    expect(document.components?.schemas).toHaveProperty('AdminMediaDto');
    for (const [name, defaultValue, maximum] of [
      ['limit', 20, 50],
      ['page', 1, 100000],
    ] as const) {
      const parameter = document.paths[
        '/api/v1/admin/topics'
      ]?.get?.parameters?.find((item) => 'name' in item && item.name === name);
      expect(parameter).toMatchObject({
        name,
        in: 'query',
        required: false,
        schema: { default: defaultValue, minimum: 1, maximum },
      });
    }
  });
  it('does not bypass the disabled auth feature flag', async () => {
    const disabled = await authApp(validateEnvironment({ NODE_ENV: 'test' }));
    try {
      await request(disabled.getHttpServer())
        .get('/api/v1/admin/topics')
        .expect(503);
    } finally {
      await disabled.close();
    }
  });
});

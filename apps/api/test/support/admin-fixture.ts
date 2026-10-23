import { randomBytes } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { verifiedTestDatabaseService } from './database-client';
import { authApp, authEnvironment } from './auth-app';
import { databaseFailure } from './local-database';
import type { DictionaryFetch } from '../../src/enrichment/dictionary-http';
import type { StorageProvider } from '../../src/media/storage.provider';
import type { MediaSettings } from '../../src/config/media-settings';
import type { MediaEnrichmentSettings } from '../../src/config/media-enrichment-settings';
import type { MediaProviderTransport } from '../../src/media-enrichment/provider-http';
interface MediaProviderFixture {
  settings: MediaEnrichmentSettings;
  transport: MediaProviderTransport;
}

interface MediaFixture {
  settings: MediaSettings;
  storage: StorageProvider;
}

export interface EntityBody {
  success: boolean;
  data: {
    id: string;
    slug?: string;
    status?: string;
    publishedAt?: string | null;
    [key: string]: unknown;
  };
  error?: {
    code: string;
    details: { field: string; codes: string[]; messages: string[] }[];
  };
}
export async function adminFixture(
  run: (
    fixture: Awaited<ReturnType<typeof createAdminFixture>>,
  ) => Promise<void>,
  enrichment = false,
  enrichmentOverrides: Record<string, unknown> = {},
  dictionaryFetch?: DictionaryFetch,
  media?: MediaFixture,
  mediaProvider?: MediaProviderFixture,
): Promise<void> {
  const fixture = await createAdminFixture(
    enrichment,
    enrichmentOverrides,
    dictionaryFetch,
    media,
    mediaProvider,
  );
  try {
    await run(fixture);
  } catch (error) {
    const location =
      error instanceof Error
        ? error.stack?.match(/admin(?:-fixture|\.db-spec)\.ts:\d+:\d+/)?.[0]
        : undefined;
    throw databaseFailure(
      error,
      `admin-content${location ? ':' + location : ''}`,
    );
  } finally {
    await fixture.cleanup().catch(() => {
      throw new Error('Admin fixture cleanup failed; details suppressed.');
    });
  }
}
async function createAdminFixture(
  enrichment: boolean,
  enrichmentOverrides: Record<string, unknown>,
  dictionaryFetch?: DictionaryFetch,
  media?: MediaFixture,
  mediaProvider?: MediaProviderFixture,
) {
  const service = await verifiedTestDatabaseService();
  const config = authEnvironment();
  if (media) config.MEDIA = media.settings;
  if (mediaProvider) config.MEDIA_ENRICHMENT = mediaProvider.settings;
  const namespace = 'adm-' + randomBytes(6).toString('hex');
  const owned = {
    topics: [] as string[],
    entries: [] as string[],
    senses: [] as string[],
    media: [] as string[],
    users: [] as string[],
    assignments: [] as string[],
    classrooms: [] as string[],
    attendance: [] as string[],
  };
  const principals = new Map<string, string>();
  const app = await authApp(
    config,
    undefined,
    service,
    enrichment
      ? {
          ENRICHMENT_ENABLED: 'true',
          ENRICHMENT_SYNTHETIC_ENABLED: 'true',
          ...enrichmentOverrides,
          DATABASE_URL: `mysql://127.0.0.1:3306/${process.env.VOCASTEP_LEARNING_TEST_DATABASE ?? 'disabled'}`,
        }
      : {},
    dictionaryFetch,
    media?.storage,
    mediaProvider?.transport,
  );
  const cleanup = async () => {
    try {
      const uploads = await service.client.mediaUploadIntent.findMany({
        where: { createdById: { in: owned.users } },
        select: { assetId: true },
      });
      owned.media.push(...uploads.map((upload) => upload.assetId));
      // Import effects and their mapping are atomic; recover exact fixture IDs even
      // when an assertion failed before the caller could register those IDs.
      const imports = await service.client.contentImportBatch.findMany({
        where: { ownerId: { in: owned.users } },
        include: { rows: true },
      });
      for (const batch of imports) {
        if (
          batch.topicId &&
          batch.target &&
          typeof batch.target === 'object' &&
          !Array.isArray(batch.target) &&
          'newTopic' in batch.target
        )
          owned.topics.push(batch.topicId);
        for (const row of batch.rows) {
          if (
            !row.result ||
            typeof row.result !== 'object' ||
            Array.isArray(row.result)
          )
            continue;
          if (
            row.status === 'COMMITTED_DRAFT' &&
            typeof row.result.senseId === 'string'
          )
            owned.senses.push(row.result.senseId);
          if (row.result.entryCreated && typeof row.result.entryId === 'string')
            owned.entries.push(row.result.entryId);
        }
      }
      const audit = await service.client.auditLog.findMany({
        where: { actorId: { in: owned.users } },
        select: { id: true },
      });
      await service.client.$transaction([
        service.client.mediaAutoAttachment.deleteMany({
          where: { ownerId: { in: owned.users } },
        }),
        service.client.mediaAutoItem.deleteMany({
          where: { run: { ownerId: { in: owned.users } } },
        }),
        service.client.mediaAutoRun.deleteMany({
          where: { ownerId: { in: owned.users } },
        }),
        service.client.mediaEnrichmentOperation.deleteMany({
          where: { ownerId: { in: owned.users } },
        }),
        service.client.mediaUploadIntent.deleteMany({
          where: { createdById: { in: owned.users } },
        }),
        service.client.enrichmentDecision.deleteMany({
          where: { suggestion: { ownerId: { in: owned.users } } },
        }),
        service.client.enrichmentSuggestion.deleteMany({
          where: { ownerId: { in: owned.users } },
        }),
        service.client.contentImportAction.deleteMany({
          where: { batchId: { in: imports.map((batch) => batch.id) } },
        }),
        service.client.contentImportRow.deleteMany({
          where: { batchId: { in: imports.map((batch) => batch.id) } },
        }),
        service.client.contentImportBatch.deleteMany({
          where: { id: { in: imports.map((batch) => batch.id) } },
        }),
        service.client.answerRecord.deleteMany({
          where: {
            activityAttempt: { session: { userId: { in: owned.users } } },
          },
        }),
        service.client.learningQuestion.deleteMany({
          where: {
            activityAttempt: { session: { userId: { in: owned.users } } },
          },
        }),
        service.client.learningActivityAttempt.deleteMany({
          where: { session: { userId: { in: owned.users } } },
        }),
        service.client.learningSession.deleteMany({
          where: { userId: { in: owned.users } },
        }),
        service.client.assignmentClassroomTarget.deleteMany({
          where: { assignmentId: { in: owned.assignments } },
        }),
        service.client.assignmentStudentTarget.deleteMany({
          where: { assignmentId: { in: owned.assignments } },
        }),
        service.client.assignment.deleteMany({
          where: { id: { in: owned.assignments } },
        }),
        service.client.attendanceRecord.deleteMany({
          where: { sessionId: { in: owned.attendance } },
        }),
        service.client.attendanceSession.deleteMany({
          where: { id: { in: owned.attendance } },
        }),
        service.client.classroomMembership.deleteMany({
          where: { classroomId: { in: owned.classrooms } },
        }),
        service.client.classroom.deleteMany({
          where: { id: { in: owned.classrooms } },
        }),
        service.client.topicVocabulary.deleteMany({
          where: { topicId: { in: owned.topics } },
        }),
        service.client.topic.deleteMany({
          where: { id: { in: owned.topics } },
        }),
        service.client.vocabularySense.deleteMany({
          where: { id: { in: owned.senses } },
        }),
        service.client.vocabularyEntry.deleteMany({
          where: { id: { in: owned.entries } },
        }),
        service.client.mediaAsset.deleteMany({
          where: { id: { in: owned.media } },
        }),
        service.client.auditLog.deleteMany({
          where: { id: { in: audit.map((a) => a.id) } },
        }),
        service.client.refreshTokenSession.deleteMany({
          where: { userId: { in: owned.users } },
        }),
        service.client.learnerProfile.deleteMany({
          where: { userId: { in: owned.users } },
        }),
        service.client.user.deleteMany({ where: { id: { in: owned.users } } }),
      ]);
    } finally {
      await app.close();
      await service.onModuleDestroy();
    }
  };
  try {
    for (const role of ['ADMIN', 'STUDENT', 'TEACHER'] as const) {
      const id = randomBytes(12).toString('hex');
      owned.users.push(id);
      await service.client.user.create({
        data: {
          id,
          email: `${namespace}-${role.toLowerCase()}@example.test`,
          displayName: 'Isolated admin API fixture',
          passwordHash: 'disabled-test-account',
          role,
        },
      });
      if (!config.AUTH) throw new Error('Missing test auth configuration.');
      principals.set(
        role,
        await new JwtService().signAsync(
          { tokenUse: 'access', role: 'ADMIN' },
          {
            subject: id,
            secret: config.AUTH.secret,
            issuer: config.AUTH.issuer,
            audience: config.AUTH.audience,
            expiresIn: 120,
          },
        ),
      );
    }
  } catch {
    await cleanup();
    throw new Error('Admin fixture setup failed.');
  }
  const call = async (
    method: 'get' | 'post' | 'patch' | 'delete',
    route: string,
    body?: object,
    role: string = 'ADMIN',
  ): Promise<request.Response> => {
    const req = request(app.getHttpServer())
      [method]('/api/v1/' + route)
      .set('Origin', 'http://localhost:3000')
      .set('X-Request-ID', 'admin-db');
    const token = principals.get(role);
    if (token) req.set('Authorization', 'Bearer ' + token);
    if (body !== undefined) req.send(body);
    const response = await req;
    if (response.status === 201) {
      const data = (response.body as EntityBody).data;
      if (route === 'admin/topics') owned.topics.push(data.id);
      if (route === 'admin/vocabulary-entries') owned.entries.push(data.id);
      if (/^admin\/vocabulary-entries\/[^/]+\/senses$/.test(route))
        owned.senses.push(data.id);
      if (route === 'admin/media-assets') owned.media.push(data.id);
      if (route === 'teacher/assignments') owned.assignments.push(data.id);
      if (route === 'classrooms') owned.classrooms.push(data.id);
      if (/^classrooms\/[^/]+\/attendance-sessions$/.test(route))
        owned.attendance.push(data.id);
    }
    return response;
  };
  const createTopic = async (suffix = 'topic', level = 'A1') => {
    const r = await call('post', 'admin/topics', {
      slug: `${namespace}-${suffix}`,
      title: `${namespace} ${suffix}`,
      description: 'Illustrative test topic, not production learning material.',
      cefrLevel: level,
    });
    if (r.status !== 201) throw new Error('Topic fixture creation failed.');
    return (r.body as EntityBody).data;
  };
  const createEntry = async (suffix: string) => {
    const r = await call('post', 'admin/vocabulary-entries', {
      headword: `${namespace} ${suffix}`,
    });
    if (r.status !== 201) throw new Error('Entry fixture creation failed.');
    return (r.body as EntityBody).data;
  };
  const createSense = async (entryId: string, level = 'A1') => {
    const r = await call('post', `admin/vocabulary-entries/${entryId}/senses`, {
      meaningVi: 'nghĩa minh họa',
      cefrLevel: level,
    });
    if (r.status !== 201) throw new Error('Sense fixture creation failed.');
    return (r.body as EntityBody).data;
  };
  const createMedia = async (
    type: 'IMAGE' | 'AUDIO',
    approve = true,
    opaque = false,
  ) => {
    const r = await call('post', 'admin/media-assets', {
      type,
      publicUrl: `https://media.example.test/${opaque ? randomBytes(12).toString('hex') : namespace}.${type === 'IMAGE' ? 'png' : 'mp3'}`,
      mimeType: type === 'IMAGE' ? 'image/png' : 'audio/mpeg',
      altText: type === 'IMAGE' ? 'A specific synthetic object' : undefined,
      locale: type === 'AUDIO' ? 'en-GB' : undefined,
      accent: type === 'AUDIO' ? 'British English' : undefined,
      source: 'Synthetic test fixture',
      attribution: 'Synthetic author for isolated tests',
      license: 'Test-only assertion, no production licence claim',
    });
    if (r.status !== 201) throw new Error('Media fixture creation failed.');
    const media = (r.body as EntityBody).data;
    if (approve) {
      const approved = await call(
        'post',
        `admin/media-assets/${media.id}/approve`,
        {},
      );
      if (approved.status !== 200) throw new Error('Fixture approval failed.');
    }
    return media;
  };
  const publishable = async (suffix = 'ready', opaqueMedia = false) => {
    const topic = await createTopic(suffix);
    const entryIds: string[] = [],
      senseIds: string[] = [],
      imageIds: string[] = [],
      audioIds: string[] = [];
    for (let i = 0; i < 5; i++) {
      const entry = await createEntry(`${suffix} word ${i}`);
      const sense = await createSense(entry.id);
      const image = await createMedia('IMAGE', true, opaqueMedia);
      const audio = await createMedia('AUDIO', true, opaqueMedia);
      entryIds.push(entry.id);
      senseIds.push(sense.id);
      imageIds.push(image.id);
      audioIds.push(audio.id);
      const responses = await Promise.all([
        call('patch', `admin/vocabulary-entries/${entry.id}`, {
          pronunciationAudioId: audio.id,
        }),
        call('patch', `admin/vocabulary-senses/${sense.id}`, {
          imageMediaId: image.id,
        }),
      ]);
      if (responses.some((r) => r.status !== 200))
        throw new Error('Fixture attachment failed.');
      const association = await call(
        'post',
        `admin/topics/${topic.id}/vocabulary`,
        { vocabularySenseId: sense.id, displayOrder: i },
      );
      if (association.status !== 201)
        throw new Error('Fixture association failed.');
    }
    return { topic, entryIds, senseIds, imageIds, audioIds };
  };
  return {
    service,
    app,
    namespace,
    owned,
    principals,
    call,
    createTopic,
    createEntry,
    createSense,
    createMedia,
    publishable,
    cleanup,
  };
}

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { verifiedTestDatabaseService } from './support/database-client';
import { databaseFailure } from './support/local-database';
import { validateEnvironment } from '../src/config/environment';
import type { Environment } from '../src/config/environment';
import { MediaService } from '../src/media/media.service';
import { PrismaMediaRepository } from '../src/media/media.repository';
import { FakeStorageProvider } from './support/memory-media';
import { AdminService } from '../src/admin/admin.service';
import { AdminRepository } from '../src/admin/admin.repository';
import { PublicationService } from '../src/admin/publication.service';

void describe('media lifecycle: real guarded MariaDB, fake object storage', () => {
  void it('persists intents, serializes idempotent finalize/replay, requires review, protects pointers and cleans exact fixtures', async () => {
    const db = await verifiedTestDatabaseService();
    const actor = randomBytes(12).toString('hex');
    const other = randomBytes(12).toString('hex');
    const ids: string[] = [];
    const assetIds: string[] = [];
    try {
      await db.client.user.createMany({
        data: [actor, other].map((id) => ({
          id,
          email: `storage-${id}@example.test`,
          passwordHash: 'disabled-test-account',
          displayName: 'Isolated media fixture',
          role: 'ADMIN' as const,
        })),
      });
      const config = new ConfigService<Environment, true>(
        validateEnvironment({
          NODE_ENV: 'test',
          MEDIA_STORAGE_PROVIDER: 's3',
          MEDIA_STORAGE_ENDPOINT: 'https://storage.example.invalid',
          MEDIA_STORAGE_REGION: 'auto',
          MEDIA_STORAGE_BUCKET: 'fixture-bucket',
          MEDIA_STORAGE_ACCESS_KEY_ID: randomBytes(16).toString('hex'),
          MEDIA_STORAGE_SECRET_ACCESS_KEY: randomBytes(32).toString('hex'),
          MEDIA_PUBLIC_BASE_URL:
            'https://api.example.invalid/api/v1/media-assets',
        }),
      );
      const storage = new FakeStorageProvider();
      const repository = new PrismaMediaRepository(db);
      const media = new MediaService(config, repository, storage);
      const admin = new AdminService(
        new AdminRepository(db),
        new PublicationService(),
        config,
      );
      const data = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
      const input = {
        requestId: randomUUID(),
        type: 'IMAGE' as const,
        filename: 'fixture.png',
        mimeType: 'image/png',
        byteSize: data.length,
        sha256: createHash('sha256').update(data).digest('hex'),
        source: 'Synthetic isolated test fixture',
        attribution: 'Test author assertion',
        license: 'Test-only assertion',
        altText: 'Synthetic fixture image',
      };
      const [t1, t2] = await Promise.all([
        media.create(actor, input),
        media.create(actor, input),
      ]);
      ids.push(t1.id);
      assert.equal(t1.id, t2.id);
      const intent = await db.client.mediaUploadIntent.findUniqueOrThrow({
        where: { id: t1.id },
      });
      assetIds.push(intent.assetId);
      storage.objects.set(intent.pendingKey, { data, mime: 'image/png' });
      await assert.rejects(media.finalize(other, t1.id));
      const [a, b] = await Promise.all([
        media.finalize(actor, t1.id),
        media.finalize(actor, t1.id),
      ]);
      assert.equal(a.id, b.id);
      assert.equal(a.status, 'DRAFT');
      assert.equal(a.publicUrl, null);
      assert.equal(a.reviewedById, null);
      assert.equal(
        await db.client.mediaAsset.count({ where: { id: intent.assetId } }),
        1,
      );
      assert.equal(
        await db.client.auditLog.count({
          where: {
            actorId: actor,
            action: 'content.media.upload',
            targetId: a.id,
          },
        }),
        1,
      );
      await assert.rejects(media.publicDownload(a.id));
      await assert.rejects(
        admin.patchMedia(actor, a.id, { storageKey: 'other-project/file' }),
      );
      const approved = await admin.approve(actor, a.id);
      assert.equal(approved.status, 'APPROVED');
      assert.equal(approved.reviewedById, actor);
      assert.equal(
        approved.publicUrl,
        `https://api.example.invalid/api/v1/media-assets/${a.id}`,
      );
      assert.deepEqual((await media.publicDownload(a.id)).data, data);
      const rejected = await admin.reject(
        actor,
        a.id,
        'Synthetic review rejection',
      );
      assert.equal(rejected.status, 'ARCHIVED');
      assert.equal(rejected.publicUrl, null);
      await assert.rejects(media.publicDownload(a.id));
      await assert.rejects(media.cancel(actor, t1.id));
      assert(storage.objects.has(intent.verifiedKey));
      const cancelled = await media.create(actor, {
        ...input,
        requestId: randomUUID(),
      });
      ids.push(cancelled.id);
      await media.cancel(actor, cancelled.id);
      await assert.rejects(media.finalize(actor, cancelled.id));
    } catch (error) {
      throw databaseFailure(error, 'media-storage');
    } finally {
      try {
        // Include any reservation created before an assertion failed; select only
        // our two unique fixture actors, never existing users or shared objects.
        const owned = await db.client.mediaUploadIntent.findMany({
          where: { createdById: { in: [actor, other] } },
          select: { id: true, assetId: true },
        });
        await db.client.$transaction([
          db.client.mediaUploadIntent.deleteMany({
            where: {
              id: { in: [...ids, ...owned.map((i) => i.id)] },
              createdById: { in: [actor, other] },
            },
          }),
          db.client.mediaAsset.deleteMany({
            where: {
              id: { in: [...assetIds, ...owned.map((i) => i.assetId)] },
            },
          }),
          db.client.auditLog.deleteMany({
            where: { actorId: { in: [actor, other] } },
          }),
          db.client.user.deleteMany({ where: { id: { in: [actor, other] } } }),
        ]);
      } finally {
        await db.onModuleDestroy();
      }
    }
  });
});

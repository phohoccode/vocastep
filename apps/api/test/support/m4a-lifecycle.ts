import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import request from 'supertest';
import type { adminFixture } from './admin-fixture';
import type { MediaAsset } from '../../src/generated/prisma/client';
import { PublicationService } from '../../src/admin/publication.service';
import type { StorageProvider } from '../../src/media/storage.provider';
import { audioFixture } from './audio-fixtures';
import { binaryResponse } from './binary-response';
export type M4aFixture = Parameters<Parameters<typeof adminFixture>[0]>[0];
export interface M4aTicket {
  id: string;
  url: string;
  headers: Record<string, string>;
}
const data = <T>(response: { body: unknown }): T =>
  (response.body as { data: T }).data;
export const m4aInput = (bytes: Buffer, mimeType = 'audio/mp4') => ({
  requestId: randomUUID(),
  type: 'AUDIO' as const,
  filename: 'generated-tone.m4a',
  mimeType,
  byteSize: bytes.length,
  sha256: createHash('sha256').update(bytes).digest('hex'),
  source: 'Self-generated 440 Hz test signal; no third-party recording',
  attribution: 'VocaStep test fixture author',
  license: 'CC0-1.0',
  locale: 'en-GB',
  accent: 'Generated tone; no human speech',
});
/** Identical HTTP/Prisma assertions for fake storage and separately opted-in scoped R2. */
export async function verifyM4aLifecycle(
  f: M4aFixture,
  storage: StorageProvider,
  transfer: {
    put: (ticket: M4aTicket, key: string, bytes: Buffer) => Promise<void>;
    preview: (url: string, key: string, bytes: Buffer) => Promise<void>;
  },
): Promise<void> {
  const limits = await f.call('get', 'admin/media-uploads/limits');
  assert.equal(limits.status, 200);
  assert(
    data<{ audioTypes: string[] }>(limits).audioTypes.includes('audio/mp4'),
  );
  assert(
    data<{ audioTypes: string[] }>(limits).audioTypes.includes('audio/x-m4a'),
  );
  for (const [index, mime] of ['audio/mp4', 'audio/x-m4a'].entries()) {
    const bytes = audioFixture(
      index === 0 ? 'tone-aac-lc.m4a' : 'tone-aac-stereo.m4a',
    );
    const input = m4aInput(bytes, mime),
      entry = await f.createEntry(`m4a ${index}`),
      sense = await f.createSense(entry.id);
    const created = await f.call('post', 'admin/media-uploads/intents', input);
    assert.equal(created.status, 201);
    const ticket = data<M4aTicket>(created);
    assert.equal(ticket.headers['Content-Type'], 'audio/mp4');
    const intent = await f.service.client.mediaUploadIntent.findUniqueOrThrow({
      where: { id: ticket.id },
    });
    assert.equal(intent.mimeType, 'audio/mp4');
    // Authenticate a second, owned ADMIN fixture to verify ownership beyond role checks.
    await f.service.client.user.update({
      where: { id: f.owned.users[2] },
      data: { role: 'ADMIN' },
    });
    try {
      assert.equal(
        (
          await f.call(
            'post',
            `admin/media-uploads/intents/${ticket.id}/finalize`,
            {},
            'TEACHER',
          )
        ).status,
        404,
      );
    } finally {
      await f.service.client.user.update({
        where: { id: f.owned.users[2] },
        data: { role: 'TEACHER' },
      });
    }
    await transfer.put(ticket, intent.pendingKey, bytes);
    const finalize = () =>
      f.call('post', `admin/media-uploads/intents/${ticket.id}/finalize`, {});
    const first = await finalize();
    assert.equal(first.status, 200);
    const asset = data<MediaAsset>(first);
    assert.equal(asset.status, 'DRAFT');
    assert.equal(asset.publicUrl, null);
    assert.equal(asset.reviewedById, null);
    assert.equal(asset.mimeType, 'audio/mp4');
    assert.equal(asset.byteSize, bytes.length);
    assert.equal(asset.sha256, input.sha256);
    const stored = await f.service.client.mediaAsset.findUniqueOrThrow({
      where: { id: asset.id },
    });
    assert.equal(stored.storageKey, intent.verifiedKey);
    assert.deepEqual(
      await storage.read(intent.verifiedKey, bytes.length),
      bytes,
    );
    assert.equal(
      (await storage.inspect(intent.verifiedKey))?.mime,
      'audio/mp4',
    );
    assert.equal(data<MediaAsset>(await finalize()).id, asset.id);
    assert.equal(
      await f.service.client.mediaAsset.count({ where: { id: asset.id } }),
      1,
    );
    assert.equal(
      (await f.call('get', `media-assets/${asset.id}`, undefined, 'ANONYMOUS'))
        .status,
      404,
    );
    assert(
      new PublicationService()
        .mediaIssues(stored, 'audio', true)
        .some((x) => x.codes.includes('reviewRequired')),
    );
    const preview = await f.call(
      'get',
      `admin/media-uploads/${asset.id}/preview`,
    );
    assert.equal(preview.status, 200);
    await transfer.preview(
      data<{ url: string }>(preview).url,
      intent.verifiedKey,
      bytes,
    );
    // Existing editing policy permits a DRAFT pointer; it does not approve or publish it.
    assert.equal(
      (
        await f.call('patch', `admin/vocabulary-entries/${entry.id}`, {
          pronunciationAudioId: asset.id,
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await f.call('patch', `admin/vocabulary-senses/${sense.id}`, {
          imageMediaId: asset.id,
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await f.service.client.vocabularySense.findUniqueOrThrow({
          where: { id: sense.id },
        })
      ).imageMediaId,
      null,
    );
    const approved = await f.call(
      'post',
      `admin/media-assets/${asset.id}/approve`,
      {},
    );
    assert.equal(approved.status, 200);
    assert.equal(data<MediaAsset>(approved).status, 'APPROVED');
    assert.equal(
      (
        await f.service.client.vocabularyEntry.findUniqueOrThrow({
          where: { id: entry.id },
        })
      ).pronunciationAudioId,
      asset.id,
    );
    const publicBytes = await request(f.app.getHttpServer())
      .get(`/api/v1/media-assets/${asset.id}`)
      .buffer(true)
      .parse(binaryResponse)
      .expect(200);
    assert.equal(publicBytes.headers['content-type'], 'audio/mp4');
    assert.equal(publicBytes.headers['x-content-type-options'], 'nosniff');
    assert.deepEqual(publicBytes.body as unknown, bytes);
    const rejected = await f.call(
      'post',
      `admin/media-assets/${asset.id}/reject`,
      { reason: 'Completed isolated fixture review' },
    );
    assert.equal(rejected.status, 200);
    assert.equal(data<MediaAsset>(rejected).status, 'ARCHIVED');
    assert.equal(
      (await f.call('get', `media-assets/${asset.id}`, undefined, 'ANONYMOUS'))
        .status,
      404,
    );
    assert.equal(
      (
        await f.service.client.vocabularyEntry.findUniqueOrThrow({
          where: { id: entry.id },
        })
      ).status,
      'DRAFT',
    );
  }
}

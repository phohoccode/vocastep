import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { adminFixture } from './support/admin-fixture';

interface Association {
  topicId: string;
  vocabularySenseId: string;
  displayOrder: number;
  note: string | null;
}
interface TopicDetail {
  status: string;
  vocabulary: Association[];
}
interface Failure {
  error: {
    code: string;
    details: { field: string; codes: string[] }[];
  };
}
const data = <T>(r: { body: unknown }) => (r.body as { data: T }).data;
const failure = (r: { body: unknown }) => r.body as Failure;

void describe('04H note: real Nest HTTP/Prisma on guarded isolated database', () => {
  void it('stores and reads optional/empty/trimmed/255-character notes with explicit order and unchanged DRAFT states', async () => {
    await adminFixture(async (f) => {
      const topic = await f.createTopic('notes', 'B1');
      const route = `admin/topics/${topic.id}/vocabulary`;
      const expected: Association[] = [];
      const cases = [
        { input: {}, stored: null },
        { input: { note: '' }, stored: '' },
        { input: { note: '   ' }, stored: '' },
        { input: { note: '  Ghi chú biên tập  ' }, stored: 'Ghi chú biên tập' },
        { input: { note: 'x'.repeat(255) }, stored: 'x'.repeat(255) },
      ];
      for (const [i, test] of cases.entries()) {
        const entry = await f.createEntry(`note ${i}`);
        const sense = await f.createSense(entry.id, 'B1');
        const displayOrder = 50 - i * 10;
        const r = await f.call('post', route, {
          vocabularySenseId: sense.id,
          displayOrder,
          ...test.input,
        });
        assert.equal(r.status, 201);
        const link = {
          topicId: topic.id,
          vocabularySenseId: sense.id,
          displayOrder,
          note: test.stored,
        };
        assert.deepEqual(data<Association>(r), link);
        assert.deepEqual(
          await f.service.client.topicVocabulary.findUniqueOrThrow({
            where: {
              topicId_vocabularySenseId: {
                topicId: topic.id,
                vocabularySenseId: sense.id,
              },
            },
          }),
          link,
        );
        expected.push(link);
        const persisted =
          await f.service.client.vocabularySense.findUniqueOrThrow({
            where: { id: sense.id },
            include: { entry: true },
          });
        assert.equal(persisted.status, 'DRAFT');
        assert.equal(persisted.entry.status, 'DRAFT');
      }
      const read = await f.call('get', `admin/topics/${topic.id}`);
      assert.equal(read.status, 200);
      const detail = data<TopicDetail>(read);
      assert.equal(detail.status, 'DRAFT');
      assert.deepEqual(
        detail.vocabulary.map(
          ({ topicId, vocabularySenseId, displayOrder, note }) => ({
            topicId,
            vocabularySenseId,
            displayOrder,
            note,
          }),
        ),
        expected.sort((a, b) => a.displayOrder - b.displayOrder),
      );
      const first = expected[0];
      const patchRoute = `${route}/${first.vocabularySenseId}`;
      const patch = await f.call('patch', patchRoute, {
        note: '  Updated note  ',
      });
      assert.equal(patch.status, 200);
      assert.equal(data<Association>(patch).note, 'Updated note');
      const reorder = await f.call('patch', patchRoute, { displayOrder: 77 });
      assert.equal(reorder.status, 200);
      assert.equal(data<Association>(reorder).note, 'Updated note');
      assert.equal(data<Association>(reorder).displayOrder, 77);
      const reread = await f.call('get', `admin/topics/${topic.id}`);
      assert.equal(reread.status, 200);
      assert.equal(
        data<TopicDetail>(reread).vocabulary.at(-1)?.note,
        'Updated note',
      );
      const clear = await f.call('patch', patchRoute, { note: '' });
      assert.equal(clear.status, 200);
      assert.equal(data<Association>(clear).note, '');
      const publish = await f.call(
        'post',
        `admin/topics/${topic.id}/publish`,
        {},
      );
      assert.equal(publish.status, 400); // Missing approved image/audio still blocks publication.
      assert.equal(failure(publish).error.code, 'VALIDATION_ERROR');
      assert.equal(
        (
          await f.service.client.topic.findUniqueOrThrow({
            where: { id: topic.id },
          })
        ).status,
        'DRAFT',
      );
    });
  });

  void it('rejects malformed/null notes without writes and preserves auth, CEFR, membership, uniqueness and draft gates', async () => {
    await adminFixture(async (f) => {
      const topic = await f.createTopic('invalid-notes', 'B1');
      const entry = await f.createEntry('note guards');
      const sense = await f.createSense(entry.id, 'B1');
      const route = `admin/topics/${topic.id}/vocabulary`;
      const input = { vocabularySenseId: sense.id, displayOrder: 9 };
      const original = await f.call('post', route, {
        ...input,
        note: 'Preserve me',
      });
      assert.equal(original.status, 201);
      const before = data<Association>(original);
      const pendingEntry = await f.createEntry('pending note');
      const pending = await f.createSense(pendingEntry.id, 'B1');
      const auditCount = await f.service.client.auditLog.count({
        where: { targetId: topic.id },
      });
      for (const method of ['post', 'patch'] as const) {
        for (const note of [null, {}, ['text'], 42, false, 'x'.repeat(256)]) {
          const r = await f.call(
            method,
            method === 'post' ? route : `${route}/${sense.id}`,
            method === 'post'
              ? { vocabularySenseId: pending.id, displayOrder: 10, note }
              : { note },
          );
          assert.equal(r.status, 400);
          assert.equal(failure(r).error.code, 'VALIDATION_ERROR');
          assert.deepEqual(
            failure(r).error.details.map(({ field, codes }) => ({
              field,
              codes,
            })),
            [
              {
                field: 'note',
                codes:
                  typeof note === 'string'
                    ? ['maxLength']
                    : ['maxLength', 'isString'],
              },
            ],
          );
        }
      }
      assert.deepEqual(
        await f.service.client.topicVocabulary.findMany({
          where: { topicId: topic.id },
        }),
        [before],
      );
      assert.equal(
        await f.service.client.auditLog.count({
          where: { targetId: topic.id },
        }),
        auditCount,
      );
      const duplicate = await f.call('post', route, input);
      assert.equal(duplicate.status, 409);
      assert(
        failure(duplicate).error.details.some((d) =>
          d.codes.includes('duplicate'),
        ),
      );
      assert.equal(
        (
          await f.call('post', route, {
            vocabularySenseId: pending.id,
            displayOrder: 9,
          })
        ).status,
        409,
      );
      const a1 = await f.createSense(pendingEntry.id, 'A1');
      const mismatch = await f.call('post', route, {
        vocabularySenseId: a1.id,
        displayOrder: 10,
      });
      assert.equal(mismatch.status, 400);
      assert(
        failure(mismatch).error.details.some((d) =>
          d.codes.includes('levelMismatch'),
        ),
      );
      assert.equal((await f.call('post', route, input, 'STUDENT')).status, 403);
      assert.equal((await f.call('post', route, input, 'TEACHER')).status, 403);
      assert.equal(
        (await f.call('post', route, input, 'ANONYMOUS')).status,
        401,
      );
      const other = await f.createTopic('foreign-note', 'B1');
      assert.equal(
        (
          await f.call(
            'patch',
            `admin/topics/${other.id}/vocabulary/${sense.id}`,
            { note: 'Other topic' },
          )
        ).status,
        404,
      );
      assert.equal(
        (await f.call('post', `admin/topics/${topic.id}/archive`, {})).status,
        200,
      );
      assert.equal(
        (
          await f.call('post', route, {
            vocabularySenseId: pending.id,
            displayOrder: 10,
          })
        ).status,
        409,
      );
      assert.deepEqual(
        await f.service.client.topicVocabulary.findMany({
          where: { topicId: topic.id },
        }),
        [before],
      );
    });
  });
});

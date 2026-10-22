import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { describe, it } from 'node:test';
import request from 'supertest';
import { PasswordService } from '../src/auth/password.service';
import { CEFR_LEVELS } from '../src/content/cefr.catalog';
import type { AssignmentService } from '../src/assignments/assignment.service';
import { adminFixture } from './support/admin-fixture';

type Fixture = Parameters<Parameters<typeof adminFixture>[0]>[0];
type Assignment = Awaited<ReturnType<AssignmentService['detail']>>;
interface TopicPage {
  success: boolean;
  data: { id: string; title: string; level: { code: string } }[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}
const data = <T>(response: { body: unknown }) =>
  (response.body as { data: T }).data;
async function topics(f: Fixture, query = '', role = 'TEACHER') {
  const response = await f.call('get', `topics?${query}`, undefined, role);
  assert.equal(response.status, 200);
  const body = response.body as TopicPage;
  assert.equal(body.success, true);
  return body;
}
async function draft(f: Fixture, topicId: string, fields: object = {}) {
  return f.call(
    'post',
    'teacher/assignments',
    { title: 'Picker regression', topicId, targetCefrLevel: 'A1', ...fields },
    'TEACHER',
  );
}

void describe('07I-A teacher topic picker via actual HTTP/auth/Prisma', () => {
  void it('logs in a Teacher, selects real B1 metadata and persists exact topic/CEFR/class/student targets', () =>
    adminFixture(async (f) => {
      assert.deepEqual((await topics(f)).meta, {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
      });
      const content = await f.publishable('picker-b1', true);
      // Change only exact owned fixtures, then exercise the real editorial publish gate.
      await f.service.client.topic.update({
        where: { id: content.topic.id },
        data: { cefrLevel: 'B1' },
      });
      await f.service.client.vocabularySense.updateMany({
        where: { id: { in: content.senseIds } },
        data: { cefrLevel: 'B1' },
      });
      assert.equal(
        (await f.call('post', `admin/topics/${content.topic.id}/publish`, {}))
          .status,
        200,
      );
      const password = randomBytes(24).toString('base64url');
      const teacher = await f.service.client.user.update({
        where: { id: f.owned.users[2] },
        data: { passwordHash: await f.app.get(PasswordService).hash(password) },
        select: { email: true },
      });
      const login = await request(f.app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('Origin', 'http://localhost:3000')
        .send({ email: teacher.email, password });
      // Never include the login body (tokens/cookies) in assertion output.
      assert.equal(login.status, 200);
      const token = data<{ accessToken: string }>(login).accessToken;
      assert.equal(typeof token, 'string');
      f.principals.set('TEACHER', token);
      const all = await topics(f, 'page=1&limit=50');
      assert.equal(all.data.length, 1);
      assert.equal(all.data[0].id, content.topic.id);
      assert.equal(all.data[0].level.code, 'B1');
      assert.deepEqual((await topics(f, 'level=A1&limit=50')).data, []);
      for (const role of ['ADMIN', 'STUDENT', 'ANONYMOUS'])
        assert.deepEqual((await topics(f, 'limit=50', role)).data, all.data);
      assert.equal(
        (await f.call('get', 'admin/topics', undefined, 'TEACHER')).status,
        403,
      );
      for (const [role, status] of [
        ['ADMIN', 403],
        ['STUDENT', 403],
        ['ANONYMOUS', 401],
      ] as const)
        assert.equal(
          (await f.call('post', 'teacher/assignments', {}, role)).status,
          status,
        );

      const classroom = await f.call(
        'post',
        'classrooms',
        { name: 'Picker class', targetCefrLevel: 'B1' },
        'TEACHER',
      );
      assert.equal(classroom.status, 201);
      const classroomId = data<{ id: string }>(classroom).id;
      const studentId = f.owned.users[1];
      await f.service.client.classroomMembership.create({
        data: { classroomId, studentId },
      });
      const created = await draft(f, all.data[0].id, {
        targetCefrLevel: all.data[0].level.code,
        classroomIds: [classroomId],
        studentIds: [studentId],
        maxRuns: 2,
        passPercent: 80,
      });
      assert.equal(created.status, 201);
      const assignment = data<Assignment>(created);
      const read = await f.call(
        'get',
        `teacher/assignments/${assignment.id}`,
        undefined,
        'TEACHER',
      );
      assert.equal(read.status, 200);
      assert.deepEqual(data<Assignment>(read), assignment);
      assert.equal(assignment.topicId, content.topic.id);
      assert.equal(assignment.targetCefrLevel, 'B1');
      assert.equal(assignment.topic.cefrLevel, 'B1');
      assert.deepEqual(
        assignment.classroomTargets.map((t) => t.classroomId),
        [classroomId],
      );
      assert.deepEqual(
        assignment.studentTargets.map((t) => t.studentId),
        [studentId],
      );
      const stored = await f.service.client.assignment.findUniqueOrThrow({
        where: { id: assignment.id },
      });
      assert.equal(stored.topicId, content.topic.id);
      assert.equal(stored.targetCefrLevel, 'B1');
      for (const invalid of [
        { targetCefrLevel: 'A1' },
        { targetCefrLevel: null },
        { targetCefrLevel: 'C3' },
        { teacherId: studentId },
        { status: 'PUBLISHED' },
      ])
        assert.equal(
          (
            await draft(f, content.topic.id, {
              targetCefrLevel: 'B1',
              ...invalid,
            })
          ).status,
          400,
        );
      assert.equal(
        (
          await f.call(
            'patch',
            `teacher/assignments/${assignment.id}`,
            { targetCefrLevel: 'A1' },
            'TEACHER',
          )
        ).status,
        400,
      );
      assert.equal(
        (await draft(f, 'missing', { targetCefrLevel: 'B1' })).status,
        404,
      );
      assert.equal(
        (
          await f.call(
            'post',
            `teacher/assignments/${assignment.id}/publish`,
            {},
            'TEACHER',
          )
        ).status,
        200,
      );
      await f.service.client.user.update({
        where: { id: f.owned.users[2] },
        data: { status: 'INACTIVE' },
      });
      assert.equal(
        (await f.call('get', 'teacher/assignments', undefined, 'TEACHER'))
          .status,
        401,
      );
      // Catalogue is intentionally public even when the caller's account is inactive.
      assert.equal((await topics(f)).meta.total, 1);
    }));

  void it('paginates 0/50/51/101 public topics across every level with stable ties, literal search and excluded editorial states', () =>
    adminFixture(async (f) => {
      assert.deepEqual((await topics(f)).data, []);
      const insert = async (start: number, end: number) => {
        const records = Array.from({ length: end - start }, (_, offset) => {
          const n = start + offset;
          const id = `${f.namespace}-${String(n).padStart(3, '0')}`;
          f.owned.topics.push(id);
          return {
            id,
            slug: id,
            title: `${f.namespace} tied`,
            description:
              n === 100
                ? 'last page needle %_ literal'
                : 'Metadata-only isolated fixture',
            cefrLevel: CEFR_LEVELS[n % CEFR_LEVELS.length].code,
            status: 'PUBLISHED' as const,
            publishedAt: new Date('2026-01-01T00:00:00Z'),
          };
        });
        // Metadata-only fixtures do not claim publication/learning readiness.
        await f.service.client.topic.createMany({ data: records });
      };
      await insert(0, 50);
      assert.equal((await topics(f, 'limit=50')).data.length, 50);
      assert.equal((await topics(f, 'limit=50')).meta.totalPages, 1);
      await insert(50, 51);
      assert.equal((await topics(f, 'limit=50&page=2')).data.length, 1);
      assert.equal((await topics(f, 'limit=50')).meta.totalPages, 2);
      await insert(51, 101);
      const pages = [];
      for (let page = 1; page <= 3; page++) {
        const result = await topics(f, `limit=50&page=${page}`);
        assert.deepEqual(result.meta, {
          page,
          limit: 50,
          total: 101,
          totalPages: 3,
        });
        pages.push(...result.data);
      }
      assert.deepEqual(
        pages.map((t) => t.id),
        f.owned.topics,
      );
      assert.equal(new Set(pages.map((t) => t.id)).size, 101);
      assert.deepEqual((await topics(f, 'limit=50')).data, pages.slice(0, 50));
      assert.deepEqual((await topics(f, 'limit=50&page=4')).data, []);
      for (const level of CEFR_LEVELS) {
        const filtered = await topics(f, `level=${level.code}&limit=50`);
        assert(filtered.data.length > 0);
        assert(filtered.data.every((t) => t.level.code === level.code));
      }
      for (const search of ['last page needle', '%_']) {
        const found = await topics(
          f,
          `search=${encodeURIComponent(search)}&limit=1`,
        );
        assert.equal(found.meta.total, 1);
        assert.equal(found.data[0].id, f.owned.topics[100]);
      }
      assert.deepEqual((await topics(f, 'search=not-present')).data, []);
      for (const query of [
        'limit=100',
        'limit=51',
        'page=0',
        'status=PUBLISHED',
        'level=null',
        'level=A1&level=B1',
        `search=${'x'.repeat(101)}`,
      ]) {
        const invalid = await f.call(
          'get',
          `topics?${query}`,
          undefined,
          'TEACHER',
        );
        assert.equal(invalid.status, 400);
        assert.equal(
          (invalid.body as { error: { code: string } }).error.code,
          'VALIDATION_ERROR',
        );
      }
      for (const [suffix, status, publishedAt] of [
        ['draft', 'DRAFT', null],
        ['archived', 'ARCHIVED', new Date('2026-01-01')],
        ['future', 'PUBLISHED', new Date('2099-01-01')],
        ['undated', 'PUBLISHED', null],
      ] as const) {
        const topic = await f.createTopic(suffix);
        await f.service.client.topic.update({
          where: { id: topic.id },
          data: { status, publishedAt },
        });
      }
      assert.equal((await topics(f, 'limit=50')).meta.total, 101);
    }));

  void it('preserves draft vs publication vs five-activity readiness gates and rejects mixed sense levels', () =>
    adminFixture(async (f) => {
      const classroom = await f.call(
        'post',
        'classrooms',
        { name: 'Gate class', targetCefrLevel: 'A1' },
        'TEACHER',
      );
      assert.equal(classroom.status, 201);
      const classroomId = data<{ id: string }>(classroom).id;
      await f.service.client.classroomMembership.create({
        data: { classroomId, studentId: f.owned.users[1] },
      });
      const empty = await f.createTopic('unpublished');
      const emptyDraft = await draft(f, empty.id, {
        classroomIds: [classroomId],
      });
      assert.equal(emptyDraft.status, 201);
      const emptyId = data<Assignment>(emptyDraft).id;
      assert.deepEqual((await topics(f)).data, []);
      assert.equal(
        (
          await f.call(
            'post',
            `teacher/assignments/${emptyId}/publish`,
            {},
            'TEACHER',
          )
        ).status,
        400,
      );

      // This existing helper's nonopaque URLs pass editorial policy but fail safeGameUrl.
      const content = await f.publishable('editorial-only', false);
      assert.equal(
        (await f.call('post', `admin/topics/${content.topic.id}/publish`, {}))
          .status,
        200,
      );
      assert.equal((await topics(f)).data[0].id, content.topic.id);
      const created = await draft(f, content.topic.id, {
        classroomIds: [classroomId],
      });
      assert.equal(created.status, 201);
      const id = data<Assignment>(created).id;
      await f.service.client.vocabularySense.update({
        where: { id: content.senseIds[0] },
        data: { cefrLevel: 'B1' },
      });
      assert.equal(
        (
          await f.call(
            'post',
            `teacher/assignments/${id}/publish`,
            {},
            'TEACHER',
          )
        ).status,
        400,
      );
      await f.service.client.vocabularySense.update({
        where: { id: content.senseIds[0] },
        data: { cefrLevel: 'A1' },
      });
      assert.equal(
        (
          await f.call(
            'post',
            `teacher/assignments/${id}/publish`,
            {},
            'TEACHER',
          )
        ).status,
        200,
      );
      assert.equal(
        (await f.call('post', `learner/assignments/${id}/start`, {}, 'STUDENT'))
          .status,
        422,
      );
      assert.equal(
        await f.service.client.learningSession.count({
          where: { assignmentId: id },
        }),
        0,
      );
    }));
});

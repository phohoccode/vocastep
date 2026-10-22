import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { describe, it } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ClassroomRepository } from '../src/classrooms/classroom.repository';
import type { Environment } from '../src/config/environment';
import {
  hashJoinCode,
  JOIN_CODE_TTL_MS,
} from '../src/classrooms/classroom.service';
import { adminFixture } from './support/admin-fixture';

type Fixture = Parameters<Parameters<typeof adminFixture>[0]>[0];
interface RosterPage {
  success: boolean;
  data: { id: string; student: { id: string; displayName: string } }[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}
const data = <T>(response: { body: unknown }) =>
  (response.body as { data: T }).data;
async function classroom(f: Fixture) {
  const response = await f.call(
    'post',
    'classrooms',
    { name: '07J isolated classroom' },
    'TEACHER',
  );
  assert.equal(response.status, 201);
  return data<{ id: string }>(response).id;
}
async function snapshot(f: Fixture, classroomId: string) {
  return {
    classroom: await f.service.client.classroom.findUniqueOrThrow({
      where: { id: classroomId },
    }),
    memberships: await f.service.client.classroomMembership.findMany({
      where: { classroomId },
      orderBy: { id: 'asc' },
    }),
    audit: await f.service.client.auditLog.findMany({
      where: { targetId: classroomId, targetType: 'Classroom' },
      orderBy: { id: 'asc' },
    }),
  };
}
async function roster(f: Fixture, id: string, query = 'page=1&limit=20') {
  const response = await f.call(
    'get',
    `classrooms/${id}/members?${query}`,
    undefined,
    'TEACHER',
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers['cache-control'], 'no-store');
  assert.equal(response.headers.location, undefined);
  assert.equal(response.headers['x-request-id'], 'admin-db');
  const body = response.body as RosterPage;
  assert.equal(body.success, true);
  assert.equal(
    /joinCodeHash|passwordHash|accessToken|refreshToken|"code"|"email"/.test(
      JSON.stringify(body),
    ),
    false,
  );
  return body;
}
async function stableReads(f: Fixture, id: string, count: number) {
  const before = await snapshot(f, id);
  const first = await roster(f, id);
  assert.deepEqual(first.meta, {
    page: 1,
    limit: 20,
    total: count,
    totalPages: Math.ceil(count / 20),
  });
  for (let i = 0; i < 12; i++) {
    assert.deepEqual(await roster(f, id), first);
    const detail = await f.call(
      'get',
      `classrooms/${id}`,
      undefined,
      'TEACHER',
    );
    assert.equal(detail.status, 200);
    assert.equal(
      data<{ _count: { memberships: number } }>(detail)._count.memberships,
      count,
    );
    assert.equal(
      /joinCodeHash|"code"/.test(JSON.stringify(detail.body)),
      false,
    );
  }
  // Booleans prevent the test runner printing private hashes from snapshots on failure.
  assert.equal(
    isDeepStrictEqual(await snapshot(f, id), before),
    true,
    'GET changed persisted class, memberships or audit',
  );
}
async function rotate(f: Fixture, id: string) {
  const response = await f.call(
    'post',
    `classrooms/${id}/join-code/rotate`,
    {},
    'TEACHER',
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers['cache-control'], 'no-store');
  assert.equal(response.headers.location, undefined);
  const result = data<{ classroomId: string; code: string; expiresAt: string }>(
    response,
  );
  assert.equal(result.classroomId, id);
  assert.equal(/^[a-f0-9]{32}$/.test(result.code), true);
  assert.equal(
    isDeepStrictEqual(Object.keys(result).sort(), [
      'classroomId',
      'code',
      'expiresAt',
    ]),
    true,
  );
  return result;
}
async function disable(f: Fixture, id: string) {
  const response = await f.call(
    'post',
    `classrooms/${id}/join-code/disable`,
    {},
    'TEACHER',
  );
  assert.equal(response.status, 200);
  assert.equal(
    data<{ joinCodeEnabled: boolean }>(response).joinCodeEnabled,
    false,
  );
  const stored = await f.service.client.classroom.findUniqueOrThrow({
    where: { id },
  });
  assert.equal(
    stored.joinCodeHash === null &&
      stored.joinCodeExpiresAt === null &&
      !stored.joinCodeEnabled,
    true,
  );
}
async function join(f: Fixture, code: string) {
  return f.call('post', 'student/classrooms/join', { code }, 'STUDENT');
}

void describe('07J-A actual HTTP/Prisma join-code actions and read-only roster', () => {
  void it('keeps 0/1-member roster, full class state and audit stable across repeated GETs, rotations, lost-response retry and disable', () =>
    adminFixture(async (f) => {
      const id = await classroom(f);
      await stableReads(f, id, 0);
      const initial = await snapshot(f, id);
      const first = await rotate(f, id);
      const active = await snapshot(f, id);
      assert.equal(
        active.classroom.joinCodeHash === hashJoinCode(first.code),
        true,
      );
      assert.equal(active.classroom.joinCodeEnabled, true);
      assert.equal(
        active.classroom.joinCodeExpiresAt?.getTime() ===
          new Date(first.expiresAt).getTime(),
        true,
      );
      assert.equal(
        active.classroom.joinCodeExpiresAt!.getTime() -
          active.classroom.joinCodeRotatedAt!.getTime(),
        JOIN_CODE_TTL_MS,
      );
      assert.equal(active.audit.length, initial.audit.length + 1);
      assert.deepEqual(active.memberships, initial.memberships);
      await stableReads(f, id, 0);
      // A replay is a new rotation, not recovery of the lost plaintext response.
      const retry = await rotate(f, id);
      assert.equal(first.code !== retry.code, true);
      assert.equal((await join(f, first.code)).status, 404);
      await stableReads(f, id, 0);
      await disable(f, id);
      assert.equal((await join(f, retry.code)).status, 404);
      await stableReads(f, id, 0);
      const disabled = await snapshot(f, id);
      await disable(f, id);
      const disabledAgain = await snapshot(f, id);
      assert.equal(disabledAgain.audit.length, disabled.audit.length + 1);
      assert.equal(disabledAgain.classroom.joinCodeEnabled, false);

      const current = await rotate(f, id);
      assert.equal((await join(f, current.code)).status, 200);
      const member = await snapshot(f, id);
      assert.equal(member.memberships.length, 1);
      await stableReads(f, id, 1);
      await f.service.client.classroom.update({
        where: { id },
        data: { joinCodeExpiresAt: new Date('2000-01-01T00:00:00Z') },
      });
      await stableReads(f, id, 1);
      assert.equal((await join(f, current.code)).status, 404);
      const changed = await rotate(f, id);
      await disable(f, id);
      assert.equal((await join(f, changed.code)).status, 404);
      await stableReads(f, id, 1);
      assert.deepEqual((await snapshot(f, id)).memberships, member.memberships);
      const final = await snapshot(f, id);
      for (const code of [first.code, retry.code, current.code, changed.code]) {
        assert.equal(JSON.stringify(final.audit).includes(code), false);
        assert.equal(
          JSON.stringify(final.audit).includes(hashJoinCode(code)),
          false,
        );
      }
    }));

  void it('serializes concurrent rotations and rotate/disable races; only committed current code is eligible and final disable persists', () =>
    adminFixture(async (f) => {
      const id = await classroom(f);
      const before = await snapshot(f, id);
      const responses = await Promise.all(
        [0, 1].map(() =>
          f.call('post', `classrooms/${id}/join-code/rotate`, {}, 'TEACHER'),
        ),
      );
      assert.equal(
        responses.every((r) => r.status === 200 || r.status === 409),
        true,
      );
      const committed = responses
        .filter((r) => r.status === 200)
        .map((r) => data<{ code: string }>(r).code);
      assert.equal(committed.length > 0, true);
      const state = await snapshot(f, id);
      assert.equal(state.audit.length - before.audit.length, committed.length);
      assert.equal(
        committed.filter(
          (code) => hashJoinCode(code) === state.classroom.joinCodeHash,
        ).length,
        1,
      );
      for (const code of committed) {
        const expected =
          hashJoinCode(code) === state.classroom.joinCodeHash ? 200 : 404;
        assert.equal((await join(f, code)).status, expected);
      }
      const members = (await snapshot(f, id)).memberships;
      const race = await Promise.all([
        f.call('post', `classrooms/${id}/join-code/rotate`, {}, 'TEACHER'),
        f.call('post', `classrooms/${id}/join-code/disable`, {}, 'TEACHER'),
      ]);
      assert.equal(
        race.every((r) => r.status === 200 || r.status === 409),
        true,
      );
      assert.equal(
        race.some((r) => r.status === 200),
        true,
      );
      const raced = await snapshot(f, id);
      if (raced.classroom.joinCodeEnabled) {
        assert.equal(race[0].status, 200);
        assert.equal(
          raced.classroom.joinCodeHash ===
            hashJoinCode(data<{ code: string }>(race[0]).code),
          true,
        );
      } else {
        assert.equal(
          raced.classroom.joinCodeHash === null &&
            raced.classroom.joinCodeExpiresAt === null,
          true,
        );
      }
      assert.deepEqual(raced.memberships, members);
      // Concurrent commands are ordered by transaction commits, not click order.
      await disable(f, id);
      await stableReads(f, id, 1);
      for (const code of committed)
        assert.equal((await join(f, code)).status, 404);
      if (race[0].status === 200)
        assert.equal(
          (await join(f, data<{ code: string }>(race[0]).code)).status,
          404,
        );
    }));

  void it('paginates 0/1/20/21 active memberships deterministically and rejects bad queries, roles and foreign owners without writes', () =>
    adminFixture(async (f) => {
      const id = await classroom(f);
      const db = f.service.client;
      const members: string[] = [];
      const insert = async (n: number) => {
        for (let i = 0; i < n; i++) {
          const studentId = randomBytes(12).toString('hex');
          const membershipId = randomBytes(12).toString('hex');
          f.owned.users.push(studentId);
          await db.user.create({
            data: {
              id: studentId,
              email: `${f.namespace}-${studentId}@example.test`,
              displayName: 'Synthetic roster member',
              passwordHash: 'disabled-test-account',
              role: 'STUDENT',
            },
          });
          await db.classroomMembership.create({
            data: {
              id: membershipId,
              classroomId: id,
              studentId,
              joinedAt: new Date('2026-01-01T00:00:00Z'),
            },
          });
          members.push(membershipId);
        }
      };
      assert.equal((await roster(f, id)).meta.total, 0);
      await insert(1);
      assert.equal((await roster(f, id)).data.length, 1);
      await insert(19);
      assert.equal((await roster(f, id)).data.length, 20);
      assert.equal((await roster(f, id)).meta.totalPages, 1);
      await insert(1);
      const first = await roster(f, id);
      const second = await roster(f, id, 'page=2&limit=20');
      assert.deepEqual(first.meta, {
        page: 1,
        limit: 20,
        total: 21,
        totalPages: 2,
      });
      assert.deepEqual(second.meta, {
        page: 2,
        limit: 20,
        total: 21,
        totalPages: 2,
      });
      const ids = [...first.data, ...second.data].map((m) => m.id);
      assert.deepEqual(ids, [...members].sort().reverse());
      assert.equal(new Set(ids).size, 21);
      assert.deepEqual((await roster(f, id, 'page=3&limit=20')).data, []);
      assert.deepEqual(await roster(f, id), first);

      const otherId = randomBytes(12).toString('hex');
      f.owned.users.push(otherId);
      await db.user.create({
        data: {
          id: otherId,
          email: `${f.namespace}-other@example.test`,
          displayName: 'Other fixture teacher',
          passwordHash: 'disabled-test-account',
          role: 'TEACHER',
        },
      });
      const auth = f.app
        .get(ConfigService<Environment, true>)
        .get('AUTH', { infer: true });
      assert(auth);
      f.principals.set(
        'OTHER',
        await new JwtService().signAsync(
          { tokenUse: 'access', role: 'ADMIN' },
          {
            subject: otherId,
            secret: auth.secret,
            issuer: auth.issuer,
            audience: auth.audience,
            expiresIn: 120,
          },
        ),
      );
      const before = await snapshot(f, id);
      await assert.rejects(
        f.app.get(ClassroomRepository).transaction(async (tx) => {
          await tx.update(f.owned.users[2], id, {
            joinCodeEnabled: true,
            joinCodeHash: hashJoinCode(randomBytes(16).toString('hex')),
            joinCodeExpiresAt: new Date('2099-01-01T00:00:00Z'),
          });
          await tx.audit(
            'missing-fixture-actor',
            'classroom.join-code.rotate',
            id,
          );
        }),
      );
      assert.equal(
        isDeepStrictEqual(await snapshot(f, id), before),
        true,
        'Failed audit did not roll back join state',
      );
      for (const [role, status] of [
        ['OTHER', 404],
        ['ADMIN', 403],
        ['STUDENT', 403],
        ['ANONYMOUS', 401],
      ] as const) {
        for (const [method, suffix] of [
          ['get', '/members?page=1&limit=20'],
          ['post', '/join-code/rotate'],
          ['post', '/join-code/disable'],
        ] as const)
          assert.equal(
            (
              await f.call(
                method,
                `classrooms/${id}${suffix}`,
                method === 'post' ? {} : undefined,
                role,
              )
            ).status,
            status,
          );
      }
      for (const query of [
        'limit=0',
        'limit=51',
        'limit=100',
        'page=0',
        'page=1.5',
        'limit=20&limit=1',
        'role=ADMIN',
        'status=ACTIVE',
      ]) {
        const response = await f.call(
          'get',
          `classrooms/${id}/members?${query}`,
          undefined,
          'TEACHER',
        );
        assert.equal(response.status, 400);
        assert.equal(
          (response.body as { error: { code: string } }).error.code,
          'VALIDATION_ERROR',
        );
      }
      for (const action of ['rotate', 'disable'])
        assert.equal(
          (
            await f.call(
              'post',
              `classrooms/${id}/join-code/${action}`,
              { teacherId: otherId },
              'TEACHER',
            )
          ).status,
          400,
        );
      assert.equal(isDeepStrictEqual(await snapshot(f, id), before), true);
      await stableReads(f, id, 21);
      await f.call('post', `classrooms/${id}/archive`, {}, 'TEACHER');
      assert.equal(
        (
          await f.call(
            'post',
            `classrooms/${id}/join-code/rotate`,
            {},
            'TEACHER',
          )
        ).status,
        409,
      );
      await disable(f, id); // Existing contract permits disable even on archived classes.
      await stableReads(f, id, 21);
    }));
});

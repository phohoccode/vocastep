import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { randomBytes } from 'node:crypto';
import { verifiedTestDatabaseService } from './support/database-client';
import { databaseFailure } from './support/local-database';

void describe('dedicated local database persistence', () => {
  void it('has the migrated tables, enums, indexes, foreign keys and enforced CHECK', async () => {
    const service = await verifiedTestDatabaseService();
    let stage = 'start';
    try {
      const client = service.client;
      stage = 'ping';
      const ping = await client.$queryRaw<
        { value: number }[]
      >`SELECT 1 AS value`;
      assert.equal(Number(ping[0].value), 1);
      stage = 'migrations';
      const migrations = await client.$queryRaw<{ name: string }[]>`
        SELECT migration_name AS name FROM _prisma_migrations
        WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
        ORDER BY started_at, migration_name`;
      assert.deepEqual(
        migrations.map(({ name }) => name),
        [
          '20261018000000_auth_foundation',
          '20261018010000_refresh_rotation_family',
          '20261018020000_content_foundation',
          '20261018030000_editorial_review',
          '20261019000000_learning_engine',
          '20261019010000_media_storage',
          '20261019020000_classroom_foundation',
          '20261019030000_assignments',
          '20261019040000_attendance',
          '20261020000000_content_import',
          '20261021000000_enrichment',
          '20261022000000_media_enrichment',
          '20261023000000_topic_auto_media',
        ],
      );
      stage = 'tables';
      const tables = await client.$queryRaw<{ name: string }[]>`
        SELECT TABLE_NAME AS name FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = DATABASE()`;
      for (const name of [
        'user',
        'learnerprofile',
        'refreshtokensession',
        'auditlog',
        'classroom',
        'classroommembership',
        'attendancesession',
        'attendancerecord',
        'contentimportbatch',
        'contentimportrow',
        'contentimportaction',
        'mediaenrichmentoperation',
        'mediaautorun',
        'mediaautoitem',
        'mediaautoattachment',
      ]) {
        assert(tables.some((table) => table.name.toLowerCase() === name));
      }
      stage = 'enum';
      const columns = await client.$queryRaw<
        { tableName: string; name: string; type: string }[]
      >`
        SELECT TABLE_NAME AS tableName, COLUMN_NAME AS name, COLUMN_TYPE AS type
        FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
        AND DATA_TYPE = 'enum'`;
      for (const [table, name, type] of [
        ['user', 'role', "enum('STUDENT','TEACHER','ADMIN')"],
        ['user', 'status', "enum('ACTIVE','INACTIVE')"],
        ['vocabularyentry', 'status', "enum('DRAFT','PUBLISHED','ARCHIVED')"],
        [
          'learnerprofile',
          'selectedCefrLevel',
          "enum('PRE_A1','A1','A2','B1','B2','C1','C2')",
        ],
      ]) {
        assert(
          columns.some(
            (column) =>
              column.tableName.toLowerCase() === table &&
              column.name === name &&
              column.type === type,
          ),
        );
      }
      stage = 'stats';
      const indexes = await client.$queryRaw<{ name: string }[]>`
        SELECT DISTINCT INDEX_NAME AS name FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()`;
      for (const name of [
        'PRIMARY',
        'User_email_key',
        'User_role_status_idx',
        'RefreshTokenSession_tokenHash_key',
        'RefreshTokenSession_userId_revokedAt_idx',
        'RefreshTokenSession_expiresAt_idx',
        'RefreshTokenSession_familyId_revokedAt_idx',
        'AuditLog_actorId_createdAt_idx',
        'AuditLog_targetType_targetId_createdAt_idx',
        'MediaAsset_reviewedById_reviewedAt_idx',
        'MediaEnrichmentOperation_ownerId_requestKey_key',
        'MediaEnrichmentOperation_ownerId_inputHash_key',
        'MediaEnrichmentOperation_uploadRequest_key',
        'MediaEnrichmentOperation_mediaId_key',
      ])
        assert(indexes.some((index) => index.name === name));
      stage = 'relations';
      const relations = await client.$queryRaw<
        { name: string; deletion: string; updateRule: string }[]
      >`
        SELECT CONSTRAINT_NAME AS name, DELETE_RULE AS deletion, UPDATE_RULE AS updateRule
        FROM information_schema.REFERENTIAL_CONSTRAINTS
        WHERE CONSTRAINT_SCHEMA = DATABASE()`;
      assert.equal(relations.length, 46);
      assert(
        relations.some(
          (relation) =>
            relation.name === 'MediaAsset_reviewedById_fkey' &&
            relation.deletion === 'SET NULL' &&
            relation.updateRule === 'CASCADE',
        ),
      );
      for (const name of [
        'LearnerProfile_userId_fkey',
        'RefreshTokenSession_userId_fkey',
        'AuditLog_actorId_fkey',
        'MediaUploadIntent_createdById_fkey',
        'Classroom_teacherId_fkey',
        'ClassroomMembership_classroomId_fkey',
        'ClassroomMembership_studentId_fkey',
        'LearningSession_assignmentId_fkey',
        'Assignment_teacherId_fkey',
        'Assignment_topicId_fkey',
        'AssignmentClassroomTarget_assignmentId_fkey',
        'AssignmentClassroomTarget_classroomId_fkey',
        'AssignmentStudentTarget_assignmentId_fkey',
        'AssignmentStudentTarget_studentId_fkey',
        'AttendanceSession_classroomId_fkey',
        'AttendanceSession_createdById_fkey',
        'AttendanceRecord_sessionId_fkey',
        'AttendanceRecord_studentId_fkey',
        'AttendanceRecord_markedById_fkey',
        'ContentImportBatch_ownerId_fkey',
        'ContentImportBatch_topicId_fkey',
        'ContentImportRow_batchId_fkey',
        'ContentImportAction_batchId_fkey',
        'MediaEnrichmentOperation_ownerId_fkey',
        'MediaAutoItem_runId_fkey',
        'MediaAutoAttachment_runId_fkey',
        'MediaEnrichmentOperation_mediaId_fkey',
      ]) {
        assert(
          relations.some(
            (relation) =>
              relation.name === name &&
              relation.deletion === 'RESTRICT' &&
              relation.updateRule === 'CASCADE',
          ),
        );
      }
      stage = 'checks';
      const checks = await client.$queryRaw<{ name: string }[]>`
        SELECT CONSTRAINT_NAME AS name FROM information_schema.TABLE_CONSTRAINTS
        WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'User'
        AND CONSTRAINT_NAME = 'User_email_normalized_chk' AND CONSTRAINT_TYPE = 'CHECK'`;
      assert.deepEqual(checks, [{ name: 'User_email_normalized_chk' }]);
      // MariaDB 10.4 has no TABLE_CONSTRAINTS.ENFORCED column. The second test
      // proves enforcement by attempting a CHECK violation on both products.
    } catch (error) {
      throw databaseFailure(error, stage);
    } finally {
      await service.onModuleDestroy().catch(() => {
        throw new Error('DB disconnect failed; details suppressed.');
      });
    }
  });

  void it('round-trips a User/profile in UTC and enforces uniqueness, CHECK and RESTRICT', async () => {
    const service = await verifiedTestDatabaseService();
    const ids = Array.from({ length: 3 }, () =>
      randomBytes(12).toString('hex'),
    );
    const email = `persistence-${ids[0]}@example.test`;
    const timestamp = new Date('2026-01-02T03:04:05.678Z');
    let stage = 'start';
    try {
      const client = service.client;
      stage = 'create';
      await client.user.create({
        data: {
          id: ids[0],
          email,
          // Not a usable password or default account; removed in finally.
          passwordHash: 'disabled-test-account',
          displayName: 'Persistence fixture',
          createdAt: timestamp,
          learnerProfile: {
            create: { selectedCefrLevel: 'PRE_A1', createdAt: timestamp },
          },
        },
      });
      stage = 'read';
      const user = await client.user.findUniqueOrThrow({
        where: { id: ids[0] },
        include: { learnerProfile: true },
      });
      assert.equal(user.email, email);
      assert.equal(user.role, 'STUDENT');
      assert.equal(user.status, 'ACTIVE');
      assert.equal(user.createdAt.toISOString(), timestamp.toISOString());
      assert.equal(user.learnerProfile?.userId, ids[0]);
      assert.equal(user.learnerProfile?.selectedCefrLevel, 'PRE_A1');
      assert.equal(
        user.learnerProfile?.createdAt.toISOString(),
        timestamp.toISOString(),
      );
      stage = 'utc';
      const stored = await client.$queryRaw<{ value: string }[]>`
        SELECT DATE_FORMAT(createdAt, '%Y-%m-%dT%H:%i:%s.%f') AS value
        FROM User WHERE id = ${ids[0]}`;
      assert.equal(stored[0].value, '2026-01-02T03:04:05.678000');
      stage = 'duplicate';
      await assert.rejects(
        client.user.create({
          data: {
            id: ids[1],
            email,
            passwordHash: 'disabled-test-account',
            displayName: 'Duplicate fixture',
          },
        }),
        { code: 'P2002' },
      );
      stage = 'check';
      await assert.rejects(
        client.$executeRaw`
          INSERT INTO User (id, email, passwordHash, displayName, updatedAt)
          VALUES (${ids[2]}, ${`UPPER-${ids[2]}@example.test`},
          'disabled-test-account', 'CHECK fixture', ${timestamp})`,
        { code: 'P2010' },
      );
      stage = 'restrict';
      await assert.rejects(client.user.delete({ where: { id: ids[0] } }), {
        code: 'P2003',
      });
      await client.$queryRaw`SELECT 1`;
    } catch (error) {
      throw databaseFailure(error, stage);
    } finally {
      // Exact random IDs from this test only, including unexpectedly successful negative cases.
      await service.client
        .$transaction([
          service.client.learnerProfile.deleteMany({
            where: { userId: { in: ids } },
          }),
          service.client.user.deleteMany({ where: { id: { in: ids } } }),
        ])
        .catch(() => {
          throw new Error('Test record cleanup failed; details suppressed.');
        })
        .finally(async () => {
          await service.onModuleDestroy().catch(() => {
            throw new Error('DB disconnect failed; details suppressed.');
          });
        });
    }
  });
});

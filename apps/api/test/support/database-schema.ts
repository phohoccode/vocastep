import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type { PrismaService } from '../../src/prisma/prisma.service';

const names = [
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
];
const baseTables = [
  'user',
  'learnerprofile',
  'refreshtokensession',
  'auditlog',
];
const contentTables = [
  'topic',
  'vocabularyentry',
  'vocabularysense',
  'topicvocabulary',
  'mediaasset',
];

/** Read-only ownership/history gate. Known XAMPP content is preserved, never cleared. */
export async function inspectDatabase(
  service: PrismaService,
  mode: 'migrate' | 'test' | 'seed',
  xampp: boolean,
): Promise<void> {
  const client = service.client;
  const tables = await client.$queryRaw<
    { name: string }[]
  >`SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()`;
  const allowed = new Set([
    '_prisma_migrations',
    ...baseTables,
    ...contentTables,
    'learningsession',
    'learningactivityattempt',
    'learningquestion',
    'answerrecord',
    'mediauploadintent',
    'classroom',
    'classroommembership',
    'assignment',
    'assignmentclassroomtarget',
    'assignmentstudenttarget',
    'attendancesession',
    'attendancerecord',
    'contentimportbatch',
    'contentimportrow',
    'contentimportaction',
    'enrichmentsuggestion',
    'enrichmentdecision',
    'mediaenrichmentoperation',
    'mediaautorun',
    'mediaautoitem',
    'mediaautoattachment',
  ]);
  if (tables.some(({ name }) => !allowed.has(name.toLowerCase())))
    throw new Error('Unexpected schema; operation refused.');
  const hasHistory = tables.some(({ name }) => name === '_prisma_migrations');
  if (!hasHistory && tables.length)
    throw new Error('Unexplained tables; operation refused.');
  if (hasHistory) {
    const history = await client.$queryRaw<
      { name: string; checksum: string; complete: number }[]
    >`SELECT migration_name AS name, checksum, (finished_at IS NOT NULL AND rolled_back_at IS NULL) AS complete FROM _prisma_migrations`;
    for (const item of history) {
      if (!names.includes(item.name) || !Number(item.complete))
        throw new Error('Unexplained migration history.');
      const sql = readFileSync(
        path.resolve(
          __dirname,
          '../../prisma/migrations',
          item.name,
          'migration.sql',
        ),
      );
      if (createHash('sha256').update(sql).digest('hex') !== item.checksum)
        throw new Error('Applied migration checksum differs.');
    }
    if (
      mode !== 'migrate' &&
      (history.length !== names.length || tables.length !== allowed.size)
    )
      throw new Error('Apply all reviewed migrations first.');
  } else if (mode !== 'migrate')
    throw new Error('Apply reviewed migrations first.');
  for (const { name } of tables) {
    if (name === '_prisma_migrations') continue;
    // XAMPP is the explicitly authorized development schema. Existing content
    // can remain after seeding; auth records and Compose targets must stay empty.
    if (xampp && contentTables.includes(name.toLowerCase())) continue;
    const rows = await client.$queryRawUnsafe<{ count: bigint }[]>(
      `SELECT COUNT(*) AS count FROM \`${name}\``,
    );
    if (Number(rows[0].count))
      throw new Error('Unexpected existing records; operation refused.');
  }
}

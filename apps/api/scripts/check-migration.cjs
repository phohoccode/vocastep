const { spawnSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const cli = path.join(
  path.dirname(require.resolve('prisma/package.json')),
  'build',
  'index.js',
);
const normalize = (value) => value.replace(/\r\n/g, '\n').trim();
const result = spawnSync(
  process.execPath,
  [
    cli,
    'migrate',
    'diff',
    '--from-empty',
    '--to-schema',
    'prisma/schema.prisma',
    '--script',
  ],
  {
    cwd: root,
    encoding: 'utf8',
    // Schema-to-empty diff is offline. Use only a credential-free loopback placeholder.
    env: {
      ...process.env,
      DATABASE_URL: 'mysql://127.0.0.1:3306/vocastep_local',
    },
  },
);
if (result.status !== 0 || !result.stdout?.includes('CREATE TABLE')) {
  console.error('Offline migration generation failed or produced no SQL.');
  process.exit(1);
}

const emailConstraint = `-- Prisma cannot represent this expression check; keep it when regenerating this initial artifact.
ALTER TABLE \`User\` ADD CONSTRAINT \`User_email_normalized_chk\`
    CHECK (CAST(\`email\` AS BINARY) = CAST(LOWER(TRIM(\`email\`)) AS BINARY));`;
// Preserve the original artifact and verify the one reviewed forward change.
// Remove exactly the new column/index from the final schema's empty diff.
const contentTables = new Set([
  'Topic',
  'VocabularyEntry',
  'VocabularySense',
  'TopicVocabulary',
  'MediaAsset',
]);
const learningTables = new Set([
  'LearningSession',
  'LearningActivityAttempt',
  'LearningQuestion',
  'AnswerRecord',
]);
const statements = (sql) =>
  sql
    .replace(/^--.*$/gm, '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
const isContent = (s) =>
  contentTables.has(s.match(/^(?:CREATE|ALTER) TABLE `([^`]+)`/)?.[1]);
const isLearning = (s) =>
  learningTables.has(s.match(/^(?:CREATE|ALTER) TABLE `([^`]+)`/)?.[1]);
const isClassroom = (s) =>
  /^(?:CREATE|ALTER) TABLE `Classroom(?:Membership)?`/.test(s);
const isAssignment = (s) =>
  /^(?:CREATE|ALTER) TABLE `Assignment(?:ClassroomTarget|StudentTarget)?`/.test(
    s,
  );
const isAttendance = (s) =>
  /^(?:CREATE|ALTER) TABLE `Attendance(?:Session|Record)`/.test(s);
const assignmentColumn = '    `assignmentId` VARCHAR(30) NULL,\n';
const assignmentIndex =
  '    INDEX `LearningSession_assignmentId_userId_startedAt_id_idx`(`assignmentId`, `userId`, `startedAt`, `id`),\n';
const assignmentFk =
  'ALTER TABLE `LearningSession` ADD CONSTRAINT `LearningSession_assignmentId_fkey` FOREIGN KEY (`assignmentId`) REFERENCES `Assignment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE';
const canonical = (sql) =>
  statements(sql)
    .map((s) => s.replace(/\s+/g, ' '))
    .sort()
    .join('\n');
const isImport = (s) =>
  /^(?:CREATE|ALTER) TABLE `ContentImport(?:Batch|Row|Action)`/.test(s);
const isEnrichment = (s) =>
  /^(?:CREATE|ALTER) TABLE `Enrichment(?:Suggestion|Decision)`/.test(s);
const isMediaEnrichment = (s) =>
  /^(?:CREATE|ALTER) TABLE `MediaEnrichmentOperation`/.test(s);
const isMediaAuto = (s) =>
  /^(?:CREATE|ALTER) TABLE `MediaAuto(?:Run|Item|Attachment)`/.test(s);
const autoMigration = readFileSync(
  path.join(
    root,
    'prisma/migrations/20261023000000_topic_auto_media/migration.sql',
  ),
  'utf8',
);
if (
  canonical(autoMigration) !==
  canonical(statements(result.stdout).filter(isMediaAuto).join(';'))
) {
  console.error('Topic auto media migration drift.');
  process.exit(1);
}
result.stdout =
  statements(result.stdout)
    .filter((s) => !isMediaAuto(s))
    .join(';\n') + ';';
const mediaEnrichmentMigration = readFileSync(
  path.join(
    root,
    'prisma/migrations/20261022000000_media_enrichment/migration.sql',
  ),
  'utf8',
);
const mediaEnrichmentExpected =
  statements(result.stdout).filter(isMediaEnrichment).join(';') +
  ';ALTER TABLE `MediaAsset` ADD COLUMN `enrichmentProvenance` JSON NULL;';
if (
  canonical(mediaEnrichmentMigration) !== canonical(mediaEnrichmentExpected)
) {
  console.error('Media enrichment migration drift.');
  process.exit(1);
}
result.stdout =
  statements(
    result.stdout.replace('    `enrichmentProvenance` JSON NULL,\n', ''),
  )
    .filter((s) => !isMediaEnrichment(s))
    .join(';\n') + ';';
const enrichmentColumn =
  '    `syntheticOnly` BOOLEAN NOT NULL DEFAULT false,\n';
const enrichmentMigration = readFileSync(
  path.join(root, 'prisma/migrations/20261021000000_enrichment/migration.sql'),
  'utf8',
);
const enrichmentExpected =
  statements(result.stdout).filter(isEnrichment).join(';') +
  ';ALTER TABLE `VocabularyEntry` ADD COLUMN `syntheticOnly` BOOLEAN NOT NULL DEFAULT false;';
if (canonical(enrichmentMigration) !== canonical(enrichmentExpected)) {
  console.error('Enrichment migration drift.');
  process.exit(1);
}
result.stdout = result.stdout.replace(enrichmentColumn, '');
result.stdout =
  statements(result.stdout)
    .filter((s) => !isEnrichment(s))
    .join(';\n') + ';';
const importMigration = readFileSync(
  path.join(
    root,
    'prisma/migrations/20261020000000_content_import/migration.sql',
  ),
  'utf8',
);
if (
  canonical(importMigration) !==
  canonical(statements(result.stdout).filter(isImport).join(';'))
) {
  console.error('Content import migration drift.');
  process.exit(1);
}
const attendanceMigration = readFileSync(
  path.join(root, 'prisma/migrations/20261019040000_attendance/migration.sql'),
  'utf8',
);
if (
  canonical(attendanceMigration) !==
  canonical(statements(result.stdout).filter(isAttendance).join(';'))
) {
  console.error('Attendance migration drift.');
  process.exit(1);
}
const assignmentMigration = readFileSync(
  path.join(root, 'prisma/migrations/20261019030000_assignments/migration.sql'),
  'utf8',
);
const assignmentExpected =
  statements(result.stdout).filter(isAssignment).join(';') +
  ';' +
  'ALTER TABLE `LearningSession` ADD COLUMN `assignmentId` VARCHAR(30) NULL;' +
  'CREATE INDEX `LearningSession_assignmentId_userId_startedAt_id_idx` ON `LearningSession`(`assignmentId`, `userId`, `startedAt`, `id`);' +
  assignmentFk +
  ';';
if (
  canonical(assignmentMigration) !== canonical(assignmentExpected) ||
  !result.stdout.includes(assignmentColumn) ||
  !result.stdout.includes(assignmentIndex) ||
  !statements(result.stdout).includes(assignmentFk)
) {
  console.error('Assignment migration drift.');
  process.exit(1);
}
const previousLearning = statements(result.stdout)
  .filter(isLearning)
  .filter((s) => s !== assignmentFk)
  .map((s) =>
    s.startsWith('CREATE TABLE `LearningSession`')
      ? s.replace(assignmentColumn, '').replace(assignmentIndex, '')
      : s,
  );
const classroomMigration = readFileSync(
  path.join(
    root,
    'prisma/migrations/20261019020000_classroom_foundation/migration.sql',
  ),
  'utf8',
);
if (
  canonical(classroomMigration) !==
  canonical(statements(result.stdout).filter(isClassroom).join(';'))
) {
  console.error('Classroom migration drift.');
  process.exit(1);
}
const reviewForeignKey =
  'ALTER TABLE `MediaAsset` ADD CONSTRAINT `MediaAsset_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE';
const entryReviewColumn =
  "    `status` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',\n";
const mediaReviewLines = [
  '    `reviewedById` VARCHAR(30) NULL,\n',
  '    `reviewedAt` DATETIME(3) NULL,\n',
  '    `rejectionReason` VARCHAR(500) NULL,\n',
  '    INDEX `MediaAsset_reviewedById_reviewedAt_idx`(`reviewedById`, `reviewedAt`),\n',
];
const storageColumns = [
  '    `storageProvider` VARCHAR(20) NULL,\n',
  '    `storageScope` CHAR(64) NULL,\n',
  '    `byteSize` INTEGER NULL,\n',
  '    `sha256` CHAR(64) NULL,\n',
];
const storageSql = statements(result.stdout).filter((s) =>
  /^(?:CREATE|ALTER) TABLE `MediaUploadIntent`/.test(s),
);
const storageMigration = readFileSync(
  path.join(
    root,
    'prisma/migrations/20261019010000_media_storage/migration.sql',
  ),
  'utf8',
);
const storageExpected =
  'ALTER TABLE `MediaAsset` ADD COLUMN `storageProvider` VARCHAR(20) NULL, ADD COLUMN `storageScope` CHAR(64) NULL, ADD COLUMN `byteSize` INT NULL, ADD COLUMN `sha256` CHAR(64) NULL;' +
  storageSql.join(';') +
  ';';
if (
  canonical(storageMigration).replace(/\bINTEGER\b/g, 'INT') !==
    canonical(storageExpected).replace(/\bINTEGER\b/g, 'INT') ||
  !storageColumns.every((line) => result.stdout.includes(line))
) {
  console.error('Media storage migration drift.');
  process.exit(1);
}
const currentContent = statements(result.stdout)
  .filter(isContent)
  .map((s) =>
    s.startsWith('CREATE TABLE `MediaAsset`')
      ? storageColumns.reduce((sql, line) => sql.replace(line, ''), s)
      : s,
  );
const entrySql = currentContent.find((s) =>
  s.startsWith('CREATE TABLE `VocabularyEntry`'),
);
const mediaSql = currentContent.find((s) =>
  s.startsWith('CREATE TABLE `MediaAsset`'),
);
if (
  !entrySql?.includes(entryReviewColumn) ||
  !mediaReviewLines.every((line) => mediaSql?.includes(line)) ||
  !currentContent.includes(reviewForeignKey)
) {
  console.error('Editorial review schema metadata missing.');
  process.exit(1);
}
const previousContent =
  currentContent
    .filter((s) => s !== reviewForeignKey)
    .map((s) => {
      if (s.startsWith('CREATE TABLE `VocabularyEntry`'))
        return s.replace(entryReviewColumn, '');
      if (s.startsWith('CREATE TABLE `MediaAsset`'))
        return mediaReviewLines.reduce((sql, line) => sql.replace(line, ''), s);
      return s;
    })
    .join(';') + ';';
const review = readFileSync(
  path.join(
    root,
    'prisma/migrations/20261018030000_editorial_review/migration.sql',
  ),
  'utf8',
);
const expectedReview = `ALTER TABLE \`VocabularyEntry\` ADD COLUMN \`status\` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT';
ALTER TABLE \`MediaAsset\` ADD COLUMN \`reviewedById\` VARCHAR(30) NULL, ADD COLUMN \`reviewedAt\` DATETIME(3) NULL, ADD COLUMN \`rejectionReason\` VARCHAR(500) NULL;
CREATE INDEX \`MediaAsset_reviewedById_reviewedAt_idx\` ON \`MediaAsset\`(\`reviewedById\`, \`reviewedAt\`);
${reviewForeignKey};`;
const originalSql =
  statements(
    normalize(result.stdout)
      .replace(/^    `familyId` VARCHAR\(36\) NOT NULL,\n/m, '')
      .replace(
        /^    INDEX `RefreshTokenSession_familyId_revokedAt_idx`\(`familyId`, `revokedAt`\),\n/m,
        '',
      ),
  )
    .filter(
      (s) =>
        !isContent(s) &&
        !isLearning(s) &&
        !isClassroom(s) &&
        !isAssignment(s) &&
        !isAttendance(s) &&
        !isImport(s) &&
        !/^(?:CREATE|ALTER) TABLE `MediaUploadIntent`/.test(s),
    )
    .join(';\n\n') + ';';
if (
  !result.stdout.includes('`familyId` VARCHAR(36) NOT NULL') ||
  !result.stdout.includes('`RefreshTokenSession_familyId_revokedAt_idx`')
) {
  console.error('Rotation family schema metadata missing.');
  process.exit(1);
}
const expected = `${originalSql}\n\n${emailConstraint}`;
const expectedForward = `-- Add rotation families without rewriting the previously delivered migration.
ALTER TABLE \`RefreshTokenSession\` ADD COLUMN \`familyId\` VARCHAR(36) NULL;

-- Existing sessions become independent families; this retains their revocation history.
UPDATE \`RefreshTokenSession\` SET \`familyId\` = \`id\` WHERE \`familyId\` IS NULL;
ALTER TABLE \`RefreshTokenSession\` MODIFY COLUMN \`familyId\` VARCHAR(36) NOT NULL;
CREATE INDEX \`RefreshTokenSession_familyId_revokedAt_idx\` ON \`RefreshTokenSession\`(\`familyId\`, \`revokedAt\`);`;
const forward = normalize(
  readFileSync(
    path.join(
      root,
      'prisma/migrations/20261018010000_refresh_rotation_family/migration.sql',
    ),
    'utf8',
  ),
);
const actual = normalize(
  readFileSync(
    path.join(
      root,
      'prisma/migrations/20261018000000_auth_foundation/migration.sql',
    ),
    'utf8',
  ),
);
const lock = readFileSync(
  path.join(root, 'prisma/migrations/migration_lock.toml'),
  'utf8',
);
const content = readFileSync(
  path.join(
    root,
    'prisma/migrations/20261018020000_content_foundation/migration.sql',
  ),
  'utf8',
);
const learning = readFileSync(
  path.join(
    root,
    'prisma/migrations/20261019000000_learning_engine/migration.sql',
  ),
  'utf8',
);
const learningCheck =
  "ALTER TABLE `LearningActivityAttempt` ADD CONSTRAINT `LearningActivityAttempt_order_chk` CHECK ((`activityType` = 'AUDIO_TO_WORD' AND `sequenceOrder` = 1) OR (`activityType` = 'WORD_TO_IMAGE' AND `sequenceOrder` = 2) OR (`activityType` = 'AUDIO_TO_IMAGE' AND `sequenceOrder` = 3) OR (`activityType` = 'FILL_IN' AND `sequenceOrder` = 4) OR (`activityType` = 'DICTATION' AND `sequenceOrder` = 5));";
const responseCheck =
  'ALTER TABLE `AnswerRecord` ADD CONSTRAINT `AnswerRecord_responseNumber_chk` CHECK (`responseNumber` BETWEEN 1 AND 5);';
if (
  canonical(actual) !== canonical(expected) ||
  canonical(content) !== canonical(previousContent) ||
  canonical(review) !== canonical(expectedReview) ||
  canonical(learning) !==
    canonical(
      previousLearning.join(';') + ';' + learningCheck + responseCheck,
    ) ||
  forward !== expectedForward ||
  !lock.includes('provider = "mysql"')
) {
  console.error(
    'Initial migration drift: review schema, MySQL migration SQL, and normalized-email check together.',
  );
  process.exit(1);
}
console.log(
  'PASS: all thirteen reviewed migrations and expression CHECKs match the schema (offline).',
);

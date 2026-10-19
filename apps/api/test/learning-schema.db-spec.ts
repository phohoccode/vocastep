import assert from 'node:assert/strict';
import { it } from 'node:test';
import { verifiedTestDatabaseService } from './support/database-client';
import { databaseFailure } from './support/local-database';

void it('inspects live Learning schema enums, nullability, millisecond precision, indexes, JSON checks and all eight FK rules', async () => {
  const service = await verifiedTestDatabaseService();
  try {
    const client = service.client;
    const columns = await client.$queryRaw<
      {
        tableName: string;
        name: string;
        dataType: string;
        columnType: string;
        nullable: string;
        precisionValue: number | null;
      }[]
    >`SELECT TABLE_NAME AS tableName, COLUMN_NAME AS name, DATA_TYPE AS dataType,
      COLUMN_TYPE AS columnType, IS_NULLABLE AS nullable, DATETIME_PRECISION AS precisionValue
      FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()`;
    const column = (table: string, name: string) => {
      const value = columns.find(
        (c) =>
          c.tableName.toLowerCase() === table.toLowerCase() && c.name === name,
      );
      assert(value, 'Expected persisted column');
      return value;
    };
    for (const table of ['Topic', 'VocabularySense', 'LearningSession'])
      assert.equal(
        column(
          table,
          table === 'LearningSession' ? 'targetCefrLevel' : 'cefrLevel',
        ).columnType,
        "enum('PRE_A1','A1','A2','B1','B2','C1','C2')",
      );
    for (const table of ['LearningActivityAttempt', 'LearningQuestion'])
      assert.equal(
        column(table, 'activityType').columnType,
        "enum('AUDIO_TO_WORD','WORD_TO_IMAGE','AUDIO_TO_IMAGE','FILL_IN','DICTATION')",
      );
    assert.equal(
      column('LearningSession', 'status').columnType,
      "enum('ACTIVE','COMPLETED','ABANDONED')",
    );
    assert.equal(
      column('LearningActivityAttempt', 'status').columnType,
      "enum('IN_PROGRESS','COMPLETED','ABANDONED')",
    );
    for (const [table, names] of [
      [
        'LearningSession',
        ['activeKey', 'completedAt', 'totalScore', 'assignmentId'],
      ],
      [
        'LearningActivityAttempt',
        [
          'activeKey',
          'completedAt',
          'score',
          'maxScore',
          'correctCount',
          'questionCount',
        ],
      ],
      ['AnswerRecord', ['responseTimeMs', 'audioReplayCount']],
    ] as const)
      for (const name of names)
        assert.equal(column(table, name).nullable, 'YES');
    const learningTables = [
      'learningsession',
      'learningactivityattempt',
      'learningquestion',
      'answerrecord',
    ];
    const times = columns.filter(
      (c) =>
        learningTables.includes(c.tableName.toLowerCase()) &&
        c.dataType === 'datetime',
    );
    assert.equal(times.length, 11);
    assert(times.every((c) => Number(c.precisionValue) === 3));
    const indexes = await client.$queryRaw<
      { tableName: string; name: string; nonUnique: number; fields: string }[]
    >`
      SELECT TABLE_NAME AS tableName, INDEX_NAME AS name, NON_UNIQUE AS nonUnique,
      GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS fields FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() GROUP BY TABLE_NAME, INDEX_NAME, NON_UNIQUE`;
    for (const [table, fields] of [
      ['LearningSession', 'activeKey'],
      ['LearningActivityAttempt', 'activeKey'],
      ['LearningActivityAttempt', 'sessionId,activityType,attemptNumber'],
      ['LearningActivityAttempt', 'sessionId,sequenceOrder,attemptNumber'],
      ['LearningQuestion', 'activityAttemptId,ordinal'],
      ['LearningQuestion', 'id,activityAttemptId'],
      ['AnswerRecord', 'questionId,responseNumber'],
    ])
      assert(
        indexes.some(
          (i) =>
            i.tableName.toLowerCase() === table.toLowerCase() &&
            i.fields === fields &&
            Number(i.nonUnique) === 0,
        ),
      );
    for (const [table, fields] of [
      ['LearningSession', 'userId,status,updatedAt'],
      ['LearningSession', 'topicId,status'],
      ['LearningSession', 'userId,topicId,status'],
      ['LearningSession', 'assignmentId,userId,startedAt,id'],
      ['LearningActivityAttempt', 'sessionId,activityType,status'],
      ['LearningActivityAttempt', 'sessionId,sequenceOrder,status'],
      ['LearningQuestion', 'activityAttemptId,ordinal'],
      ['LearningQuestion', 'senseId'],
      ['AnswerRecord', 'activityAttemptId,submittedAt'],
    ])
      assert(
        indexes.some(
          (i) =>
            i.tableName.toLowerCase() === table.toLowerCase() &&
            i.fields === fields,
        ),
      );
    const relations = await client.$queryRaw<
      { tableName: string; deletion: string; updateRule: string }[]
    >`
      SELECT TABLE_NAME AS tableName, DELETE_RULE AS deletion, UPDATE_RULE AS updateRule
      FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE()`;
    const learningRelations = relations.filter((r) =>
      learningTables.includes(r.tableName.toLowerCase()),
    );
    assert.equal(learningRelations.length, 8);
    assert(
      learningRelations.every(
        (r) => r.deletion === 'RESTRICT' && r.updateRule === 'CASCADE',
      ),
    );
    const composite = await client.$queryRaw<
      { field: string; targetField: string }[]
    >`
      SELECT COLUMN_NAME AS field, REFERENCED_COLUMN_NAME AS targetField FROM information_schema.KEY_COLUMN_USAGE
      WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_NAME = 'AnswerRecord_questionId_activityAttemptId_fkey'
      ORDER BY ORDINAL_POSITION`;
    assert.deepEqual(composite, [
      { field: 'questionId', targetField: 'id' },
      { field: 'activityAttemptId', targetField: 'activityAttemptId' },
    ]);
    const checks = await client.$queryRaw<{ name: string; clause: string }[]>`
      SELECT CONSTRAINT_NAME AS name, CHECK_CLAUSE AS clause FROM information_schema.CHECK_CONSTRAINTS
      WHERE CONSTRAINT_SCHEMA = DATABASE()`;
    for (const name of [
      'LearningActivityAttempt_order_chk',
      'AnswerRecord_responseNumber_chk',
    ])
      assert(checks.some((c) => c.name === name));
    // MariaDB implements JSON as LONGTEXT plus JSON_VALID; Oracle MySQL has a native JSON type.
    for (const [table, field] of [
      ['LearningSession', 'contentSnapshot'],
      ['LearningQuestion', 'prompt'],
      ['LearningQuestion', 'answerKey'],
    ]) {
      const type = column(table, field).dataType;
      assert(['json', 'longtext'].includes(type));
      if (type === 'longtext')
        assert(
          checks.some(
            (c) =>
              c.clause.toLowerCase().includes('json_valid') &&
              c.clause.includes(field),
          ),
        );
    }
  } catch (error) {
    throw databaseFailure(error, 'learning schema metadata');
  } finally {
    await service.onModuleDestroy();
  }
});

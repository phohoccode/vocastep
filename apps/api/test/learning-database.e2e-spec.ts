import {
  learningTestDefault,
  validateLearningTestDatabase,
  assertLearningServer,
} from './support/learning-test-database';

describe('isolated learning database guard (offline)', () => {
  const confirmation = {
    VOCASTEP_LEARNING_TEST_CONFIRMED: learningTestDefault,
  };
  const source = 'mysql://fixture:private-fixture@127.0.0.1:3306/vocastep_dev';
  it('overrides only the database name and preserves existing credentials privately', () => {
    const result = validateLearningTestDatabase(confirmation, source);
    const expected = new URL(source);
    expected.pathname = '/' + learningTestDefault;
    expect(result.toString() === expected.toString()).toBe(true);
  });
  it('supports a unique isolated suffix with its own exact confirmation', () => {
    const name = learningTestDefault + '_012345abcdef';
    expect(
      validateLearningTestDatabase(
        {
          VOCASTEP_LEARNING_TEST_DATABASE: name,
          VOCASTEP_LEARNING_TEST_CONFIRMED: name,
        },
        source,
      ).pathname,
    ).toBe('/' + name);
  });
  it.each([
    undefined,
    'invalid',
    source.replace('127.0.0.1', 'remote.example.test'),
    source.replace('3306', '3307'),
    source.replace('vocastep_dev', 'mysql'),
    source.replace('mysql:', 'postgresql:'),
    source + '?socketPath=other',
    source + '#other',
  ])('refuses unsafe credential sources without exposing values', (url) => {
    expect(() => validateLearningTestDatabase(confirmation, url)).toThrow();
    try {
      validateLearningTestDatabase(confirmation, url);
    } catch (error) {
      expect(String(error)).not.toContain('private-fixture');
      expect(String(error)).not.toContain('mysql://');
    }
  });
  it.each([
    {},
    { ...confirmation, NODE_ENV: 'production' },
    ...[
      'vocastep_dev',
      'mysql',
      'vocastep_learning_engine_test_bad',
      'vocastep_learning_engine_test`;DROP',
    ].map((name) => ({
      VOCASTEP_LEARNING_TEST_DATABASE: name,
      VOCASTEP_LEARNING_TEST_CONFIRMED: name,
    })),
    {
      ...confirmation,
      VOCASTEP_LEARNING_TEST_DATABASE: learningTestDefault + '_012345abcdef',
    },
  ])('fails closed for missing confirmation or disallowed schema', (input) => {
    expect(() => validateLearningTestDatabase(input, source)).toThrow();
  });
  const identity = {
    version: '10.4.32-MariaDB',
    databaseName: learningTestDefault,
    port: 3306,
  };
  it('verifies actual server version/port and selected isolated database', () => {
    expect(() =>
      assertLearningServer(identity, learningTestDefault),
    ).not.toThrow();
    expect(() =>
      assertLearningServer({ ...identity, databaseName: null }, null),
    ).not.toThrow();
  });
  it.each([
    { ...identity, databaseName: 'vocastep_dev' },
    { ...identity, databaseName: null },
    { ...identity, port: 3307 },
    { ...identity, version: '8.4.7' },
    { ...identity, version: '10.5.1-MariaDB' },
  ])('refuses mismatched runtime identity', (value) => {
    expect(() => assertLearningServer(value, learningTestDefault)).toThrow(
      'identity mismatch',
    );
  });
});

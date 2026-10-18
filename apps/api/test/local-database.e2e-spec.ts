import { localTestDatabase, databaseFailure } from './support/local-database';
import { validateXamppDatabase } from './support/xampp-database';

describe('explicit XAMPP target safety (offline)', () => {
  const confirmation = { VOCASTEP_XAMPP_CONFIRMED: 'vocastep_dev' };
  // Synthetic URL fields only; no real local file is loaded by these tests.
  const target = 'mysql://fixture:fixture@127.0.0.1:3306/vocastep_dev';
  it('accepts the explicitly confirmed local development database', () => {
    expect(validateXamppDatabase(confirmation, target).pathname).toBe(
      '/vocastep_dev',
    );
  });
  it.each([
    undefined,
    'invalid',
    target.replace('127.0.0.1', 'remote.example.test'),
    target.replace('vocastep_dev', 'mysql'),
    target.replace('3306', '3307'),
    target + '?socketPath=/tmp/other.sock',
    target + '#fragment',
  ])(
    'refuses unsafe targets without echoing URL or credential fields',
    (value) => {
      expect(() => validateXamppDatabase(confirmation, value)).toThrow();
      try {
        validateXamppDatabase(confirmation, value);
      } catch (error) {
        expect(String(error)).not.toContain('mysql://');
      }
    },
  );
  it('requires confirmation and rejects production', () => {
    expect(() => validateXamppDatabase({}, target)).toThrow('explicit');
    expect(() =>
      validateXamppDatabase(
        { ...confirmation, NODE_ENV: 'production' },
        target,
      ),
    ).toThrow('non-production');
  });
});

describe('local DB command safety (offline)', () => {
  const configuration = {
    DATABASE_URL_TEST:
      'mysql://placeholder:placeholder@127.0.0.1:3307/vocastep_local_test',
    VOCASTEP_DB_TEST_DISPOSABLE: 'vocastep_local_test',
  };

  it.each(['127.0.0.1', 'localhost', '[::1]'])(
    'accepts an explicitly reserved loopback target at %s',
    (host) => {
      expect(
        localTestDatabase({
          ...configuration,
          DATABASE_URL_TEST: configuration.DATABASE_URL_TEST.replace(
            '127.0.0.1',
            host,
          ),
        }).hostname,
      ).toBe(host);
    },
  );

  it.each([
    {},
    { ...configuration, DATABASE_URL_TEST: 'invalid' },
    { ...configuration, NODE_ENV: 'production' },
    { ...configuration, VOCASTEP_DB_TEST_DISPOSABLE: '' },
    ...[
      ['127.0.0.1', 'remote.example.test'],
      ['mysql:', 'postgresql:'],
      ['vocastep_local_test', 'vocastep'],
      ['placeholder:placeholder', 'root:placeholder'],
      ['placeholder:placeholder', 'placeholder:'],
      ['local_test', 'local_test?socketPath=/tmp/mysql.sock'],
      ['local_test', 'local_test#fragment'],
    ].map(([from, to]) => ({
      ...configuration,
      DATABASE_URL_TEST: configuration.DATABASE_URL_TEST.replace(from, to),
    })),
  ])('rejects missing or unsafe configuration without echoing it', (input) => {
    expect(() => localTestDatabase(input)).toThrow();
    try {
      localTestDatabase(input);
    } catch (error) {
      expect(String(error)).not.toContain('mysql://');
    }
  });

  it('redacts driver messages and accepts only bounded Prisma codes', () => {
    expect(
      databaseFailure({ code: 'P2002', message: 'secret' }).message,
    ).toContain('P2002');
    expect(
      databaseFailure({ code: 'secret', message: 'secret' }).message,
    ).not.toContain('secret');
  });
});

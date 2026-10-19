import {
  prismaCommandPolicy,
  prismaPreflightTarget,
} from './prisma-command-policy';

describe('Prisma operational CLI safety without database access', () => {
  const url = new URL(
    'mysql://fixture:synthetic@127.0.0.1:3306/vocastep_learning_engine_test_29a0b8e74c12',
  );
  const input = {
    DATABASE_URL: url.toString(),
    VOCASTEP_PRISMA_PREFLIGHT: prismaPreflightTarget(url),
  };
  it.each(['generate', 'validate', 'format', '--help', '--version'])(
    'allows offline %s without real credentials',
    (command) => {
      expect(prismaCommandPolicy([command], {})).toEqual({ offline: true });
    },
  );
  it('allows only schema-to-empty offline diff, not a datasource diff', () => {
    expect(
      prismaCommandPolicy(
        [
          'migrate',
          'diff',
          '--from-empty',
          '--to-schema',
          'prisma/schema.prisma',
          '--script',
        ],
        {},
      ),
    ).toEqual({ offline: true });
    expect(() =>
      prismaCommandPolicy(
        [
          'migrate',
          'diff',
          '--from-empty',
          '--to-url',
          'mysql://unapproved.invalid/db',
        ],
        {},
      ),
    ).toThrow('refused');
  });
  it.each(['deploy', 'status'])(
    'permits %s only after matching local preflight',
    (action) => {
      expect(prismaCommandPolicy(['migrate', action], input)).toEqual({
        offline: false,
      });
      for (const denied of [
        {},
        { DATABASE_URL: url.toString() },
        { ...input, NODE_ENV: 'production' },
        { ...input, VOCASTEP_PRISMA_PREFLIGHT: 'other' },
      ])
        expect(() => prismaCommandPolicy(['migrate', action], denied)).toThrow(
          'refused',
        );
    },
  );
  it.each([
    ['migrate', 'reset'],
    ['migrate', 'dev'],
    ['migrate', 'resolve'],
    ['db', 'push'],
    ['db', 'execute'],
    ['migrate', 'deploy', '--schema', 'generate'],
    ['migrate', 'deploy', '--help'],
  ])('rejects unsafe/ambiguous CLI %j', (...args) => {
    expect(() => prismaCommandPolicy(args, input)).toThrow('refused');
  });
  it.each([
    'mysql://fixture:synthetic@remote.example.invalid:3306/vocastep_dev',
    'mysql://fixture:synthetic@127.0.0.1:3306/production',
    'mysql://fixture:synthetic@127.0.0.1:3308/vocastep_dev',
    url.toString() + '?socketPath=/tmp/alternate',
    url.toString() + '#private',
    'invalid',
  ])(
    'rejects unapproved target without echoing credentials or URL',
    (value) => {
      let error: unknown;
      try {
        prismaCommandPolicy(['migrate', 'deploy'], {
          ...input,
          DATABASE_URL: value,
        });
      } catch (e) {
        error = e;
      }
      expect(error).toBeInstanceOf(Error);
      expect(String(error)).not.toContain(value);
      expect(String(error)).not.toContain('synthetic');
    },
  );
  it('supports existing Compose, XAMPP and E2E guarded targets', () => {
    for (const value of [
      'mysql://127.0.0.1:3307/vocastep_local_test',
      'mysql://localhost:3306/vocastep_dev',
      'mysql://localhost:3306/vocastep_e2e_20261020_29a0b8e74c12',
    ]) {
      const target = new URL(value);
      expect(
        prismaCommandPolicy(['migrate', 'status'], {
          DATABASE_URL: value,
          VOCASTEP_PRISMA_PREFLIGHT: prismaPreflightTarget(target),
        }),
      ).toEqual({ offline: false });
    }
  });
});

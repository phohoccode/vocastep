import { validateEnvironment } from './environment';

describe('environment validation', () => {
  it('starts locally without a database or secrets', () => {
    expect(validateEnvironment({})).toEqual({
      NODE_ENV: 'development',
      PORT: 3001,
      WEB_ORIGIN: 'http://localhost:3000',
      SWAGGER_ENABLED: true,
    });
  });

  it('accepts an explicit port and production origin', () => {
    expect(
      validateEnvironment({
        NODE_ENV: 'production',
        PORT: '4200',
        WEB_ORIGIN: 'https://web.example.invalid',
      }),
    ).toEqual({
      NODE_ENV: 'production',
      PORT: 4200,
      WEB_ORIGIN: 'https://web.example.invalid',
      SWAGGER_ENABLED: false,
    });
  });

  it.each(['', '0', '65536', '3001.5', '-1', 'abc'])(
    'rejects invalid port %j',
    (port) => {
      expect(() => validateEnvironment({ PORT: port })).toThrow('PORT');
    },
  );

  it('rejects an unsupported environment', () => {
    expect(() => validateEnvironment({ NODE_ENV: 'staging' })).toThrow(
      'NODE_ENV',
    );
  });

  it('validates explicit Swagger toggles', () => {
    expect(
      validateEnvironment({ SWAGGER_ENABLED: 'false' }).SWAGGER_ENABLED,
    ).toBe(false);
    expect(
      validateEnvironment({
        NODE_ENV: 'production',
        WEB_ORIGIN: 'https://web.example.invalid',
        SWAGGER_ENABLED: 'true',
      }).SWAGGER_ENABLED,
    ).toBe(true);
    expect(() => validateEnvironment({ SWAGGER_ENABLED: 'yes' })).toThrow(
      'SWAGGER_ENABLED',
    );
  });

  it('permits an optional MySQL URL and rejects malformed configuration safely', () => {
    const databaseUrl = 'mysql://USER:PASSWORD@127.0.0.1:3306/vocastep_local';
    expect(
      validateEnvironment({ DATABASE_URL: databaseUrl }).DATABASE_URL,
    ).toBe(databaseUrl);
    for (const invalid of [
      '',
      'postgres://localhost/db',
      'mysql://localhost',
      'mysql://localhost/db#fragment',
    ]) {
      expect(() => validateEnvironment({ DATABASE_URL: invalid })).toThrow(
        'DATABASE_URL must be a MySQL URL with a database name',
      );
    }
  });

  it('requires an explicit HTTPS origin in production', () => {
    expect(() => validateEnvironment({ NODE_ENV: 'production' })).toThrow(
      'WEB_ORIGIN',
    );
    expect(() =>
      validateEnvironment({
        NODE_ENV: 'production',
        WEB_ORIGIN: 'http://localhost:3000',
      }),
    ).toThrow('HTTPS');
  });

  it.each([
    '*',
    'not-a-url',
    'https://web.example.invalid/path',
    'https://user:pass@web.example.invalid',
    'https://web.example.invalid?query=1',
  ])('rejects invalid CORS origin %j', (origin) => {
    expect(() => validateEnvironment({ WEB_ORIGIN: origin })).toThrow(
      'WEB_ORIGIN',
    );
  });
});

import { randomBytes } from 'node:crypto';
import { validateEnvironment } from './environment';

describe('auth configuration', () => {
  const input = {
    AUTH_ENABLED: 'true',
    JWT_ACCESS_SECRET: randomBytes(48).toString('hex'),
  };
  it('stays disabled without generating a fallback secret or connecting', () => {
    expect(validateEnvironment({}).AUTH).toBeUndefined();
    expect(validateEnvironment({ AUTH_ENABLED: 'false' }).AUTH).toBeUndefined();
  });
  it('requires a secret only when enabled', () => {
    expect(() => validateEnvironment({ AUTH_ENABLED: 'true' })).toThrow(
      'JWT_ACCESS_SECRET',
    );
    expect(() => validateEnvironment({ AUTH_ENABLED: 'yes' })).toThrow(
      'AUTH_ENABLED',
    );
    expect(() =>
      validateEnvironment({
        ...input,
        JWT_ACCESS_SECRET: 'replace-with-a-secret-over-32-bytes',
      }),
    ).toThrow('JWT_ACCESS_SECRET');
    expect(validateEnvironment(input).AUTH).toEqual(
      expect.objectContaining({
        accessSeconds: 900,
        refreshSeconds: 604800,
        issuer: 'vocastep-api',
        audience: 'vocastep-web',
      }),
    );
  });
  it.each([
    { JWT_ACCESS_TTL_SECONDS: '901' },
    { JWT_ACCESS_TTL_SECONDS: '0' },
    { JWT_ACCESS_TTL_SECONDS: 'NaN' },
    { REFRESH_TOKEN_TTL_SECONDS: '2592001' },
    { REFRESH_TOKEN_TTL_SECONDS: '-1' },
    { AUTH_RATE_LIMIT: '0' },
    { AUTH_RATE_WINDOW_SECONDS: '1.5' },
    { JWT_ACCESS_ISSUER: '*' },
    { JWT_ACCESS_AUDIENCE: '' },
  ])('rejects invalid security settings: %j', (override) => {
    expect(() => validateEnvironment({ ...input, ...override })).toThrow();
  });
});

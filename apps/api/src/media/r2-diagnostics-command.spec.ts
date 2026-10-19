import { randomBytes } from 'node:crypto';

let mockConfig: Record<string, string>;
jest.mock('./r2-smoke-environment', () => ({
  loadR2SmokeEnvironment: () => mockConfig,
}));
jest.mock('node:fs', () => ({
  ...jest.requireActual<object>('node:fs'),
  existsSync: () => false,
}));

describe('metadata-only diagnostic command (offline)', () => {
  const previousExit = process.exitCode;
  beforeEach(() => {
    jest.replaceProperty(process, 'env', {});
    mockConfig = {
      NODE_ENV: 'test',
      MEDIA_STORAGE_REAL_SMOKE: 'true',
      MEDIA_STORAGE_SMOKE_PREFIX: 'vocastep-smoke/diagnostic/',
      MEDIA_STORAGE_PROVIDER: 's3',
      MEDIA_STORAGE_ENDPOINT: `https://${'a'.repeat(32)}.r2.cloudflarestorage.com`,
      MEDIA_STORAGE_REGION: 'auto',
      MEDIA_STORAGE_BUCKET: 'synthetic-test-bucket',
      MEDIA_STORAGE_ACCESS_KEY_ID: randomBytes(16).toString('hex'),
      MEDIA_STORAGE_SECRET_ACCESS_KEY: randomBytes(32).toString('hex'),
      MEDIA_PUBLIC_BASE_URL: 'https://api.example.invalid/api/v1/media-assets',
    };
    process.exitCode = 0;
  });
  afterEach(() => {
    process.exitCode = previousExit;
    jest.restoreAllMocks();
  });
  it.each(['valid', 'alias', 'http'] as const)(
    'reports only safe metadata for %s gateway configuration',
    (mode) => {
      if (mode === 'alias')
        mockConfig.MEDIA_PUBLIC_BASE_URL = 'https://fixture.r2.dev';
      if (mode === 'http')
        mockConfig.MEDIA_PUBLIC_BASE_URL =
          'http://localhost:3001/api/v1/media-assets';
      const log = jest
        .spyOn(console, 'log')
        .mockImplementation(() => undefined);
      jest.isolateModules(() => {
        jest.requireActual<object>('../../scripts/media-diagnostics');
      });
      const output = JSON.stringify(log.mock.calls);
      for (const name of [
        'MEDIA_STORAGE_ENDPOINT',
        'MEDIA_STORAGE_BUCKET',
        'MEDIA_STORAGE_ACCESS_KEY_ID',
        'MEDIA_STORAGE_SECRET_ACCESS_KEY',
        'MEDIA_PUBLIC_BASE_URL',
      ])
        expect(output).not.toContain(mockConfig[name]);
      expect(output).toContain('apps/api/.env');
      expect(output).toContain('networkRequests');
      if (mode === 'http') expect(output).toContain('MEDIA_PUBLIC_BASE_URL');
      expect(process.exitCode).toBe(mode === 'valid' ? 0 : 1);
    },
  );
});

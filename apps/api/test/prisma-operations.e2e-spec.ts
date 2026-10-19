import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

describe('Actual Prisma CLI refusal and sanitized status command (no DB)', () => {
  const root = path.resolve(__dirname, '..');
  const cli = path.join(
    path.dirname(require.resolve('prisma/package.json')),
    'build/index.js',
  );
  const privateValue = randomBytes(24).toString('hex');
  function run(script: string, args: string[], extra: NodeJS.ProcessEnv = {}) {
    const result = spawnSync(process.execPath, [script, ...args], {
      cwd: root,
      encoding: 'utf8',
      timeout: 15000,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        DATABASE_URL: `mysql://fixture:${privateValue}@unapproved.invalid:3306/blocked`,
        DATABASE_URL_TEST: '',
        VOCASTEP_DB_TEST_DISPOSABLE: '',
        VOCASTEP_PRISMA_PREFLIGHT: '',
        ...extra,
      },
    });
    const output = (result.stdout ?? '') + (result.stderr ?? '');
    expect(result.error).toBeUndefined();
    expect(result.status).not.toBe(0);
    expect(output.includes(privateValue)).toBe(false);
    expect(output.includes('mysql://')).toBe(false);
    return output;
  }
  it.each(['deploy', 'status'])(
    'refuses direct migrate %s before datasource execution',
    (action) => {
      expect(run(cli, ['migrate', action])).toContain(
        'Prisma database command refused',
      );
    },
  );
  it('refuses missing URL even when API-local .env exists', () => {
    expect(run(cli, ['migrate', 'status'], { DATABASE_URL: '' })).toContain(
      'Prisma database command refused',
    );
  });
  it('status wrapper requires explicit isolated config, not the API env', () => {
    expect(run(path.join(root, 'scripts/prisma-status.cjs'), [])).toContain(
      'DATABASE_URL_TEST is required',
    );
  });
});

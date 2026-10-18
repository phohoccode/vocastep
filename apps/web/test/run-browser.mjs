import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const require = createRequire(import.meta.url);
// Only the child build receives this public URL; no .env or secret is written.
const build = spawnSync(
  process.execPath,
  [require.resolve('next/dist/bin/next'), 'build'],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      NEXT_PUBLIC_API_BASE_URL: 'http://localhost:3101/api/v1',
    },
  },
);
if (build.status !== 0) process.exit(build.status ?? 1);
const tests = spawnSync(
  process.execPath,
  [require.resolve('@playwright/test/cli'), 'test', '--project=browser'],
  { stdio: 'inherit' },
);
process.exit(tests.status ?? 1);

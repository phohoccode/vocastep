const { spawnSync } = require('node:child_process');
const path = require('node:path');
// Reuse explicit DATABASE_URL_TEST/disposable-target checks and sanitized output.
// Do not load the API's private .env or forward Prisma's raw datasource output.
const result = spawnSync(
  process.execPath,
  [
    '--require',
    require.resolve('ts-node/register'),
    path.resolve(__dirname, '../test/db-tools.ts'),
    'status',
  ],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      TS_NODE_PROJECT: path.resolve(__dirname, '../tsconfig.db.json'),
    },
  },
);
process.exit(result.status ?? 1);

const { spawnSync } = require('node:child_process');
const path = require('node:path');
require('dotenv').config({ quiet: true });

if (!process.env.DATABASE_URL) {
  console.error(
    'Set DATABASE_URL for an explicitly verified local database before running migration status.',
  );
  process.exit(1);
}
const cli = path.join(
  path.dirname(require.resolve('prisma/package.json')),
  'build',
  'index.js',
);
const result = spawnSync(process.execPath, [cli, 'migrate', 'status'], {
  stdio: 'inherit',
});
process.exit(result.status ?? 1);

/* Test-only entrypoint: no dotenv mutation, credentials or raw child logs. */
const path = require('node:path');
require('ts-node').register({
  project: path.resolve(__dirname, '../tsconfig.db.json'),
  transpileOnly: true,
});
require('../test/local-e2e')
  .main()
  .catch(() => {
    console.error(
      'BLOCKED: isolated E2E operation failed; private details suppressed. See the last named stage.',
    );
    process.exitCode = 1;
  });

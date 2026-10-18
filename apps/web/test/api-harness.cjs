/* eslint-disable @typescript-eslint/no-require-imports */
/* Browser tests only: real Nest controllers, hashing, JWT, Origin/CORS and cookie
 * rotation over HTTP, with the API's existing memory repository double. No DB,
 * env files, persistent users or fake published production content are used. */
const { createRequire } = require('node:module');
const { resolve } = require('node:path');
const apiRequire = createRequire(resolve(__dirname, '../../api/package.json'));
apiRequire('ts-node').register({
  project: resolve(__dirname, '../../api/tsconfig.db.json'),
  transpileOnly: true,
});
const { authApp, authEnvironment } = apiRequire('./test/support/auth-app.ts');
const { MemoryAuthRepository } = apiRequire(
  './test/support/memory-auth.repository.ts',
);

async function start() {
  const app = await authApp(
    authEnvironment({ WEB_ORIGIN: 'http://localhost:3100' }),
    new MemoryAuthRepository(),
    {
      get client() {
        throw new Error('Browser harness must never connect to a database');
      },
    },
  );
  app.useLogger(false);
  await app.listen(3101, '127.0.0.1');
  const disabled = await authApp(
    authEnvironment({
      AUTH_ENABLED: 'false',
      WEB_ORIGIN: 'http://localhost:3100',
    }),
    new MemoryAuthRepository(),
    {
      get client() {
        throw new Error('No DB in browser harness');
      },
    },
  );
  disabled.useLogger(false);
  await disabled.listen(3102, '127.0.0.1');
  const stop = () =>
    void Promise.all([app.close(), disabled.close()]).then(() =>
      process.exit(0),
    );
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
start().catch(() => {
  process.stderr.write('Test API failed to start.\n');
  process.exit(1);
});

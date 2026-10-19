/* eslint-disable @typescript-eslint/no-require-imports */
/* Real local HTTP reads through the product API client, no fetch mocks, no DB
 * writes, credentials, browser artifacts or changes to environment files. */
const path = require('node:path');
const { createRequire } = require('node:module');
const apiRequire = createRequire(
  path.resolve(__dirname, '../../api/package.json'),
);
if (process.env.NODE_ENV === 'production') {
  console.error('Production smoke execution refused');
  process.exit(1);
}
apiRequire('ts-node').register({
  project: path.resolve(__dirname, '../../api/tsconfig.db.json'),
  transpileOnly: true,
});
// Override only this probe process; never inherit an ambiguous remote target.
process.env.NEXT_PUBLIC_API_BASE_URL = 'http://localhost:3001/api/v1';
const { api, ApiClientError } = require('../src/lib/api-client.ts');
let stage = 'levels';

async function main() {
  let passed = 0;
  const levels = await api.levels();
  if (
    levels.data.map((item) => item.code).join(',') !==
    'PRE_A1,A1,A2,B1,B2,C1,C2'
  )
    throw new Error();
  passed++;
  for (const level of levels.data) {
    stage = `topics-${level.code}`;
    const topics = await api.topics(level.code, 1, 12);
    if (
      !topics.meta ||
      topics.meta.page !== 1 ||
      topics.meta.limit !== 12 ||
      topics.data.some((item) => item.level.code !== level.code)
    )
      throw new Error();
    passed++;
  }
  stage = 'page-search';
  const page = await api.topics('A1', 2, 1, 'smoke-query-no-match');
  if (!page.meta || page.meta.page !== 2 || page.meta.limit !== 1)
    throw new Error();
  passed++;
  for (const [call, status, code] of [
    [() => api.topic('missing-smoke-topic'), 404, 'NOT_FOUND'],
    [() => api.preview('missing-smoke-topic'), 404, 'NOT_FOUND'],
    [() => api.topics('NOPE'), 400, 'VALIDATION_ERROR'],
    [() => api.me('invalid-smoke-marker'), 401, 'UNAUTHORIZED'],
  ]) {
    stage = `error-${status}`;
    let failure;
    try {
      await call();
    } catch (error) {
      failure = error;
    }
    if (
      !(failure instanceof ApiClientError) ||
      failure.status !== status ||
      failure.code !== code ||
      !Array.isArray(failure.details)
    )
      throw new Error();
    passed++;
  }
  console.log(
    `PASS actual frontend API client against local API: ${passed} checks; no mocks or writes`,
  );
}

main().catch(() => {
  console.error(
    `FAIL actual frontend API client smoke at ${stage}; private diagnostics suppressed`,
  );
  process.exitCode = 1;
});

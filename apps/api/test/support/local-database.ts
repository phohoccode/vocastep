/** No dotenv loading: opt-in DB commands must receive their target explicitly. */
export function localTestDatabase(input: NodeJS.ProcessEnv): URL {
  if (!input.DATABASE_URL_TEST) {
    throw new Error(
      'DATABASE_URL_TEST is required. See docs/LOCAL_DATABASE.md; normal validation needs no DB.',
    );
  }
  let url: URL;
  try {
    url = new URL(input.DATABASE_URL_TEST);
  } catch {
    throw new Error('DATABASE_URL_TEST must be a valid local MySQL URL.');
  }
  if (
    input.NODE_ENV === 'production' ||
    url.protocol !== 'mysql:' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    url.pathname !== '/vocastep_local_test' ||
    !url.username ||
    url.username === 'root' ||
    !url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      'DB checks require loopback MySQL, vocastep_local_test, a non-root user/password, no URL options, and non-production mode.',
    );
  }
  if (input.VOCASTEP_DB_TEST_DISPOSABLE !== 'vocastep_local_test') {
    throw new Error(
      'Confirm this database is disposable and reserved for VocaStep by setting VOCASTEP_DB_TEST_DISPOSABLE=vocastep_local_test.',
    );
  }
  return url;
}

/** Never include error messages, connection URLs, SQL or driver details in output. */
export function databaseFailure(error: unknown, stage?: string): Error {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? error.code
      : undefined;
  const safeCode =
    typeof code === 'string' && /^P\d{4}$/.test(code) ? ` (${code})` : '';
  return new Error(
    `Local DB operation failed${stage ? ` at ${stage}` : ''}${safeCode}. Check readiness, credentials, migrations and test expectations; driver details suppressed.`,
  );
}

/** A local runner sets this only after verifying the live database/preconditions.
 * This prevents accidental CLI bypass; it is not a substitute for database IAM.
 * No raw URL or credentials may enter policy errors or this marker. */
export function prismaPreflightTarget(url: URL): string {
  return `${url.hostname}:${url.port || '3306'}${url.pathname}`;
}

export function prismaCommandPolicy(
  args: string[],
  input: NodeJS.ProcessEnv,
): { offline: boolean } {
  const [command, action] = args;
  if (
    [
      'generate',
      'validate',
      'format',
      '--help',
      '-h',
      '--version',
      '-v',
    ].includes(command) ||
    (command === 'migrate' &&
      action === 'diff' &&
      args.includes('--from-empty') &&
      args.includes('--to-schema') &&
      !args.some((arg) =>
        /(?:url|datasource|config|to-migrations|from-migrations)/i.test(arg),
      ))
  )
    return { offline: true };

  const refused = () =>
    new Error(
      'Prisma database command refused: use a guarded local DB runner with verified target preflight. Production rollout requires a separately reviewed release procedure.',
    );
  if (
    input.NODE_ENV === 'production' ||
    command !== 'migrate' ||
    !['deploy', 'status'].includes(action) ||
    args.length !== 2
  )
    throw refused();
  let url: URL;
  try {
    if (!input.DATABASE_URL) throw refused();
    url = new URL(input.DATABASE_URL);
  } catch {
    throw refused();
  }
  const localTest =
    url.pathname === '/vocastep_local_test' &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  const mariaTest =
    (url.port || '3306') === '3306' &&
    ['127.0.0.1', 'localhost'].includes(url.hostname) &&
    /^\/(?:vocastep_dev|vocastep_learning_engine_test(?:_[a-f0-9]{12})?|vocastep_e2e_\d{8}_[a-f0-9]{12})$/.test(
      url.pathname,
    );
  if (
    url.protocol !== 'mysql:' ||
    url.search ||
    url.hash ||
    !(localTest || mariaTest) ||
    input.VOCASTEP_PRISMA_PREFLIGHT !== prismaPreflightTarget(url)
  )
    throw refused();
  return { offline: false };
}

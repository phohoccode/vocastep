import path from 'node:path';

export interface LocalE2eManifest {
  version: 1;
  runId: string;
  databaseName: string;
  apiOrigin: string;
  webOrigin: string;
  topicPrefix: string;
  label: string;
  jwtSecret: string;
  storageIdentity: string;
  storagePrefix: string;
  ledger: string;
  phase: 'created' | 'migrated' | 'admin-ready' | 'ready';
  accounts: {
    admin: { email: string; password: string; displayName: string };
    student: { email: string; password: string; displayName: string };
  };
  assets: {
    word: string;
    meaningVi: string;
    level: 'A1';
    image: string;
    audio: string;
  }[];
}

export function isolatedDatabase(
  source: string | undefined,
  name: string,
): URL {
  if (!/^vocastep_e2e_\d{8}_[a-f0-9]{12}$/.test(name))
    throw new Error('Refused non-E2E database name.');
  const url = new URL(source ?? '');
  if (
    url.protocol !== 'mysql:' ||
    !['localhost', '127.0.0.1'].includes(url.hostname) ||
    (url.port && url.port !== '3306') ||
    url.search ||
    url.hash
  )
    throw new Error('Requires loopback MySQL on port 3306 without overrides.');
  url.pathname = '/' + name;
  return url;
}

export function assertManifest(
  value: unknown,
): asserts value is LocalE2eManifest {
  if (!value || typeof value !== 'object') throw new Error('Manifest missing.');
  const m = value as Partial<LocalE2eManifest>;
  if (
    m.version !== 1 ||
    typeof m.runId !== 'string' ||
    !/^\d{8}-[a-f0-9]{12}$/.test(m.runId) ||
    m.databaseName !== 'vocastep_e2e_' + m.runId.replace('-', '_') ||
    m.apiOrigin !== 'http://localhost:3113' ||
    m.webOrigin !== 'http://localhost:3000' ||
    m.topicPrefix !== 'local-e2e-' + m.runId ||
    m.label !== 'LOCAL E2E TEST ONLY - NOT PRODUCTION LEARNING CONTENT' ||
    !['created', 'migrated', 'admin-ready', 'ready'].includes(m.phase ?? '') ||
    typeof m.jwtSecret !== 'string' ||
    !/^[A-Za-z0-9_-]{64}$/.test(m.jwtSecret) ||
    typeof m.storageIdentity !== 'string' ||
    !/^[a-f0-9]{64}$/.test(m.storageIdentity) ||
    typeof m.storagePrefix !== 'string' ||
    !/^vocastep-smoke\/(?:[a-z0-9-]{1,40}\/)?$/.test(m.storagePrefix) ||
    m.ledger !== 'object-ledger.jsonl' ||
    !Array.isArray(m.assets) ||
    m.assets.length !== 5 ||
    !m.accounts?.admin ||
    !m.accounts.student
  )
    throw new Error('Manifest safety validation failed.');
  for (const [role, account] of Object.entries(m.accounts)) {
    if (
      !['admin', 'student'].includes(role) ||
      account.email !== `${role}-${m.runId}@example.test` ||
      typeof account.password !== 'string' ||
      !/^[A-Za-z0-9_-]{43}$/.test(account.password) ||
      account.displayName !== `LOCAL E2E ${role.toUpperCase()}`
    )
      throw new Error('Manifest identity safety validation failed.');
  }
  const words = ['apple', 'book', 'cat', 'dog', 'milk'];
  m.assets.forEach((a, i) => {
    if (
      a.word !== words[i] ||
      a.level !== 'A1' ||
      a.image !== `assets/${a.word}.png` ||
      a.audio !== `assets/${a.word}.wav` ||
      typeof a.meaningVi !== 'string'
    )
      throw new Error('Manifest asset paths invalid.');
  });
}

export function runDirectory(root: string, run: string): string {
  if (!/^\d{8}-[a-f0-9]{12}$/.test(run))
    throw new Error('Explicit run ID required.');
  return path.join(root, '.local-e2e', run);
}

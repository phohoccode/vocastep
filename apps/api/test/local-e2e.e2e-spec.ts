import {
  isolatedDatabase,
  runDirectory,
  assertManifest,
} from './support/local-e2e-guard';
import { isolatedObjectKey } from './support/local-e2e-storage';

describe('local E2E isolation boundaries (offline)', () => {
  const name = 'vocastep_e2e_20261019_abcdef012345';
  it('retargets local credentials without ever selecting the source schema', () => {
    expect(
      isolatedDatabase('mysql://127.0.0.1:3306/vocastep_dev', name).pathname,
    ).toBe('/' + name);
  });
  it.each([
    ['mysql://remote.example.test:3306/vocastep_dev', name],
    ['mysql://127.0.0.1:3307/vocastep_dev', name],
    ['mysql://127.0.0.1:3306/vocastep_dev?socket=x', name],
    ['mysql://127.0.0.1:3306/vocastep_dev', 'vocastep_dev'],
    ['mysql://127.0.0.1:3306/vocastep_dev', 'vocastep_e2e_20261019_a;DROP'],
  ])('refuses unsafe database target %#', (source, target) => {
    expect(() => isolatedDatabase(source, target)).toThrow();
  });
  it('requires explicit run and complete manifest; cannot use shared defaults', () => {
    expect(() => runDirectory('/workspace', '../shared')).toThrow();
    expect(() =>
      assertManifest({ version: 1, databaseName: 'vocastep_dev' }),
    ).toThrow();
  });
  it('maps actual application keys only into the approved per-run R2 namespace', () => {
    const key = 'vocastep-media/pending/' + 'a'.repeat(64);
    expect(
      isolatedObjectKey('vocastep-smoke/', '20261019-abcdef012345', key),
    ).toBe('vocastep-smoke/20261019-abcdef012345/' + key);
    expect(() =>
      isolatedObjectKey('vocastep-media/', '20261019-abcdef012345', key),
    ).toThrow();
    expect(() =>
      isolatedObjectKey('vocastep-smoke/', '../shared', key),
    ).toThrow();
    expect(() =>
      isolatedObjectKey(
        'vocastep-smoke/',
        '20261019-abcdef012345',
        '../existing',
      ),
    ).toThrow();
  });
});

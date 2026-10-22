import { normalize, ProviderRunner } from './provider.runner';
import {
  SyntheticProvider,
  syntheticRights,
} from '../../test/support/synthetic.provider';
import { levels, type DictionaryProvider } from './enrichment.types';
import { EnrichmentException } from './enrichment.error';

const adapter = (raw: unknown): DictionaryProvider => ({
  id: 'SYNTHETIC',
  rights: { ...syntheticRights },
  lookup: jest.fn().mockResolvedValue(raw),
});
describe('offline provider boundary', () => {
  const provider = new SyntheticProvider();
  it('retains slots for adapters ignoring abort, releases on actual settle, and does not retry abandoned calls', async () => {
    const pending: ((value: unknown) => void)[] = [];
    const p = adapter([]);
    p.lookup = jest.fn(() => new Promise((resolve) => pending.push(resolve)));
    const runner = new ProviderRunner();
    const results = await Promise.allSettled([
      runner.run(p, 'fixture', 5),
      runner.run(p, 'fixture', 5),
    ]);
    expect(results.every((r) => r.status === 'rejected')).toBe(true);
    expect(p.lookup).toHaveBeenCalledTimes(2);
    await expect(runner.run(p, 'fixture')).rejects.toMatchObject({
      code: 'QUOTA_EXCEEDED',
    });
    pending.forEach((resolve) => resolve([]));
    await new Promise((resolve) => setImmediate(resolve));
    expect(await runner.run(adapter([]), 'fixture')).toEqual([]);
  });
  it('propagates caller cancellation without retrying', async () => {
    const parent = new AbortController(),
      p = adapter([]);
    p.lookup = jest.fn(
      (_word, signal) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener(
            'abort',
            () => reject(new EnrichmentException('PROVIDER_TIMEOUT')),
            { once: true },
          ),
        ),
    );
    const result = new ProviderRunner().run(p, 'fixture', 1000, parent.signal);
    setTimeout(() => parent.abort(), 5);
    await expect(result).rejects.toMatchObject({ code: 'PROVIDER_TIMEOUT' });
    expect(p.lookup).toHaveBeenCalledTimes(1);
  });
  it('bounds total attempts per UTC day across minute windows', async () => {
    let time = Date.now();
    const spy = jest.spyOn(Date, 'now').mockImplementation(() => time);
    try {
      const runner = new ProviderRunner();
      for (let i = 0; i < 100; i++) {
        if (i % 20 === 0) time += 60001;
        await runner.run(adapter([]), 'fixture');
      }
      time += 60001;
      await expect(runner.run(adapter([]), 'fixture')).rejects.toMatchObject({
        code: 'QUOTA_EXCEEDED',
      });
    } finally {
      spy.mockRestore();
    }
  });
  it('keeps multiple POS/senses ambiguous and missing IPA/VI/CEFR explicit', async () => {
    const candidates = await new ProviderRunner().run(
      provider,
      'fixture-multiple',
    );
    expect(candidates).toHaveLength(3);
    expect(candidates.map((c) => c.values.partOfSpeech)).toEqual([
      'noun',
      'verb',
      'noun',
    ]);
    for (const c of candidates) {
      expect(c.review).toBe('NEEDS_REVIEW');
      expect(c.unavailable).toEqual(
        expect.arrayContaining(['ipa', 'meaningVi', 'cefrLevel']),
      );
      expect(c.values.cefrLevel).toBeUndefined();
      expect(c.provenance.definitionEn?.rights.attribution).toBe(
        'SYNTHETIC_TEST_ONLY',
      );
    }
  });
  it.each(levels)(
    'retains %s only with matching synthetic sense evidence',
    async (level) => {
      const candidates = await new ProviderRunner().run(
        provider,
        `fixture-${level.toLowerCase()}`,
      );
      expect(candidates[0].values.cefrLevel).toBe(level);
      expect(candidates[0].provenance.cefrLevel?.kind).toBe(
        'provider_evidence',
      );
      expect(candidates[0].provenance.cefrLevel?.evidence).toContain(
        'not real',
      );
    },
  );
  it.each([
    undefined,
    { senseId: 'other', level: 'A1', kind: 'provider_evidence' },
    { senseId: 'one', level: 'B1', kind: 'provider_evidence' },
  ])('does not invent or misattach CEFR evidence %p', (evidence) => {
    const raw = [
      {
        id: 'one',
        values: { headword: 'fixture', cefrLevel: 'A1' },
        cefrEvidence: evidence,
      },
    ];
    expect(normalize(adapter(raw), raw)[0].values.cefrLevel).toBeUndefined();
  });
  it('labels heuristics as unverified', () => {
    const raw = [
      {
        id: 'one',
        values: { cefrLevel: 'B1' },
        cefrEvidence: {
          senseId: 'one',
          level: 'B1',
          kind: 'heuristic_unverified',
        },
      },
    ];
    expect(normalize(adapter(raw), raw)[0].provenance.cefrLevel?.kind).toBe(
      'heuristic_unverified',
    );
  });
  it('rejects audio URLs passed as IPA and oversized responses', () => {
    for (const raw of [
      [{ id: 'one', values: { ipa: 'https://example.test/audio.mp3' } }],
      [{ id: 'one', values: {}, ignoredPayload: 'x'.repeat(65536) }],
    ])
      expect(() => normalize(adapter(raw), raw)).toThrow(
        'Provider returned an unsupported response',
      );
  });
  it.each(['verification', 'persist', 'redistribute', 'display'])(
    'fails closed on false %s approval even with response approved=true',
    (field) => {
      const raw = [
        {
          id: 'one',
          approved: true,
          values: { definitionEn: 'private unlicensed text' },
        },
      ];
      const p = adapter(raw);
      Object.assign(p.rights, { [field]: false });
      expect(() => normalize(p, raw)).toThrow(EnrichmentException);
    },
  );
  it.each([
    {},
    'not JSON',
    [{ id: 'one', values: { ipa: 'x'.repeat(121) } }],
    [
      { id: 'one', values: {} },
      { id: 'one', values: {} },
    ],
  ])('rejects changed/malformed payload %p', (raw) => {
    expect(() => normalize(adapter(raw), raw)).toThrow(EnrichmentException);
  });
  it('handles partial fields and no match without defaults', async () => {
    expect(
      await new ProviderRunner().run(provider, 'fixture-no-match'),
    ).toEqual([]);
    const raw = [{ id: 'one', values: { definitionEn: 'Synthetic only' } }];
    const c = normalize(adapter(raw), raw)[0];
    expect(c.values).toEqual({ definitionEn: 'Synthetic only' });
    expect(Object.keys(c.provenance)).toEqual(['definitionEn']);
  });
  it.each(['PROVIDER_RATE_LIMIT', 'PROVIDER_UNAVAILABLE'] as const)(
    'bounds %s retries and redacts arbitrary upstream errors',
    async (code) => {
      const p = adapter([]);
      p.lookup = jest.fn().mockRejectedValue(new EnrichmentException(code));
      await expect(
        new ProviderRunner().run(p, 'fixture'),
      ).rejects.toMatchObject({ code });
      expect(p.lookup).toHaveBeenCalledTimes(3);
      p.lookup = jest
        .fn()
        .mockRejectedValue(new Error('secret-key=must-not-leak'));
      await expect(
        new ProviderRunner().run(p, 'fixture'),
      ).rejects.toMatchObject({
        code: 'PROVIDER_UNAVAILABLE',
        message: 'Provider is unavailable',
      });
    },
  );
  it('aborts timed out requests and bounds attempts', async () => {
    const signals: AbortSignal[] = [];
    const p = adapter([]);
    p.lookup = jest.fn(
      (_word, signal) =>
        new Promise((_resolve, reject) => {
          signals.push(signal);
          signal.addEventListener(
            'abort',
            () => reject(new EnrichmentException('PROVIDER_TIMEOUT')),
            { once: true },
          );
        }),
    );
    await expect(
      new ProviderRunner().run(p, 'fixture', 5),
    ).rejects.toMatchObject({ code: 'PROVIDER_TIMEOUT' });
    expect(signals).toHaveLength(3);
    expect(signals.every((s) => s.aborted)).toBe(true);
  });
  it('does not retry malformed data and enforces process-local concurrency/minute/day budgets', async () => {
    const malformed = adapter({});
    await expect(
      new ProviderRunner().run(malformed, 'fixture'),
    ).rejects.toMatchObject({ code: 'PROVIDER_MALFORMED' });
    expect(malformed.lookup).toHaveBeenCalledTimes(1);
    const runner = new ProviderRunner();
    const blocked = new SyntheticProvider();
    const a = runner
      .run(blocked, 'fixture-timeout', 5)
      .catch((e) => e as unknown);
    const b = runner
      .run(blocked, 'fixture-timeout', 5)
      .catch((e) => e as unknown);
    await expect(runner.run(blocked, 'fixture')).rejects.toMatchObject({
      code: 'QUOTA_EXCEEDED',
    });
    await Promise.all([a, b]);
    const quota = new ProviderRunner();
    for (let i = 0; i < 20; i++) await quota.run(adapter([]), 'fixture');
    await expect(quota.run(adapter([]), 'fixture')).rejects.toMatchObject({
      code: 'QUOTA_EXCEEDED',
    });
  });
});

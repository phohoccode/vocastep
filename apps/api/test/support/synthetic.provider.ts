import { Injectable } from '@nestjs/common';
import { EnrichmentException } from '../../src/enrichment/enrichment.error';
import {
  levels,
  type DictionaryProvider,
  type Rights,
} from '../../src/enrichment/enrichment.types';
export const syntheticRights: Rights = {
  verification: 'APPROVED',
  display: true,
  persist: true,
  redistribute: true,
  commercial: false,
  attribution: 'SYNTHETIC_TEST_ONLY',
};

/** Entirely authored fixtures. These are not dictionary definitions or real CEFR evidence. */
@Injectable()
export class SyntheticProvider implements DictionaryProvider {
  readonly id = 'SYNTHETIC' as const;
  readonly rights = Object.freeze({ ...syntheticRights });
  lookup(headword: string, signal: AbortSignal): Promise<unknown> {
    if (signal.aborted)
      return Promise.reject(new EnrichmentException('PROVIDER_TIMEOUT'));
    if (headword === 'fixture-no-match') return Promise.resolve([]);
    if (headword === 'fixture-down')
      return Promise.reject(new EnrichmentException('PROVIDER_UNAVAILABLE'));
    if (headword === 'fixture-rate-limit')
      return Promise.reject(new EnrichmentException('PROVIDER_RATE_LIMIT'));
    if (headword === 'fixture-malformed')
      return Promise.resolve({ changedShape: true });
    if (headword === 'fixture-timeout')
      return new Promise((_resolve, reject) =>
        signal.addEventListener(
          'abort',
          () => reject(new EnrichmentException('PROVIDER_TIMEOUT')),
          { once: true },
        ),
      );
    const candidate = (id: string, pos: string) => ({
      id,
      values: {
        headword,
        partOfSpeech: pos,
        definitionEn: `Synthetic ${pos} sense ${id} for exercising review.`,
        exampleSentence: `The test record contains ${headword}.`,
      },
    });
    const result: {
      id: string;
      values: Record<string, string>;
      cefrEvidence?: { senseId: string; level: string; kind: string };
    }[] = [candidate('sense-1', 'noun')];
    if (headword === 'fixture-multiple')
      result.push(candidate('sense-2', 'verb'), candidate('sense-3', 'noun'));
    for (const level of levels)
      if (headword === `fixture-${level.toLowerCase()}`) {
        result[0].values.cefrLevel = level;
        result[0].cefrEvidence = {
          senseId: 'sense-1',
          level,
          kind: 'provider_evidence',
        };
      }
    return Promise.resolve(result);
  }
}

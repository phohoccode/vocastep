import { Injectable } from '@nestjs/common';
import { SyntheticProvider } from './synthetic.provider';
import {
  FreeDictionaryProvider,
  OxfordProvider,
  CambridgeProvider,
} from './live-adapters';
import { providerId } from '../config/enrichment-settings';
import { EnrichmentException } from './enrichment.error';
import type { DictionaryProvider } from './enrichment.types';

@Injectable()
export class ProviderRegistry {
  private readonly observed = new Map<
    string,
    { reasonCode: string; observedAt: string }
  >();
  constructor(
    private readonly synthetic: SyntheticProvider,
    private readonly free: FreeDictionaryProvider,
    private readonly oxford: OxfordProvider,
    private readonly cambridge: CambridgeProvider,
  ) {}
  select(id: string): DictionaryProvider {
    switch (providerId(id)) {
      case 'SYNTHETIC':
        return this.synthetic;
      case 'FREE_DICTIONARY':
        return this.free;
      case 'OXFORD':
        return this.oxford;
      case 'CAMBRIDGE':
        return this.cambridge;
      default:
        throw new EnrichmentException('PROVIDER_NOT_APPROVED');
    }
  }
  observe(id: string, reasonCode: string) {
    this.observed.set(providerId(id), {
      reasonCode,
      observedAt: new Date().toISOString(),
    });
  }
  last(id: string) {
    return this.observed.get(providerId(id)) ?? null;
  }
}

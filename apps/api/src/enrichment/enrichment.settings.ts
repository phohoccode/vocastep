import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnrichmentException } from './enrichment.error';

@Injectable()
export class EnrichmentSettings {
  constructor(private readonly config: ConfigService) {}
  get enabled(): boolean {
    const mode = this.config.get<string>('NODE_ENV');
    const url = this.config.get<string>('DATABASE_URL');
    if (mode !== 'test' && mode !== 'development') return false;
    if (
      this.config.get<unknown>('ENRICHMENT_ENABLED') !== 'true' ||
      this.config.get<unknown>('ENRICHMENT_SYNTHETIC_ENABLED') !== 'true'
    )
      return false;
    // Synthetic content must never enter a remote/shared/production schema.
    try {
      const db = new URL(url ?? '');
      return (
        ['127.0.0.1', 'localhost', '[::1]'].includes(db.hostname) &&
        /^\/vocastep_learning_engine_test_[a-f0-9]{12}$/.test(db.pathname)
      );
    } catch {
      return false;
    }
  }
  assertEnabled() {
    if (!this.enabled) throw new EnrichmentException('ENRICHMENT_DISABLED');
  }
  approve(provider: string) {
    this.assertEnabled();
    if (provider !== 'SYNTHETIC')
      throw new EnrichmentException('PROVIDER_NOT_APPROVED');
  }
}

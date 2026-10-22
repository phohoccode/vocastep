import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnrichmentException } from './enrichment.error';
import {
  enrichmentEnvironment,
  enrichmentEnvNames,
  liveProviderIds,
  providerId,
  type EnrichmentConfig,
  type LiveProviderId,
} from '../config/enrichment-settings';
import {
  TEST_DICTIONARY_PROVIDER,
  type DictionaryProvider,
  type Rights,
} from './enrichment.types';

@Injectable()
export class EnrichmentSettings {
  constructor(
    private readonly service: ConfigService,
    @Optional()
    @Inject(TEST_DICTIONARY_PROVIDER)
    private readonly testProvider?: DictionaryProvider | null,
  ) {}
  get config(): EnrichmentConfig {
    return (
      this.service.get<EnrichmentConfig>('ENRICHMENT') ??
      enrichmentEnvironment(
        Object.fromEntries(
          enrichmentEnvNames.map((key) => [
            key,
            this.service.get<unknown>(key),
          ]),
        ),
      )
    );
  }
  private get local(): boolean {
    if (
      !['test', 'development'].includes(
        this.service.get<string>('NODE_ENV') ?? '',
      )
    )
      return false;
    try {
      const db = new URL(this.service.get<string>('DATABASE_URL') ?? '');
      return (
        db.protocol === 'mysql:' &&
        ['127.0.0.1', 'localhost', '[::1]'].includes(db.hostname) &&
        db.pathname.length > 1
      );
    } catch {
      return false;
    }
  }
  get syntheticEnabled(): boolean {
    if (
      this.service.get<string>('NODE_ENV') !== 'test' ||
      this.testProvider?.id !== 'SYNTHETIC'
    )
      return false;
    if (!this.enabled || !this.config.syntheticEnabled) return false;
    try {
      return /^\/vocastep_learning_engine_test_[a-f0-9]{12}$/.test(
        new URL(this.service.get<string>('DATABASE_URL') ?? '').pathname,
      );
    } catch {
      return false;
    }
  }
  get enabled(): boolean {
    return this.local && this.config.enabled;
  }
  assertEnabled() {
    if (!this.enabled) throw new EnrichmentException('ENRICHMENT_DISABLED');
  }
  status(value: string) {
    const id = providerId(value),
      live = liveProviderIds.some((p) => p === id);
    const configured =
      id === 'SYNTHETIC'
        ? this.syntheticEnabled
        : id === 'MANUAL' || id === 'FREE_DICTIONARY'
          ? true
          : id === 'OXFORD'
            ? Boolean(this.config.oxford.appId && this.config.oxford.appKey)
            : id === 'CAMBRIDGE'
              ? Boolean(
                  this.config.cambridge.accessKey &&
                  this.config.cambridge.dictionaryCode,
                )
              : false;
    const license = live
      ? this.config.licenses[id as LiveProviderId]
      : undefined;
    let reasonCode = !this.enabled
      ? 'ENRICHMENT_DISABLED'
      : id === 'SYNTHETIC'
        ? this.syntheticEnabled
          ? 'AVAILABLE'
          : 'PROVIDER_NOT_APPROVED'
        : id === 'MANUAL'
          ? 'AVAILABLE'
          : !live
            ? 'PROVIDER_NOT_APPROVED'
            : !configured
              ? 'MISSING_CREDENTIALS'
              : !this.config.liveEnabled
                ? 'LIVE_LOOKUP_DISABLED'
                : !license?.lookupApproved
                  ? 'LICENSE_NOT_APPROVED'
                  : 'AVAILABLE';
    if (
      id === 'CAMBRIDGE' &&
      !this.config.cambridge.dictionaryCode &&
      this.config.cambridge.accessKey &&
      this.enabled
    )
      reasonCode = 'NOT_CONFIGURED';
    const lookupAllowed = reasonCode === 'AVAILABLE';
    const applyAllowed =
      this.enabled &&
      ((id === 'SYNTHETIC' && this.syntheticEnabled) ||
        id === 'MANUAL' ||
        Boolean(
          license?.persistenceApproved &&
          license.redistributionApproved &&
          license.commercialApproved,
        ));
    const credentials =
      id === 'OXFORD'
        ? ['VOCAB_OXFORD_APP_ID', 'VOCAB_OXFORD_APP_KEY']
        : id === 'CAMBRIDGE'
          ? ['VOCAB_CAMBRIDGE_ACCESS_KEY', 'VOCAB_CAMBRIDGE_DICTIONARY_CODE']
          : [];
    const requiredEnvVarNames = live
      ? [
          'ENRICHMENT_ENABLED',
          'VOCAB_DICTIONARY_LIVE_ENABLED',
          `VOCAB_${id}_LOOKUP_APPROVED`,
          `VOCAB_${id}_LICENSE_REFERENCE`,
          `VOCAB_${id}_LICENSE_REVIEWED_BY`,
          `VOCAB_${id}_LICENSE_REVIEWED_AT`,
          ...credentials,
        ]
      : id === 'SYNTHETIC'
        ? ['ENRICHMENT_ENABLED', 'ENRICHMENT_SYNTHETIC_ENABLED', 'DATABASE_URL']
        : ['ENRICHMENT_ENABLED', 'DATABASE_URL'];
    return {
      id: id.toLowerCase(),
      legacyId: id,
      name:
        (
          {
            SYNTHETIC: 'Synthetic offline fixture',
            MANUAL: 'Independent admin authoring',
            FREE_DICTIONARY: 'Free Dictionary API',
            OXFORD: 'Oxford Dictionaries API',
            CAMBRIDGE: 'Cambridge Dictionary API',
          } as Record<string, string>
        )[id] ?? id,
      mode:
        id === 'SYNTHETIC' ? 'synthetic' : id === 'MANUAL' ? 'manual' : 'live',
      configured,
      lookupAllowed,
      applyAllowed,
      reasonCode,
      requiredEnvVarNames,
      approved: lookupAllowed,
      reason: reasonCode,
      licenseStatus:
        id === 'SYNTHETIC'
          ? 'SYNTHETIC_TEST_ONLY'
          : id === 'MANUAL'
            ? 'INDEPENDENT_AUTHORING_REQUIRED'
            : applyAllowed
              ? 'APPROVED_FOR_PERSISTENCE'
              : license?.lookupApproved
                ? 'LOOKUP_ONLY'
                : 'UNKNOWN',
      approvalSource: license?.lookupApproved ? 'OPERATOR_ATTESTATION' : 'NONE',
    };
  }
  approve(value: string) {
    this.assertEnabled();
    const status = this.status(value);
    if (!status.lookupAllowed)
      throw new EnrichmentException(
        status.reasonCode as
          | 'ENRICHMENT_DISABLED'
          | 'PROVIDER_NOT_APPROVED'
          | 'MISSING_CREDENTIALS'
          | 'LIVE_LOOKUP_DISABLED'
          | 'LICENSE_NOT_APPROVED'
          | 'NOT_CONFIGURED',
      );
  }
  rights(id: LiveProviderId): Rights {
    const status = this.status(id),
      license = this.config.licenses[id];
    return {
      verification: status.applyAllowed
        ? 'APPROVED_FOR_PERSISTENCE'
        : license.lookupApproved
          ? 'APPROVED_FOR_LOOKUP'
          : 'UNKNOWN',
      display: status.lookupAllowed,
      persist: status.applyAllowed,
      redistribute: status.applyAllowed,
      commercial: status.applyAllowed,
      attribution: `${id}: retain provider attribution; ${license.reference || 'license not reviewed'}`,
      reviewedBy: license.reviewedBy,
      reviewedAt: license.reviewedAt,
      evidenceUrl: license.reference,
    };
  }
}

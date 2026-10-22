import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnrichmentSettings } from '../enrichment/enrichment.settings';
import { ProviderRegistry } from '../enrichment/provider.registry';
import { liveProviderIds } from '../config/enrichment-settings';
import type { MediaEnrichmentSettings } from '../config/media-enrichment-settings';
import type { MediaSettings } from '../config/media-settings';
import { GoogleTtsProvider } from '../media-enrichment/google-tts.provider';
import {
  integrationStateForCode,
  integrationStatus,
} from './integration-status';

@Injectable()
export class IntegrationsService {
  constructor(
    private readonly config: ConfigService,
    private readonly dictionary: EnrichmentSettings,
    private readonly registry: ProviderRegistry,
    private readonly google: GoogleTtsProvider,
  ) {}
  async status() {
    const dictionaries = liveProviderIds.map((id) => {
      const policy = this.dictionary.status(id);
      const observation = this.registry.last(id);
      const fresh =
        !!observation &&
        Date.now() - Date.parse(observation.observedAt) >= 0 &&
        Date.now() - Date.parse(observation.observedAt) < 60000;
      const observedState = observation
        ? integrationStateForCode(observation.reasonCode)
        : 'UNKNOWN';
      const useObservation =
        policy.lookupAllowed && fresh && observedState !== 'UNKNOWN';
      const code = policy.lookupAllowed
        ? useObservation
          ? observation.reasonCode
          : 'HEALTH_NOT_CHECKED'
        : policy.reasonCode;
      return {
        ...integrationStatus(
          id,
          this.dictionary.enabled && this.dictionary.config.liveEnabled,
          policy.configured,
          integrationStateForCode(code),
          code,
        ),
        lookupAllowed: policy.lookupAllowed,
        applyAllowed: policy.applyAllowed,
        observation: useObservation
          ? { code, state: observedState, observedAt: observation.observedAt }
          : null,
      };
    });
    const media = this.config.get<MediaEnrichmentSettings>('MEDIA_ENRICHMENT');
    const googleEnabled = !!media?.enabled && media.googleEnabled;
    const googleConfigured =
      googleEnabled && (await this.google.credentialsConfigured());
    const imageEnabled = !!media?.enabled && media.wikimediaEnabled;
    const storage = this.config.get<MediaSettings>('MEDIA');
    const storageDisabled =
      this.config.get<string>('MEDIA_STORAGE_PROVIDER') === 'disabled';
    return {
      checkedAt: new Date().toISOString(),
      checkKind: 'CONFIGURATION_AND_RECENT_DICTIONARY_REQUESTS' as const,
      networkProbePerformed: false,
      observationTtlSeconds: 60,
      providers: [
        ...dictionaries,
        integrationStatus(
          'WIKIMEDIA',
          imageEnabled,
          true,
          imageEnabled ? 'UNKNOWN' : 'DISABLED',
          imageEnabled ? 'HEALTH_NOT_CHECKED' : 'MEDIA_ENRICHMENT_DISABLED',
        ),
        integrationStatus(
          'GOOGLE_TTS',
          googleEnabled,
          googleConfigured,
          !googleEnabled
            ? 'DISABLED'
            : !googleConfigured
              ? 'NOT_CONFIGURED'
              : 'UNKNOWN',
          !googleEnabled
            ? 'MEDIA_ENRICHMENT_DISABLED'
            : !googleConfigured
              ? 'GOOGLE_TTS_NOT_CONFIGURED'
              : 'HEALTH_NOT_CHECKED',
        ),
        integrationStatus(
          'R2',
          !storageDisabled,
          !!storage,
          storageDisabled
            ? 'DISABLED'
            : !storage
              ? 'NOT_CONFIGURED'
              : 'UNKNOWN',
          storageDisabled
            ? 'MEDIA_STORAGE_DISABLED'
            : !storage
              ? 'STORAGE_NOT_CONFIGURED'
              : 'HEALTH_NOT_CHECKED',
        ),
      ],
    };
  }
}

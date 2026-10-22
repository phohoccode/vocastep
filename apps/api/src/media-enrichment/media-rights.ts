import type { MediaAsset } from '../generated/prisma/client';
import { record } from './provider-http';
import type { MediaSettings } from '../config/media-settings';
import { storageScope } from '../media/media.service';
/** Provider provenance stays immutable through generic metadata DTOs. */
export function enrichmentRightsValid(media: MediaAsset): boolean {
  if (!media.enrichmentProvenance) return true;
  const p = record(media.enrichmentProvenance);
  return (
    p.policyVersion === 'media-enrichment-v1' &&
    p.rightsVerified === true &&
    p.licenseId === media.license &&
    p.attributionText === media.attribution &&
    ((p.kind === 'IMAGE' &&
      media.type === 'IMAGE' &&
      media.source === 'Wikimedia Commons' &&
      p.rightsStatus !== 'BLOCKED' &&
      typeof p.verificationEvidence === 'string' &&
      p.verificationEvidence.trim().length >= 10 &&
      (!Array.isArray(p.restrictions) ||
        !p.restrictions.includes('SHARE_ALIKE') ||
        p.acceptShareAlike === true)) ||
      (p.kind === 'TTS' &&
        media.type === 'AUDIO' &&
        media.source === 'Google Cloud Text-to-Speech' &&
        p.locale === media.locale &&
        typeof p.termsReference === 'string' &&
        p.provider === 'GOOGLE_TTS'))
  );
}
export function enrichmentTargetValid(
  media: MediaAsset,
  targetId: string,
): boolean {
  if (!media.enrichmentProvenance) return true;
  const p = record(media.enrichmentProvenance);
  return (media.type === 'IMAGE' ? p.senseId : p.entryId) === targetId;
}
export function enrichmentTextValid(
  media: MediaAsset,
  headword: string,
): boolean {
  if (!media.enrichmentProvenance) return true;
  const p = record(media.enrichmentProvenance);
  return p.kind === 'TTS' && p.text === headword.normalize('NFC').trim();
}
export function enrichmentStorageValid(
  media: MediaAsset,
  settings?: MediaSettings,
): boolean {
  if (!media.enrichmentProvenance) return true;
  return (
    !!settings &&
    media.storageProvider === 's3' &&
    media.storageScope === storageScope(settings) &&
    typeof media.storageKey === 'string' &&
    /^vocastep-media\/verified\/[a-f0-9]{64}$/.test(media.storageKey)
  );
}

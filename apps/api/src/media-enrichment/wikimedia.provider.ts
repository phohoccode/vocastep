import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import {
  MediaProviderTransport,
  boundedRead,
  record,
  plain,
  providerJson,
  providerResult,
} from './provider-http';
import { enrichmentError } from './media-enrichment.error';

export interface ImageCandidate {
  id: string;
  provider: 'WIKIMEDIA';
  title: string;
  thumbnailUrl: string | null;
  sourcePageUrl: string;
  originalAssetUrl: string | null;
  creator: string;
  licenseId: string;
  licenseUrl: string | null;
  attributionText: string;
  retrievedAt: string;
  rightsStatus: 'REVIEW_REQUIRED' | 'BLOCKED';
  restrictions: string[];
  verificationStatus: 'PROVIDER_METADATA_UNVERIFIED';
  mime: string;
  providerSha1: string;
  /** Additive discovery hints, independent of import rights and network health. */
  previewUrl?: string | null;
  previewMime?: string | null;
  previewStatus?: 'THUMBNAIL' | 'ORIGINAL' | 'UNAVAILABLE';
  previewReasons?: string[];
  /** Bounded plain-text provider restrictions, alongside stable decision codes. */
  providerRestrictions?: string;
}
const rasterMimes = ['image/png', 'image/jpeg', 'image/webp'];
const assetUrl = (value: unknown, thumbnail = false) => {
  try {
    const url = new URL(String(value));
    return url.protocol === 'https:' &&
      (url.hostname === 'upload.wikimedia.org' ||
        (thumbnail && url.hostname === 'thumb.wikimedia.org')) &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.hash
      ? url.href
      : null;
  } catch {
    return null;
  }
};
/** Normalize identity, not permissions: only the project's existing license families.
 * HTTP/deed metadata is never fetched; canonical links always use HTTPS. */
function licenseIdentity(value: string): string | null {
  try {
    const url = new URL(value);
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.hostname !== 'creativecommons.org' ||
      url.username ||
      url.password ||
      url.port ||
      url.search ||
      url.hash
    )
      return null;
    const match =
      /^(\/licenses\/(?:by|by-sa)\/(?:2\.0|2\.5|3\.0|4\.0)|\/publicdomain\/(?:zero|mark)\/1\.0)(?:\/(?:deed(?:\.[a-z]{2,3}(?:[-_][a-z0-9]{2,8})?)?)?)?$/i.exec(
        url.pathname,
      );
    return match
      ? `https://creativecommons.org${match[1].toLowerCase()}/`
      : null;
  } catch {
    return null;
  }
}
function descriptionUrl(value: unknown, pageId: number): string {
  try {
    const url = new URL(String(value));
    if (
      url.protocol === 'https:' &&
      url.hostname === 'commons.wikimedia.org' &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.search &&
      !url.hash &&
      /^\/wiki\/File(?::|%3a).+/i.test(url.pathname)
    )
      return url.href;
  } catch {
    /* Use MediaWiki's documented curid permalink, never guess a title URL. */
  }
  return `https://commons.wikimedia.org/w/index.php?curid=${pageId}`;
}
function preview(
  info: Record<string, unknown>,
  original: string | null,
  mime: string,
) {
  const thumbnail = assetUrl(info.thumburl, true);
  const reasons: string[] = [];
  let thumbMime = plain(info.thumbmime, 120);
  // Legacy responses may omit thumbmime; infer only a concrete raster suffix.
  // Never infer a thumbnail's type from an unrelated original's MIME.
  if (!thumbMime && thumbnail) {
    const suffix = new URL(thumbnail).pathname.toLowerCase();
    thumbMime = suffix.endsWith('.png')
      ? 'image/png'
      : /\.jpe?g$/.test(suffix)
        ? 'image/jpeg'
        : suffix.endsWith('.webp')
          ? 'image/webp'
          : '';
  }
  if (thumbnail && rasterMimes.includes(thumbMime))
    return {
      thumbnailUrl: thumbnail,
      previewUrl: thumbnail,
      previewMime: thumbMime,
      previewStatus: 'THUMBNAIL' as const,
      previewReasons: reasons,
    };
  reasons.push(
    !info.thumburl
      ? 'THUMBNAIL_MISSING'
      : !thumbnail
        ? 'UNSAFE_THUMBNAIL_URL'
        : 'UNSUPPORTED_THUMBNAIL_TYPE',
  );
  if (original && rasterMimes.includes(mime))
    return {
      thumbnailUrl: null,
      previewUrl: original,
      previewMime: mime,
      previewStatus: 'ORIGINAL' as const,
      previewReasons: reasons,
    };
  reasons.push(
    original ? 'ORIGINAL_PREVIEW_UNSUPPORTED' : 'ORIGINAL_URL_UNAVAILABLE',
  );
  return {
    thumbnailUrl: null,
    previewUrl: null,
    previewMime: null,
    previewStatus: 'UNAVAILABLE' as const,
    previewReasons: reasons,
  };
}
export function mapCommons(page: unknown): ImageCandidate | null {
  const p = record(page),
    i = record(Array.isArray(p.imageinfo) ? p.imageinfo[0] : null),
    ext = record(i.extmetadata);
  if (
    !Number.isSafeInteger(p.pageid) ||
    Number(p.pageid) <= 0 ||
    typeof p.title !== 'string' ||
    !p.title.startsWith('File:')
  )
    return null;
  const meta = (key: string) => plain(record(ext[key]).value);
  const licenseId = meta('LicenseShortName').toUpperCase();
  const licenseUrl = licenseIdentity(meta('LicenseUrl'));
  const restrictions: string[] = [];
  // Derivative/NC/unknown rights never ingest, even if an administrator attests.
  const match =
    licenseUrl &&
    /^https:\/\/creativecommons\.org\/(?:licenses\/(by|by-sa)\/(2\.0|2\.5|3\.0|4\.0)\/|publicdomain\/(zero|mark)\/1\.0\/)$/i.exec(
      licenseUrl,
    );
  if (!licenseId || !meta('LicenseUrl'))
    restrictions.push('LICENSE_METADATA_MISSING');
  if (!match || /\bNC\b|\bND\b|NON.?COMMERCIAL|NO.?DERIVATIVES/.test(licenseId))
    restrictions.push('LICENSE_BLOCKED');
  if (
    match &&
    !(
      (match[1] === 'by' && licenseId === `CC BY ${match[2]}`) ||
      (match[1] === 'by-sa' && licenseId === `CC BY-SA ${match[2]}`) ||
      (match[3] === 'zero' && /^(?:CC0|CC0 1\.0)$/.test(licenseId)) ||
      (match[3] === 'mark' &&
        /^(?:PUBLIC DOMAIN|PDM|PDM 1\.0)$/.test(licenseId))
    )
  )
    restrictions.push('LICENSE_METADATA_MISMATCH');
  const mime = plain(i.mime, 120),
    originalAssetUrl = assetUrl(i.url),
    creator = meta('Artist');
  if (!originalAssetUrl || !rasterMimes.includes(mime))
    restrictions.push('UNSUPPORTED_IMAGE');
  if (!creator) restrictions.push('CREATOR_MISSING');
  if (licenseId.includes('BY-SA')) restrictions.push('SHARE_ALIKE');
  const providerRestrictions = meta('Restrictions');
  if (providerRestrictions) restrictions.push('ADDITIONAL_RIGHTS_REVIEW');
  restrictions.push('SOURCE_AND_PERSONAL_RIGHTS_REVIEW');
  const blocked = restrictions.some((r) =>
    [
      'LICENSE_BLOCKED',
      'LICENSE_METADATA_MISMATCH',
      'UNSUPPORTED_IMAGE',
      'CREATOR_MISSING',
    ].includes(r),
  );
  const title = plain(p.title, 255),
    sourcePageUrl = descriptionUrl(i.descriptionurl, Number(p.pageid));
  return {
    id: String(p.pageid),
    provider: 'WIKIMEDIA',
    title,
    ...preview(i, originalAssetUrl, mime),
    sourcePageUrl,
    originalAssetUrl,
    creator,
    licenseId,
    licenseUrl,
    attributionText: `${title} — ${creator} — ${licenseId}. ${sourcePageUrl}`,
    retrievedAt: new Date().toISOString(),
    rightsStatus: blocked ? 'BLOCKED' : 'REVIEW_REQUIRED',
    restrictions,
    providerRestrictions,
    verificationStatus: 'PROVIDER_METADATA_UNVERIFIED',
    mime,
    providerSha1: plain(i.sha1, 64),
  };
}
@Injectable()
export class WikimediaProvider {
  constructor(private readonly http: MediaProviderTransport) {}
  private async query(params: Record<string, string>, timeoutMs: number) {
    const url = new URL('https://commons.wikimedia.org/w/api.php');
    url.search = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      prop: 'imageinfo',
      iiprop: 'url|mime|thumbmime|sha1|extmetadata',
      iiurlwidth: '320',
      iiextmetadatalanguage: 'en',
      iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl|Restrictions',
      ...params,
    }).toString();
    const data = record(
      providerJson(
        await boundedRead(() =>
          this.http.send(url, { maximum: 262144, timeoutMs }),
        ),
      ),
    );
    if (data.error) enrichmentError('PROVIDER_UNAVAILABLE', 503);
    const pages = record(data.query).pages;
    if (!Array.isArray(pages)) return [];
    return pages.map(mapCommons).filter((v): v is ImageCandidate => v !== null);
  }
  search(query: string, page: number, timeoutMs: number) {
    return this.query(
      {
        generator: 'search',
        gsrsearch: query,
        gsrnamespace: '6',
        gsrlimit: '5',
        gsroffset: String((page - 1) * 5),
      },
      timeoutMs,
    );
  }
  async candidate(id: string, timeoutMs: number) {
    const candidates = await this.query({ pageids: id }, timeoutMs);
    const candidate = candidates.find((c) => c.id === id);
    if (!candidate) enrichmentError('PROVIDER_NOT_FOUND', 404);
    return candidate;
  }
  async download(
    candidate: ImageCandidate,
    maximum: number,
    timeoutMs: number,
  ) {
    if (!candidate.originalAssetUrl)
      enrichmentError('IMAGE_RIGHTS_BLOCKED', 409);
    const response = await boundedRead(() =>
      this.http.send(new URL(candidate.originalAssetUrl!), {
        maximum,
        timeoutMs,
        headers: { Accept: candidate.mime },
      }),
    );
    providerResult(response);
    if (
      response.headers['content-type']?.split(';')[0].trim() !==
        candidate.mime ||
      response.body.length < 1 ||
      (response.headers['content-length'] !== undefined &&
        Number(response.headers['content-length']) !== response.body.length)
    )
      enrichmentError('PROVIDER_MALFORMED', 502);
    const hex = createHash('sha1').update(response.body).digest('hex');
    const base36 = BigInt('0x' + hex)
      .toString(36)
      .padStart(31, '0');
    if (candidate.providerSha1 !== hex && candidate.providerSha1 !== base36)
      enrichmentError('SOURCE_VERSION_CHANGED', 409);
    return response.body;
  }
}

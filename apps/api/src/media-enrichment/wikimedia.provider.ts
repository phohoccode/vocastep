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
}
const assetUrl = (value: unknown) => {
  try {
    const url = new URL(String(value));
    return url.protocol === 'https:' &&
      url.hostname === 'upload.wikimedia.org' &&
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
  let licenseUrl: string | null = null;
  try {
    const u = new URL(meta('LicenseUrl'));
    if (
      u.protocol === 'https:' &&
      u.hostname === 'creativecommons.org' &&
      !u.username &&
      !u.password &&
      !u.search &&
      !u.hash
    )
      licenseUrl = u.href;
  } catch {
    /* blocked below */
  }
  const restrictions: string[] = [];
  // Derivative/NC/unknown rights never ingest, even if an administrator attests.
  const match =
    licenseUrl &&
    /^https:\/\/creativecommons\.org\/(?:licenses\/(by|by-sa)\/(2\.0|2\.5|3\.0|4\.0)\/|publicdomain\/(zero|mark)\/1\.0\/)$/i.exec(
      licenseUrl,
    );
  if (!match || /\bNC\b|\bND\b|NON.?COMMERCIAL|NO.?DERIVATIVES/.test(licenseId))
    restrictions.push('LICENSE_BLOCKED');
  if (
    match &&
    !(
      (match[1] === 'by' &&
        /^CC BY (?:2\.0|2\.5|3\.0|4\.0)$/.test(licenseId)) ||
      (match[1] === 'by-sa' &&
        /^CC BY-SA (?:2\.0|2\.5|3\.0|4\.0)$/.test(licenseId)) ||
      (match[3] === 'zero' && /^(?:CC0|CC0 1\.0)$/.test(licenseId)) ||
      (match[3] === 'mark' &&
        /^(?:PUBLIC DOMAIN|PDM|PDM 1\.0)$/.test(licenseId))
    )
  )
    restrictions.push('LICENSE_METADATA_MISMATCH');
  const mime = plain(i.mime, 120),
    originalAssetUrl = assetUrl(i.url),
    creator = meta('Artist');
  if (
    !originalAssetUrl ||
    !['image/png', 'image/jpeg', 'image/webp'].includes(mime)
  )
    restrictions.push('UNSUPPORTED_IMAGE');
  if (!creator) restrictions.push('CREATOR_MISSING');
  if (licenseId.includes('BY-SA')) restrictions.push('SHARE_ALIKE');
  if (meta('Restrictions')) restrictions.push('ADDITIONAL_RIGHTS_REVIEW');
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
    sourcePageUrl =
      'https://commons.wikimedia.org/wiki/' +
      encodeURIComponent(p.title.replace(/ /g, '_'));
  return {
    id: String(p.pageid),
    provider: 'WIKIMEDIA',
    title,
    thumbnailUrl: assetUrl(i.thumburl),
    sourcePageUrl,
    originalAssetUrl,
    creator,
    licenseId,
    licenseUrl,
    attributionText: `${title} — ${creator} — ${licenseId}. ${sourcePageUrl}`,
    retrievedAt: new Date().toISOString(),
    rightsStatus: blocked ? 'BLOCKED' : 'REVIEW_REQUIRED',
    restrictions,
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
      iiprop: 'url|mime|sha1|extmetadata',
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

import { mediaGatewayBase } from './media-url';

export interface MediaSettings {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl?: string;
  uploadSeconds: number;
  imageBytes: number;
  audioBytes: number;
}

export function mediaSettings(
  input: Record<string, unknown>,
): MediaSettings | undefined {
  if (
    input.MEDIA_STORAGE_PROVIDER === undefined ||
    input.MEDIA_STORAGE_PROVIDER === '' ||
    input.MEDIA_STORAGE_PROVIDER === 'disabled'
  )
    return undefined;
  if (input.MEDIA_STORAGE_PROVIDER !== 's3')
    throw new Error('MEDIA_STORAGE_PROVIDER must be disabled or s3');
  const text = (name: string): string => {
    const value = input[name];
    if (
      typeof value !== 'string' ||
      !value.trim() ||
      value.length > 2048 ||
      /\s/.test(value) ||
      Array.from(value).some((char) => char.charCodeAt(0) < 32)
    )
      throw new Error(`${name} is missing or invalid`);
    return value;
  };
  const https = (name: string): string => {
    const value = text(name);
    try {
      const url = new URL(value);
      if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        url.search ||
        url.hash
      )
        throw new Error();
      return value.replace(/\/$/, '');
    } catch {
      throw new Error(`${name} must be a credential-free HTTPS URL`);
    }
  };
  const bounded = (
    name: string,
    fallback: number,
    min: number,
    max: number,
  ) => {
    const raw = input[name] ?? String(fallback);
    if (
      typeof raw !== 'string' ||
      !/^\d+$/.test(raw) ||
      Number(raw) < min ||
      Number(raw) > max
    )
      throw new Error(`${name} is outside its supported range`);
    return Number(raw);
  };
  const bucket = text('MEDIA_STORAGE_BUCKET');
  if (
    !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket) ||
    bucket.includes('..')
  )
    throw new Error('MEDIA_STORAGE_BUCKET is invalid');
  const region = text('MEDIA_STORAGE_REGION');
  if (!/^[a-z0-9-]{1,64}$/.test(region))
    throw new Error('MEDIA_STORAGE_REGION is invalid');
  let publicBaseUrl: string | undefined;
  if (input.MEDIA_PUBLIC_BASE_URL !== undefined) {
    const normalized = mediaGatewayBase(
      text('MEDIA_PUBLIC_BASE_URL'),
      typeof input.NODE_ENV === 'string' ? input.NODE_ENV : 'development',
    );
    if (!normalized)
      throw new Error(
        'MEDIA_PUBLIC_BASE_URL must be an HTTPS API gateway ending /api/v1/media-assets; development also permits HTTP on localhost, 127.0.0.1 or [::1], without credentials, query or fragment',
      );
    publicBaseUrl = normalized;
  }
  return {
    endpoint: https('MEDIA_STORAGE_ENDPOINT'),
    region,
    bucket,
    accessKeyId: text('MEDIA_STORAGE_ACCESS_KEY_ID'),
    secretAccessKey: text('MEDIA_STORAGE_SECRET_ACCESS_KEY'),
    ...(publicBaseUrl ? { publicBaseUrl } : {}),
    uploadSeconds: bounded('MEDIA_UPLOAD_TTL_SECONDS', 300, 60, 900),
    imageBytes: bounded('MEDIA_MAX_IMAGE_BYTES', 5242880, 1024, 10485760),
    audioBytes: bounded('MEDIA_MAX_AUDIO_BYTES', 26214400, 1024, 52428800),
  };
}

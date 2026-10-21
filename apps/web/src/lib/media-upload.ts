import { ApiClientError, request } from './api-client';
import { record, arrayOf, isEmpty } from './contracts';
import { isAdminMedia } from './admin-types';
import type { AdminInput } from './admin-api';

export interface UploadLimits {
  imageBytes: number;
  audioBytes: number;
  imageTypes: string[];
  audioTypes: string[];
}
export interface UploadTicket {
  id: string;
  expiresAt: string;
  url: string;
  headers: Record<string, string>;
}
interface OutstandingUpload {
  id: string;
  expiresAt: string;
  cancelled: boolean;
}
const safeUrl = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.username && !u.password;
  } catch {
    return false;
  }
};
const isLimits = (v: unknown): v is UploadLimits =>
  record(v) &&
  Number.isSafeInteger(v.imageBytes) &&
  Number.isSafeInteger(v.audioBytes) &&
  Number(v.imageBytes) > 0 &&
  Number(v.audioBytes) > 0 &&
  arrayOf((t): t is string => typeof t === 'string')(v.imageTypes) &&
  arrayOf((t): t is string => typeof t === 'string')(v.audioTypes);
const isTicket = (v: unknown): v is UploadTicket =>
  record(v) &&
  typeof v.id === 'string' &&
  /^[A-Za-z0-9_-]{1,30}$/.test(v.id) &&
  typeof v.expiresAt === 'string' &&
  !Number.isNaN(Date.parse(v.expiresAt)) &&
  safeUrl(v.url) &&
  record(v.headers) &&
  Object.entries(v.headers).every(
    ([k, val]) =>
      ['content-type', 'x-amz-meta-sha256'].includes(k.toLowerCase()) &&
      typeof val === 'string',
  );
const isPreview = (v: unknown): v is { url: string } =>
  record(v) && safeUrl(v.url);
const isOutstanding = (v: unknown): v is OutstandingUpload =>
  record(v) &&
  typeof v.id === 'string' &&
  typeof v.expiresAt === 'string' &&
  typeof v.cancelled === 'boolean';
const base = '/admin/media-uploads';
const segment = (id: string) => {
  if (!/^[A-Za-z0-9_-]{1,30}$/.test(id))
    throw new Error('Invalid upload identifier');
  return id;
};
export const uploadApi = {
  limits: (token: string) => request(`${base}/limits`, isLimits, {}, token),
  create: (token: string, input: AdminInput) =>
    request(
      `${base}/intents`,
      isTicket,
      { method: 'POST', body: JSON.stringify(input) },
      token,
    ),
  finalize: (token: string, id: string) =>
    request(
      `${base}/intents/${segment(id)}/finalize`,
      isAdminMedia,
      { method: 'POST', body: '{}' },
      token,
    ),
  cancel: (token: string, id: string) =>
    request(
      `${base}/intents/${segment(id)}/cancel`,
      isEmpty,
      { method: 'POST', body: '{}' },
      token,
    ),
  outstanding: (token: string) =>
    request(`${base}/intents`, arrayOf(isOutstanding), {}, token),
  preview: (token: string, id: string) =>
    request(`${base}/${segment(id)}/preview`, isPreview, {}, token),
};
export async function fileChecksum(file: File): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}
export function putFile(
  ticket: UploadTicket,
  file: File,
  progress: (value: number) => void,
  signal: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const failed = (
      code = 'STORAGE_UPLOAD_FAILED',
      message = 'Không tải được tệp lên storage. Kiểm tra kết nối/CORS rồi thử lại.',
    ) => reject(new ApiClientError(xhr.status || 0, code, message));
    xhr.open('PUT', ticket.url);
    xhr.withCredentials = false;
    xhr.timeout = 120000;
    for (const [name, value] of Object.entries(ticket.headers))
      xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) progress(Math.round((e.loaded / e.total) * 100));
    };
    const abort = () => xhr.abort();
    signal.addEventListener('abort', abort, { once: true });
    xhr.onloadend = () => signal.removeEventListener('abort', abort);
    xhr.onerror = () =>
      failed(
        'STORAGE_UPLOAD_FAILED',
        'Không tải được tệp lên storage. Kiểm tra kết nối mạng hoặc cấu hình CORS của bucket Cloudflare R2 rồi thử lại.',
      );
    xhr.ontimeout = () =>
      failed(
        'STORAGE_UPLOAD_TIMEOUT',
        'Thời gian tải tệp lên storage đã hết hạn (timeout). Hãy kiểm tra tốc độ mạng và thử lại.',
      );
    xhr.onabort = () =>
      failed('STORAGE_UPLOAD_ABORTED', 'Yêu cầu tải tệp lên storage đã bị hủy.');
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : failed(
            'STORAGE_UPLOAD_FAILED',
            `Storage từ chối tải tệp (HTTP ${xhr.status}).`,
          );
    if (signal.aborted) {
      failed('STORAGE_UPLOAD_ABORTED', 'Yêu cầu tải tệp lên storage đã bị hủy.');
      return;
    }
    xhr.send(file);
  });
}

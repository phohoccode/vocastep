import { HttpException } from '@nestjs/common';

const messages = {
  STORAGE_NOT_CONFIGURED: 'Media storage is not configured.',
  STORAGE_PROVIDER_FAILURE: 'Media storage is temporarily unavailable.',
  UPLOAD_UNSUPPORTED_TYPE: 'Choose an allowed image or audio type.',
  UPLOAD_INVALID_AUDIO_CONTENT:
    'The M4A file is incomplete or its audio container is invalid.',
  UPLOAD_AUDIO_ONLY_REQUIRED:
    'Choose an M4A file with one audio track and no video or other tracks.',
  UPLOAD_UNSUPPORTED_AUDIO_CODEC:
    'Choose an unencrypted M4A file encoded as AAC-LC mono or stereo.',
  UPLOAD_SIZE_EXCEEDED: 'The file is empty or exceeds the allowed size.',
  UPLOAD_INVALID_INTENT: 'Upload intent is unavailable.',
  UPLOAD_EXPIRED:
    'Upload intent has expired. Cancel it and select the file again.',
  UPLOAD_MISSING_OBJECT: 'Upload has not reached storage. Retry the upload.',
  UPLOAD_METADATA_MISMATCH:
    'Stored file does not match the declared type, size or checksum.',
  UPLOAD_QUOTA_EXCEEDED:
    'Too many outstanding uploads. Cancel or finalize an earlier upload.',
  UPLOAD_CONFLICT: 'Upload state changed. Retry finalization or reload.',
} as const;
export type MediaErrorCode = keyof typeof messages;
export class MediaStorageException extends HttpException {
  constructor(
    readonly code: MediaErrorCode,
    status: number,
  ) {
    super(messages[code], status);
  }
}
export function mediaError(code: MediaErrorCode, status = 400): never {
  throw new MediaStorageException(code, status);
}

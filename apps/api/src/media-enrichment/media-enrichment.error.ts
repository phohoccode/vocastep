import { HttpException } from '@nestjs/common';

export class MediaEnrichmentException extends HttpException {
  constructor(
    readonly code: string,
    status = 400,
  ) {
    super('Media enrichment request could not be completed', status);
  }
}
export function enrichmentError(code: string, status = 400): never {
  throw new MediaEnrichmentException(code, status);
}

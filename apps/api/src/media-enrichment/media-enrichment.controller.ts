import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
  Header,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { isUUID } from 'class-validator';
import {
  AccessTokenGuard,
  AuthEnabledGuard,
  AuthOriginGuard,
  CurrentUser,
} from '../auth/auth.guards';
import { AdminGuard } from '../admin/admin.guard';
import { AdminErrors } from '../admin/admin.swagger';
import type { Identity } from '../auth/auth.repository';
import {
  ImageImportDto,
  ImageSearchDto,
  OperationIdDto,
  TtsEstimateDto,
  TtsGenerateDto,
} from './media-enrichment.dto';
import { MediaEnrichmentService } from './media-enrichment.service';
import { enrichmentError } from './media-enrichment.error';
const requestKey = (key: string | undefined) => {
  if (!key || !isUUID(key, '4')) enrichmentError('INVALID_IDEMPOTENCY_KEY');
  return key.toLowerCase();
};
@ApiTags('Admin media enrichment')
@ApiBearerAuth('accessToken')
@AdminErrors()
@UseGuards(AuthEnabledGuard, AccessTokenGuard, AdminGuard, AuthOriginGuard)
@Controller('admin/media-enrichment')
export class MediaEnrichmentController {
  constructor(private readonly service: MediaEnrichmentService) {}
  @Get('capabilities')
  @Header('Cache-Control', 'private, no-store')
  capabilities() {
    return this.service.capabilities();
  }
  @Get('images/search') @Header('Cache-Control', 'private, no-store') search(
    @CurrentUser() actor: Identity,
    @Query() input: ImageSearchDto,
  ) {
    return this.service.search(actor.id, input);
  }
  @Post('images/import')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(200)
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  importImage(
    @CurrentUser() actor: Identity,
    @Headers('idempotency-key') key: string | undefined,
    @Body() input: ImageImportDto,
  ) {
    return this.service.importImage(actor.id, requestKey(key), input);
  }
  @Get('tts/voices') @Header('Cache-Control', 'private, no-store') voices(
    @CurrentUser() actor: Identity,
  ) {
    return this.service.voices(actor.id);
  }
  @Post('tts/estimate')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(200)
  estimate(@CurrentUser() actor: Identity, @Body() input: TtsEstimateDto) {
    return this.service.estimate(actor.id, input);
  }
  @Post('tts/generate')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(200)
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  generate(
    @CurrentUser() actor: Identity,
    @Headers('idempotency-key') key: string | undefined,
    @Body() input: TtsGenerateDto,
  ) {
    return this.service.generate(actor.id, requestKey(key), input);
  }
  @Get('operations/:id')
  @Header('Cache-Control', 'private, no-store')
  operation(@CurrentUser() actor: Identity, @Param() params: OperationIdDto) {
    return this.service.operation(actor.id, params.id);
  }
  @Post('operations/:id/retry')
  @Header('Cache-Control', 'private, no-store')
  @HttpCode(200)
  retry(@CurrentUser() actor: Identity, @Param() params: OperationIdDto) {
    return this.service.retry(actor.id, params.id);
  }
}

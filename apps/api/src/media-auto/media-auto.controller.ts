import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { isUUID } from 'class-validator';
import { AdminGuard } from '../admin/admin.guard';
import { AdminErrors } from '../admin/admin.swagger';
import {
  AccessTokenGuard,
  AuthEnabledGuard,
  AuthOriginGuard,
  CurrentUser,
} from '../auth/auth.guards';
import type { Identity } from '../auth/auth.repository';
import { enrichmentError } from '../media-enrichment/media-enrichment.error';
import {
  AutoAttachDto,
  AutoEmptyDto,
  AutoItemParams,
  AutoItemsQuery,
  AutoRunParams,
  AutoStartDto,
  AutoTopicParams,
} from './media-auto.dto';
import { MediaAutoService } from './media-auto.service';
const requestKey = (key: string | undefined): string => {
  if (!key || !isUUID(key, '4')) enrichmentError('INVALID_IDEMPOTENCY_KEY');
  return key.toLowerCase();
};

@ApiTags('Admin topic auto media')
@ApiBearerAuth('accessToken')
@AdminErrors()
@UseGuards(AuthEnabledGuard, AccessTokenGuard, AdminGuard, AuthOriginGuard)
@Controller('admin')
export class MediaAutoController {
  constructor(private readonly service: MediaAutoService) {}
  @Get('topics/:topicId/media-auto/plan')
  @Header('Cache-Control', 'no-store, private')
  plan(@Param() p: AutoTopicParams, @Query() q: AutoItemsQuery) {
    return this.service.plan(p.topicId, q);
  }
  @Post('topics/:topicId/media-auto/runs')
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @HttpCode(200)
  @Header('Cache-Control', 'no-store, private')
  start(
    @CurrentUser() actor: Identity,
    @Param() p: AutoTopicParams,
    @Headers('idempotency-key') key: string | undefined,
    @Body() body: AutoStartDto,
  ) {
    return this.service.start(actor.id, p.topicId, requestKey(key), body);
  }
  @Get('media-auto/runs/:runId')
  @Header('Cache-Control', 'no-store, private')
  get(@CurrentUser() actor: Identity, @Param() p: AutoRunParams) {
    return this.service.summary(actor.id, p.runId);
  }
  @Get('media-auto/runs/:runId/items')
  @Header('Cache-Control', 'no-store, private')
  items(
    @CurrentUser() actor: Identity,
    @Param() p: AutoRunParams,
    @Query() q: AutoItemsQuery,
  ) {
    return this.service.items(actor.id, p.runId, q);
  }
  @Post('media-auto/runs/:runId/process')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store, private')
  process(
    @CurrentUser() actor: Identity,
    @Param() p: AutoRunParams,
    @Body() _body: AutoEmptyDto,
  ) {
    void _body;
    return this.service.process(actor.id, p.runId);
  }
  @Post('media-auto/runs/:runId/items/:itemId/retry')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store, private')
  retry(
    @CurrentUser() actor: Identity,
    @Param() p: AutoItemParams,
    @Body() _body: AutoEmptyDto,
  ) {
    void _body;
    return this.service.retry(actor.id, p.runId, p.itemId);
  }
  @Post('media-auto/runs/:runId/items/:itemId/attach')
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @HttpCode(200)
  @Header('Cache-Control', 'no-store, private')
  attach(
    @CurrentUser() actor: Identity,
    @Param() p: AutoItemParams,
    @Headers('idempotency-key') key: string | undefined,
    @Body() body: AutoAttachDto,
  ) {
    return this.service.attach(
      actor.id,
      p.runId,
      p.itemId,
      requestKey(key),
      body,
    );
  }
}

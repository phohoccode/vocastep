import {
  Body,
  Controller,
  Get,
  HttpCode,
  Header,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  AccessTokenGuard,
  AuthEnabledGuard,
  AuthOriginGuard,
  CurrentUser,
} from '../auth/auth.guards';
import type { Identity } from '../auth/auth.repository';
import { AdminGuard } from '../admin/admin.guard';
import { AdminIdDto } from '../admin/admin.dto';
import { AdminErrors } from '../admin/admin.swagger';
import { EnrichmentService } from './enrichment.service';
import {
  EnrichmentDecisionDto,
  EnrichmentLookupDto,
  EnrichmentLookupTargetDto,
} from './enrichment.dto';

@ApiTags('Admin enrichment')
@ApiBearerAuth('accessToken')
@AdminErrors()
@UseGuards(AuthEnabledGuard, AccessTokenGuard, AdminGuard, AuthOriginGuard)
@Controller('admin/enrichments')
export class EnrichmentController {
  constructor(private readonly service: EnrichmentService) {}
  @Get('capabilities') capabilities() {
    return this.service.capabilities();
  }
  @Get('target') @Header('Cache-Control', 'no-store, private') target(
    @CurrentUser() actor: Identity,
    @Query() dto: EnrichmentLookupTargetDto,
  ) {
    return this.service.target(actor.id, dto);
  }
  @Post('lookup') @HttpCode(200) async lookup(
    @CurrentUser() actor: Identity,
    @Body() dto: EnrichmentLookupDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const controller = new AbortController();
    response.setHeader('Cache-Control', 'no-store, private');
    response.setHeader('Pragma', 'no-cache');
    const abort = () => controller.abort();
    request.once('aborted', abort);
    response.once('close', abort);
    try {
      return await this.service.lookup(actor.id, dto, controller.signal);
    } finally {
      request.off('aborted', abort);
      response.off('close', abort);
    }
  }
  @Get(':id') @Header('Cache-Control', 'no-store, private') get(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
  ) {
    return this.service.get(actor.id, params.id);
  }
  @Post(':id/decide') @HttpCode(200) decide(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Body() dto: EnrichmentDecisionDto,
  ) {
    return this.service.decide(actor.id, params.id, dto);
  }
}

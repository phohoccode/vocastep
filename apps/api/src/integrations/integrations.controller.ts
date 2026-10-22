import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  AuthEnabledGuard,
  AccessTokenGuard,
  AuthOriginGuard,
} from '../auth/auth.guards';
import { AdminGuard } from '../admin/admin.guard';
import { AdminErrors, AdminResponse } from '../admin/admin.swagger';
import { IntegrationsService } from './integrations.service';
import { IntegrationStatusDto } from './integrations.dto';

@ApiTags('Admin integrations')
@ApiBearerAuth('accessToken')
@AdminErrors()
@UseGuards(AuthEnabledGuard, AccessTokenGuard, AdminGuard, AuthOriginGuard)
@Controller('admin/integrations')
export class IntegrationsController {
  constructor(private readonly service: IntegrationsService) {}
  @Get('status')
  @Header('Cache-Control', 'private, no-store')
  @AdminResponse(IntegrationStatusDto)
  status(): Promise<IntegrationStatusDto> {
    return this.service.status();
  }
}

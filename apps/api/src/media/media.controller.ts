import {
  Controller,
  Get,
  Param,
  Post,
  Body,
  UseGuards,
  HttpCode,
  Header,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
  ApiResponse,
  ApiHeader,
} from '@nestjs/swagger';
import { ErrorEnvelopeDto } from '../common/http/api-schema.dto';
import {
  AccessTokenGuard,
  AuthEnabledGuard,
  AuthOriginGuard,
  CurrentUser,
} from '../auth/auth.guards';
import type { Identity } from '../auth/auth.repository';
import { AdminGuard } from '../admin/admin.guard';
import { MediaService } from './media.service';
import {
  MediaLimitsDto,
  MediaPreviewDto,
  UploadIntentDto,
  UploadTicketDto,
  OutstandingUploadsResponseDto,
} from './media.dto';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AdminIdDto, EmptyActionDto } from '../admin/admin.dto';
import {
  AdminErrors,
  AdminResponse,
  AdminMediaDto,
} from '../admin/admin.swagger';

@ApiTags('Admin media storage')
@Throttle({ default: { limit: 30, ttl: 60000 } })
@ApiBearerAuth('accessToken')
@ApiHeader({
  name: 'Origin',
  required: false,
  description:
    'Required for writes; must equal WEB_ORIGIN. Cross-site Fetch Metadata is rejected.',
})
@AdminErrors()
@ApiResponse({
  status: 410,
  type: ErrorEnvelopeDto,
  description: 'UPLOAD_EXPIRED',
})
@ApiResponse({
  status: 413,
  type: ErrorEnvelopeDto,
  description: 'UPLOAD_SIZE_EXCEEDED',
})
@ApiResponse({
  status: 415,
  type: ErrorEnvelopeDto,
  description:
    'UPLOAD_UNSUPPORTED_TYPE, UPLOAD_AUDIO_ONLY_REQUIRED or UPLOAD_UNSUPPORTED_AUDIO_CODEC. M4A content/structure failures use 400 UPLOAD_INVALID_AUDIO_CONTENT; integrity/MIME failures retain UPLOAD_METADATA_MISMATCH.',
})
@ApiResponse({
  status: 429,
  type: ErrorEnvelopeDto,
  description: 'Rate limit or UPLOAD_QUOTA_EXCEEDED',
})
@UseGuards(
  AuthEnabledGuard,
  AccessTokenGuard,
  AdminGuard,
  AuthOriginGuard,
  ThrottlerGuard,
)
@Controller('admin/media-uploads')
export class MediaController {
  constructor(private readonly service: MediaService) {}
  @Get('limits')
  @ApiOperation({ summary: 'ADMIN: configured media upload limits.' })
  @AdminResponse(MediaLimitsDto)
  limits() {
    return this.service.limits();
  }
  @Post('intents')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'ADMIN: create an expiring signed PUT intent.' })
  @AdminResponse(UploadTicketDto, 201)
  create(@CurrentUser() actor: Identity, @Body() body: UploadIntentDto) {
    return this.service.create(actor.id, body);
  }
  @Post('intents/:id/finalize')
  @HttpCode(200)
  @ApiOperation({
    summary: 'ADMIN: verify and finalize an uploaded object as DRAFT.',
  })
  @AdminResponse(AdminMediaDto)
  finalize(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Body() body: EmptyActionDto,
  ) {
    void body;
    return this.service.finalize(actor.id, params.id);
  }
  @Post('intents/:id/cancel')
  @HttpCode(204)
  @ApiResponse({
    status: 204,
    description:
      'No body. Cancelled owned intent; exact-key cleanup completed.',
  })
  @ApiOperation({ summary: 'ADMIN: cancel and clean up one owned intent.' })
  cancel(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Body() body: EmptyActionDto,
  ) {
    void body;
    return this.service.cancel(actor.id, params.id);
  }
  @Get('intents')
  @Header('Cache-Control', 'no-store')
  @ApiResponse({ status: 200, type: OutstandingUploadsResponseDto })
  @ApiOperation({ summary: 'ADMIN: list own outstanding upload intents.' })
  outstanding(@CurrentUser() actor: Identity) {
    return this.service.outstanding(actor.id);
  }
  @Get(':id/preview')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'ADMIN: short-lived private preview URL.' })
  @AdminResponse(MediaPreviewDto)
  preview(@Param() params: AdminIdDto) {
    return this.service.preview(params.id);
  }
}

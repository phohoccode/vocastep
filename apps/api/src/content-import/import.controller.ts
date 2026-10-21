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
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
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
import { PaginationDto } from '../content/content.dto';
import {
  CommitImportDto,
  PreviewImportDto,
  RetryImportDto,
} from './import.dto';
import { ImportService } from './import.service';
import { invalid } from '../admin/content-errors';
import { isUUID } from 'class-validator';

const actionKey = (key: string | undefined) => {
  if (!key || !isUUID(key))
    invalid(
      'Idempotency-Key',
      'INVALID_IDEMPOTENCY_KEY',
      'A UUID Idempotency-Key header is required.',
    );
  return key.toLowerCase();
};

@ApiTags('Admin text imports')
@ApiBearerAuth('accessToken')
@ApiHeader({
  name: 'Origin',
  description: 'Trusted WEB_ORIGIN required on writes.',
})
@AdminErrors()
@UseGuards(AuthEnabledGuard, AccessTokenGuard, AdminGuard, AuthOriginGuard)
@Controller('admin/content-imports')
export class ImportController {
  constructor(private readonly service: ImportService) {}

  @Post('preview')
  @HttpCode(200)
  @ApiOperation({
    summary: 'ADMIN: bounded CSV/JSON preview without persistence.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Authoritative preview; row diagnostics are data, at most 50 rows.',
  })
  preview(@Body() body: PreviewImportDto) {
    return this.service.preview(body);
  }

  @Post()
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiOperation({
    summary:
      'ADMIN: save and validate an owner-scoped text batch; no domain writes.',
  })
  @ApiResponse({
    status: 201,
    description: 'Persisted batch and first 50 rows with server row IDs.',
  })
  create(
    @CurrentUser() actor: Identity,
    @Headers('idempotency-key') key: string | undefined,
    @Body() body: PreviewImportDto,
  ) {
    return this.service.create(actor.id, actionKey(key), body);
  }
  @Get(':id')
  @ApiOperation({ summary: 'ADMIN owner: read batch status and counters.' })
  @ApiResponse({
    status: 200,
    description: 'Batch summary, no raw source or candidates.',
  })
  get(@CurrentUser() actor: Identity, @Param() params: AdminIdDto) {
    return this.service.get(actor.id, params.id);
  }

  @Get(':id/rows')
  @ApiOperation({
    summary: 'ADMIN owner: paginate row candidates, diagnostics and results.',
  })
  @ApiResponse({
    status: 200,
    description: 'Rows plus standard pagination metadata; maximum 50.',
  })
  rows(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Query() query: PaginationDto,
  ) {
    return this.service.rows(actor.id, params.id, query);
  }
  @Post(':id/commit')
  @HttpCode(200)
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiOperation({
    summary:
      'ADMIN owner: freeze up to 100 explicit decisions and commit text as DRAFT.',
  })
  @ApiResponse({
    status: 200,
    description: 'Durable per-row results; inspect status for partial failure.',
  })
  commit(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Headers('idempotency-key') key: string | undefined,
    @Body() body: CommitImportDto,
  ) {
    return this.service.commit(actor.id, params.id, actionKey(key), body);
  }
  @Post(':id/retry')
  @HttpCode(200)
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiOperation({
    summary:
      'ADMIN owner: retry only transient failures; successful results are preserved.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Batch result after bounded retry; maximum three attempts per row.',
  })
  retry(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Headers('idempotency-key') key: string | undefined,
    @Body() body: RetryImportDto,
  ) {
    return this.service.retry(actor.id, params.id, actionKey(key), body);
  }
}

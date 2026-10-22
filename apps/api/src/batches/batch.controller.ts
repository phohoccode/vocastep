import {
  Body,
  Headers,
  HttpCode,
  Post,
  Controller,
  Get,
  Header,
  Param,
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
  AuthEnabledGuard,
  AccessTokenGuard,
  AuthOriginGuard,
  CurrentUser,
} from '../auth/auth.guards';
import type { Identity } from '../auth/auth.repository';
import { AdminGuard } from '../admin/admin.guard';
import { AdminErrors } from '../admin/admin.swagger';
import { BatchParamDto, BatchQueryDto } from './batch.dto';
import { BatchService } from './batch.service';
import { ImportService } from '../content-import/import.service';
import { CommitImportDto, RetryImportDto } from '../content-import/import.dto';
import { importActionKey } from '../content-import/import.action-key';
import { AdminIdDto } from '../admin/admin.dto';
import { strictImportOutcome } from './batch.error';

@ApiTags('Admin batch dashboard')
@ApiBearerAuth('accessToken')
@AdminErrors()
@UseGuards(AuthEnabledGuard, AccessTokenGuard, AdminGuard, AuthOriginGuard)
@Controller('admin/batches')
export class BatchController {
  constructor(
    private readonly service: BatchService,
    private readonly imports: ImportService,
  ) {}
  @Post('IMPORT/:id/commit')
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiResponse({
    status: 200,
    description:
      'Existing durable SUCCEEDED import action result; failed item outcome409.',
  })
  @HttpCode(200)
  @Header('Cache-Control', 'no-store, private')
  @ApiOperation({
    summary:
      'ADMIN owner: existing import commit/receipt; HTTP409 BATCH_ITEMS_FAILED if any rows fail.',
  })
  async commit(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Headers('idempotency-key') key: string | undefined,
    @Body() body: CommitImportDto,
  ) {
    return strictImportOutcome(
      await this.imports.commit(
        actor.id,
        params.id,
        importActionKey(key),
        body,
      ),
    );
  }
  @Post('IMPORT/:id/retry')
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiResponse({
    status: 200,
    description:
      'Existing durable SUCCEEDED retry result; failed item outcome409.',
  })
  @HttpCode(200)
  @Header('Cache-Control', 'no-store, private')
  @ApiOperation({
    summary:
      'ADMIN owner: existing import retry/receipt; HTTP409 BATCH_ITEMS_FAILED if failures remain.',
  })
  async retry(
    @CurrentUser() actor: Identity,
    @Param() params: AdminIdDto,
    @Headers('idempotency-key') key: string | undefined,
    @Body() body: RetryImportDto,
  ) {
    return strictImportOutcome(
      await this.imports.retry(actor.id, params.id, importActionKey(key), body),
    );
  }
  @Get()
  @ApiResponse({
    status: 200,
    description:
      'Success envelope: data BatchSummary[] and meta {page,limit,total,totalPages}; see Stage6 contract.',
  })
  @Header('Cache-Control', 'no-store, private')
  @ApiOperation({
    summary:
      'ADMIN owner: paginate existing import, enrichment and media ledgers; never calls providers.',
  })
  list(@CurrentUser() actor: Identity, @Query() query: BatchQueryDto) {
    return this.service.list(actor.id, query);
  }
  @Get(':type/:id')
  @ApiResponse({
    status: 200,
    description: 'Success envelope containing one owner-scoped BatchSummary.',
  })
  @Header('Cache-Control', 'no-store, private')
  @ApiOperation({
    summary:
      'ADMIN owner: read one persisted workflow summary and existing detail links.',
  })
  get(@CurrentUser() actor: Identity, @Param() params: BatchParamDto) {
    return this.service.get(actor.id, params);
  }
}

import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { ResponseMessage } from '../common/http/api-response';
import {
  HealthDataDto,
  SuccessEnvelopeDto,
} from '../common/http/api-schema.dto';
import { requestIdHeader } from '../config/swagger';

@ApiTags('system')
@Controller('health')
export class HealthController {
  @Get()
  @ResponseMessage('API is healthy')
  @ApiOperation({
    summary: 'Check API process liveness (not database readiness)',
  })
  @ApiOkResponse({
    description: 'API process is responding',
    headers: { 'X-Request-ID': requestIdHeader },
    schema: {
      allOf: [
        { $ref: getSchemaPath(SuccessEnvelopeDto) },
        {
          type: 'object',
          properties: { data: { $ref: getSchemaPath(HealthDataDto) } },
        },
      ],
    },
  })
  getHealth() {
    return { status: 'ok' } satisfies HealthDataDto;
  }
}

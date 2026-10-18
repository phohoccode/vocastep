import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class FieldValidationErrorDto {
  @ApiProperty({ example: 'name' }) field!: string;
  @ApiProperty({ type: [String], example: ['isString'] }) codes!: string[];
  @ApiProperty({ type: [String], example: ['Must be a string.'] })
  messages!: string[];
}

export class ErrorDetailDto {
  @ApiProperty({ example: 'VALIDATION_ERROR' }) code!: string;
  @ApiProperty({ type: [FieldValidationErrorDto] })
  details!: FieldValidationErrorDto[];
}

export class ErrorEnvelopeDto {
  @ApiProperty({ enum: [false] }) success!: false;
  @ApiProperty({ example: 'Request validation failed' }) message!: string;
  @ApiProperty({ type: ErrorDetailDto }) error!: ErrorDetailDto;
  @ApiProperty({ example: '84c2eb61-cc50-4559-9f00-cf1bd0845c5e' })
  requestId!: string;
}

export class SuccessEnvelopeDto {
  @ApiProperty({ enum: [true] }) success!: true;
  @ApiProperty({ example: 'Request completed successfully' }) message!: string;
  @ApiProperty({ type: Object, nullable: true }) data!: unknown;
  @ApiPropertyOptional({ type: Object, additionalProperties: true })
  meta?: Record<string, unknown>;
}

export class HealthDataDto {
  @ApiProperty({ enum: ['ok'] }) status!: 'ok';
}

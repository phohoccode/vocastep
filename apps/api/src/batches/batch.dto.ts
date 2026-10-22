import { Transform } from 'class-transformer';
import {
  IsIn,
  IsISO8601,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationDto } from '../content/content.dto';
import { AdminIdDto } from '../admin/admin.dto';

export const batchTypes = ['IMPORT', 'ENRICHMENT', 'MEDIA'] as const;
export type BatchType = (typeof batchTypes)[number];
export const batchStatuses = [
  'NEEDS_REVIEW',
  'PREVIEW_READY',
  'RUNNING',
  'SUCCEEDED',
  'PARTIAL_FAILED',
  'FAILED',
  'FETCHING',
  'CANDIDATES_AVAILABLE',
  'NO_MATCH',
  'ACCEPTED',
  'REJECTED',
  'UNKNOWN',
] as const;
const present = (_object: unknown, value: unknown) => value !== undefined;
export class BatchQueryDto extends PaginationDto {
  @ApiPropertyOptional({ enum: batchTypes })
  @ValidateIf(present)
  @IsIn(batchTypes)
  type?: BatchType;
  @ApiPropertyOptional({ enum: batchStatuses })
  @ValidateIf(present)
  @IsIn(batchStatuses)
  status?: string;
  @ApiPropertyOptional({ maxLength: 100 })
  @ValidateIf(present)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(100)
  search?: string;
  @ApiPropertyOptional({
    format: 'date-time',
    description: 'Inclusive UTC createdAt lower bound; include Z or offset.',
  })
  @ValidateIf(present)
  @IsISO8601({ strict: true })
  from?: string;
  @ApiPropertyOptional({
    format: 'date-time',
    description: 'Exclusive UTC createdAt upper bound; include Z or offset.',
  })
  @ValidateIf(present)
  @IsISO8601({ strict: true })
  to?: string;
  @ApiPropertyOptional({
    enum: ['createdAt', 'updatedAt'],
    default: 'createdAt',
  })
  @IsIn(['createdAt', 'updatedAt'])
  sort: 'createdAt' | 'updatedAt' = 'createdAt';
  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsIn(['asc', 'desc'])
  order: 'asc' | 'desc' = 'desc';
}
export class BatchParamDto extends AdminIdDto {
  @ApiProperty({ enum: batchTypes })
  @IsIn(batchTypes)
  type!: BatchType;
}

import { Type } from 'class-transformer';
import { PaginationDto } from '../content/content.dto';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  Equals,
  IsArray,
  IsIn,
  IsInt,
  IsObject,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AdminTopicCreateDto } from '../admin/admin.dto';

const present = (_object: unknown, value: unknown) => value !== undefined;
export class ImportInputDto {
  @ApiProperty({ enum: ['CSV', 'JSON'] })
  @IsIn(['CSV', 'JSON'])
  format!: 'CSV' | 'JSON';

  @ApiPropertyOptional()
  @ValidateIf(present)
  @IsString()
  csv?: string;

  // Rows remain unknown until the bounded parser emits field-level diagnostics.
  @ApiPropertyOptional({ type: 'array', items: { type: 'object' } })
  @ValidateIf(present)
  @IsArray()
  rows?: unknown[];
}
export class ImportTargetDto {
  @ApiPropertyOptional()
  @ValidateIf(present)
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  topicId?: string;

  @ApiPropertyOptional({ type: AdminTopicCreateDto })
  @ValidateIf(present)
  @IsObject()
  @ValidateNested()
  @Type(() => AdminTopicCreateDto)
  newTopic?: AdminTopicCreateDto;
}
export class SourceDeclarationDto {
  @ApiProperty({ enum: ['SELF_AUTHORED'] })
  @Equals('SELF_AUTHORED')
  kind!: 'SELF_AUTHORED';
  @ApiProperty()
  @IsString()
  @Matches(/\S/)
  @MaxLength(255)
  provider!: string;
  @ApiPropertyOptional()
  @ValidateIf(present)
  @IsString()
  @MaxLength(2000)
  attribution?: string;
}
export class PreviewImportDto {
  @ApiProperty({ enum: [1] })
  @Equals(1)
  schemaVersion!: 1;
  @ApiProperty({ type: ImportInputDto })
  @IsObject()
  @ValidateNested()
  @Type(() => ImportInputDto)
  input!: ImportInputDto;
  @ApiProperty({ type: ImportTargetDto })
  @IsObject()
  @ValidateNested()
  @Type(() => ImportTargetDto)
  target!: ImportTargetDto;
  @ApiProperty({ type: SourceDeclarationDto })
  @IsObject()
  @ValidateNested()
  @Type(() => SourceDeclarationDto)
  sourceDeclaration!: SourceDeclarationDto;
  @ApiProperty({ enum: ['REVIEW'] })
  @Equals('REVIEW')
  duplicatePolicy!: 'REVIEW';
}
export class ImportDecisionDto {
  @ApiProperty()
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  rowId!: string;
  @ApiProperty({ enum: ['CREATE', 'REUSE', 'SKIP'] })
  @IsIn(['CREATE', 'REUSE', 'SKIP'])
  action!: 'CREATE' | 'REUSE' | 'SKIP';
  @ApiPropertyOptional()
  @ValidateIf(present)
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  entryId?: string;
  @ApiPropertyOptional()
  @ValidateIf(present)
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  senseId?: string;
  @ApiPropertyOptional()
  @ValidateIf(present)
  @IsString()
  @MaxLength(255)
  reason?: string;
  @ApiPropertyOptional({ enum: [true] })
  @ValidateIf(present)
  @Equals(true)
  confirmSourceRights?: true;
  @ApiPropertyOptional({ enum: [true] })
  @ValidateIf(present)
  @Equals(true)
  confirmCefr?: true;
  @ApiPropertyOptional({ type: [String] })
  @ValidateIf(present)
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(8)
  @IsIn(
    [
      'headword',
      'meaningVi',
      'cefrLevel',
      'ipa',
      'partOfSpeech',
      'definitionEn',
      'exampleSentence',
      'exampleTranslationVi',
    ],
    { each: true },
  )
  confirmedFields?: string[];
}
export class CommitImportDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  expectedRevision!: number;
  @ApiProperty()
  @Matches(/^[a-f0-9]{64}$/)
  previewHash!: string;
  @ApiProperty({ type: [ImportDecisionDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique((decision: ImportDecisionDto) => decision.rowId)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ImportDecisionDto)
  decisions!: ImportDecisionDto[];
}
export class RetryImportDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  expectedRevision!: number;
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/, { each: true })
  rowIds!: string[];
}
export class ImportRowsQueryDto extends PaginationDto {
  @ApiPropertyOptional({
    enum: [
      'INVALID',
      'NEEDS_REVIEW',
      'READY',
      'SKIPPED',
      'QUEUED',
      'COMMITTED_DRAFT',
      'REUSED',
      'FAILED',
    ],
  })
  @ValidateIf(present)
  @IsIn([
    'INVALID',
    'NEEDS_REVIEW',
    'READY',
    'SKIPPED',
    'QUEUED',
    'COMMITTED_DRAFT',
    'REUSED',
    'FAILED',
  ])
  status?:
    | 'INVALID'
    | 'NEEDS_REVIEW'
    | 'READY'
    | 'SKIPPED'
    | 'QUEUED'
    | 'COMMITTED_DRAFT'
    | 'REUSED'
    | 'FAILED';
  @ApiPropertyOptional({
    enum: ['true', 'false'],
    description:
      'Filter stored retryable flag; attempts/status still enforced by retry.',
  })
  @ValidateIf(present)
  @IsIn(['true', 'false'])
  retryable?: 'true' | 'false';
}

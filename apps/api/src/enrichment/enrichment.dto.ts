import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsObject,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { fields, type EnrichmentField } from './enrichment.types';
const present = (_object: unknown, value: unknown) => value !== undefined;
export class EnrichmentTargetDto {
  @ApiProperty()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  topicId!: string;
  @ApiProperty()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  entryId!: string;
  @ApiPropertyOptional()
  @ValidateIf(present)
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  senseId?: string;
}
export class EnrichmentKeyDto {
  @ApiProperty({
    format: 'uuid',
    description: 'UUID v4 idempotency key, retained for retries.',
  })
  @IsUUID('4')
  key!: string;
}
export class EnrichmentLookupDto extends EnrichmentKeyDto {
  @ApiProperty({ type: EnrichmentTargetDto })
  @IsObject()
  @ValidateNested()
  @Type(() => EnrichmentTargetDto)
  target!: EnrichmentTargetDto;
  @ApiProperty({
    enum: [
      'SYNTHETIC',
      'FREE_DICTIONARY',
      'OXFORD',
      'MERRIAM_WEBSTER',
      'CAMBRIDGE',
      'EVP',
      'MANUAL',
    ],
  })
  @IsIn([
    'SYNTHETIC',
    'FREE_DICTIONARY',
    'OXFORD',
    'MERRIAM_WEBSTER',
    'CAMBRIDGE',
    'EVP',
    'MANUAL',
  ])
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  provider!: string;
}
export class FieldEditDto {
  @ApiProperty({ enum: fields })
  @IsIn(fields)
  field!: EnrichmentField;
  @ApiProperty({ maxLength: 500 })
  @IsString()
  @Matches(/\S/)
  @MaxLength(500)
  value!: string;
  @ApiProperty({ maxLength: 500 })
  @IsString()
  @Matches(/\S/)
  @MaxLength(500)
  evidence!: string;
}
export class EnrichmentDecisionDto extends EnrichmentKeyDto {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  expectedRevision!: number;
  @ApiProperty({ pattern: '^[a-f0-9]{64}$' })
  @Matches(/^[a-f0-9]{64}$/)
  expectedTargetHash!: string;
  @ApiProperty({ enum: ['ACCEPT', 'EDIT', 'REJECT'] })
  @IsIn(['ACCEPT', 'EDIT', 'REJECT'])
  action!: 'ACCEPT' | 'EDIT' | 'REJECT';
  @ApiPropertyOptional()
  @ValidateIf(present)
  @Matches(/^[A-Za-z0-9_-]{1,60}$/)
  candidateId?: string;
  @ApiPropertyOptional()
  @ValidateIf(present)
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  senseId?: string;
  @ApiProperty({ enum: fields, isArray: true, maxItems: 7 })
  @IsArray()
  @ArrayMaxSize(7)
  @ArrayUnique()
  @IsIn(fields, { each: true })
  fields!: EnrichmentField[];
  @ApiProperty({ enum: fields, isArray: true, maxItems: 7 })
  @IsArray()
  @ArrayMaxSize(7)
  @ArrayUnique()
  @IsIn(fields, { each: true })
  overwriteFields!: EnrichmentField[];
  @ApiPropertyOptional({ type: [FieldEditDto], maxItems: 7 })
  @ValidateIf(present)
  @IsArray()
  @ArrayMaxSize(7)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => FieldEditDto)
  edits?: FieldEditDto[];
  @ApiPropertyOptional({ enum: [true] })
  @ValidateIf(present)
  @IsIn([true])
  confirmSourceRights?: true;
  @ApiPropertyOptional({ enum: [true] })
  @ValidateIf(present)
  @IsIn([true])
  confirmCefr?: true;
  @ApiPropertyOptional({
    enum: [true],
    description:
      'Required for independent manual authoring; do not copy restricted provider content.',
  })
  @ValidateIf(present)
  @IsIn([true])
  confirmIndependentAuthoring?: true;
}

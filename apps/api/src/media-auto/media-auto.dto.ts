import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  Equals,
  IsArray,
  IsIn,
  IsInt,
  Matches,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { PaginationDto } from '../content/content.dto';
import { TtsGenerateDto } from '../media-enrichment/media-enrichment.dto';
import { OmitType } from '@nestjs/swagger';

const optional = (_: unknown, value: unknown) => value !== undefined;
export const AUTO_MODES = ['REUSE', 'IMAGE_SEARCH', 'TTS'] as const;
export type AutoMode = (typeof AUTO_MODES)[number];
export const ITEM_STATUSES = [
  'PENDING',
  'SUCCEEDED',
  'FAILED',
  'UNKNOWN',
  'SKIPPED',
  'ATTACHED',
] as const;
export class AutoTtsDto extends OmitType(TtsGenerateDto, [
  'entryId',
] as const) {}
export class AutoStartDto {
  @ApiProperty() @Matches(/^[a-f0-9]{64}$/) revision!: string;
  @ApiProperty({ enum: AUTO_MODES, isArray: true })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  @ArrayUnique()
  @IsIn(AUTO_MODES, { each: true })
  modes!: AutoMode[];
  @ApiPropertyOptional({ type: AutoTtsDto })
  @ValidateIf(optional)
  @ValidateNested()
  @Type(() => AutoTtsDto)
  tts?: AutoTtsDto;
  @ApiPropertyOptional({ minimum: 0, maximum: 1000000 })
  @ValidateIf(optional)
  @IsInt()
  @Min(0)
  @Max(1000000)
  maxReservedCharacters?: number;
}
export class AutoTopicParams {
  @ApiProperty() @Matches(/^[A-Za-z0-9_-]{1,30}$/) topicId!: string;
}
export class AutoRunParams {
  @ApiProperty() @Matches(/^[A-Za-z0-9_-]{1,30}$/) runId!: string;
}
export class AutoItemParams extends AutoRunParams {
  @ApiProperty() @Matches(/^[A-Za-z0-9_-]{1,30}$/) itemId!: string;
}
export class AutoItemsQuery extends PaginationDto {
  @ApiPropertyOptional({ enum: ITEM_STATUSES })
  @ValidateIf(optional)
  @IsIn(ITEM_STATUSES)
  status?: string;
}
export class AutoAttachDto {
  @ApiProperty() @Matches(/^[A-Za-z0-9_-]{1,30}$/) mediaAssetId!: string;
  @ApiProperty() @Matches(/^[a-f0-9]{64}$/) expectedRevision!: string;
  @ApiPropertyOptional()
  @ValidateIf(optional)
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  expectedExistingMediaId?: string;
}
export class AutoEmptyDto {
  // Gives class-validator a schema for {} with forbidUnknownValues enabled.
  // A JSON caller cannot supply an undefined value for this reserved property.
  @Equals(undefined)
  private readonly __empty?: never;
}

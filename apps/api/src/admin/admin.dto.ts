import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  Equals,
} from 'class-validator';
import {
  ApiProperty,
  ApiPropertyOptional,
  ApiHideProperty,
} from '@nestjs/swagger';
import {
  CefrLevel,
  ContentStatus,
  MediaStatus,
  MediaType,
  TopicStatus,
} from '../generated/prisma/enums';
import { PaginationDto } from '../content/content.dto';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const lowerSlug = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;
const idPattern = /^[A-Za-z0-9_-]{1,30}$/;

export class AdminIdDto {
  @ApiProperty({ pattern: '^[A-Za-z0-9_-]{1,30}$' })
  @IsString()
  @Matches(idPattern)
  id!: string;
}
export class AdminTopicQueryDto extends PaginationDto {
  @ApiPropertyOptional({ enum: TopicStatus })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsEnum(TopicStatus)
  status?: TopicStatus;
  @ApiPropertyOptional({ enum: CefrLevel })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsEnum(CefrLevel)
  level?: CefrLevel;
  @ApiPropertyOptional({ maxLength: 100 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;
}
export class AdminTopicCreateDto {
  @ApiProperty({ maxLength: 120, pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$' })
  @Transform(lowerSlug)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug!: string;
  @ApiProperty({ maxLength: 160 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title!: string;
  @ApiProperty({ maxLength: 500 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  description!: string;
  @ApiProperty({ enum: CefrLevel }) @IsEnum(CefrLevel) cefrLevel!: CefrLevel;
  @ApiPropertyOptional({ minimum: 0, maximum: 100000 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(100000)
  displayOrder?: number;
}
export class AdminTopicPatchDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @Matches(idPattern)
  coverMediaId?: string | null;
  @ApiPropertyOptional({
    maxLength: 120,
    pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
  })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(lowerSlug)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug?: string;
  @ApiPropertyOptional({ maxLength: 160 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title?: string;
  @ApiPropertyOptional({ maxLength: 500 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  description?: string;
  @ApiPropertyOptional({ enum: CefrLevel })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsEnum(CefrLevel)
  cefrLevel?: CefrLevel;
  @ApiPropertyOptional({ minimum: 0, maximum: 100000 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(100000)
  displayOrder?: number;
}
export class TopicVocabularyCreateDto {
  @ApiProperty({ pattern: '^[A-Za-z0-9_-]{1,30}$' })
  @IsString()
  @Matches(idPattern)
  vocabularySenseId!: string;
  @ApiProperty({ minimum: 0, maximum: 100000 })
  @IsInt()
  @Min(0)
  @Max(100000)
  displayOrder!: number;
  @ApiPropertyOptional({ maxLength: 255 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  note?: string;
}
export class TopicVocabularyPatchDto {
  @ApiPropertyOptional({ minimum: 0, maximum: 100000 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(100000)
  displayOrder?: number;
  @ApiPropertyOptional({ maxLength: 255 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  note?: string;
}
export class AdminEntryQueryDto extends PaginationDto {
  @ApiPropertyOptional({ maxLength: 100 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;
  @ApiPropertyOptional({ enum: ContentStatus })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsEnum(ContentStatus)
  status?: ContentStatus;
}
export class TopicSenseOptionsQueryDto extends PaginationDto {
  @ApiPropertyOptional({ maxLength: 100 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: [ContentStatus.DRAFT, ContentStatus.PUBLISHED] })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsIn([ContentStatus.DRAFT, ContentStatus.PUBLISHED])
  status?: 'DRAFT' | 'PUBLISHED';
}
export class AdminEntryCreateDto {
  @ApiProperty({ maxLength: 255 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  headword!: string;
  @ApiPropertyOptional({ maxLength: 120 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  ipa?: string;
}
export class AdminEntryPatchDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @Matches(idPattern)
  pronunciationAudioId?: string | null;
  @ApiPropertyOptional({ maxLength: 255 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  headword?: string;
  @ApiPropertyOptional({ maxLength: 120 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  ipa?: string;
}
export class AdminSenseCreateDto {
  @ApiProperty({ maxLength: 255 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  meaningVi!: string;
  @ApiProperty({ enum: CefrLevel }) @IsEnum(CefrLevel) cefrLevel!: CefrLevel;
  @ApiPropertyOptional({ maxLength: 500 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  definitionEn?: string;
  @ApiPropertyOptional({ maxLength: 60 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(60)
  partOfSpeech?: string;
  @ApiPropertyOptional({ maxLength: 500 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  exampleSentence?: string;
  @ApiPropertyOptional({ maxLength: 500 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  exampleTranslationVi?: string;
}
export class AdminSensePatchDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @Matches(idPattern)
  imageMediaId?: string | null;
  @ApiPropertyOptional({ maxLength: 255 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  meaningVi?: string;
  @ApiPropertyOptional({ enum: CefrLevel })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsEnum(CefrLevel)
  cefrLevel?: CefrLevel;
  @ApiPropertyOptional({ maxLength: 500 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  definitionEn?: string;
  @ApiPropertyOptional({ maxLength: 60 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(60)
  partOfSpeech?: string;
  @ApiPropertyOptional({ maxLength: 500 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  exampleSentence?: string;
  @ApiPropertyOptional({ maxLength: 500 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  exampleTranslationVi?: string;
}
export class AdminMediaQueryDto extends PaginationDto {
  @ApiPropertyOptional({
    maxLength: 100,
    description:
      'Trimmed literal search: ID prefix or altText/locale/accent/source/license/attribution substring. Type/status filters combine with AND.',
  })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: MediaType })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsEnum(MediaType)
  type?: MediaType;
  @ApiPropertyOptional({ enum: MediaStatus })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsEnum(MediaStatus)
  status?: MediaStatus;
}
export class AdminMediaCreateDto {
  @ApiProperty({ enum: MediaType }) @IsEnum(MediaType) type!: MediaType;
  @ApiPropertyOptional({ maxLength: 2048 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsUrl(
    { protocols: ['https'], require_protocol: true },
    { message: 'Must be a valid HTTPS URL.' },
  )
  @MaxLength(2048)
  publicUrl?: string;
  @ApiPropertyOptional({ maxLength: 512 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(512)
  storageKey?: string;
  @ApiPropertyOptional({ maxLength: 120 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  mimeType?: string;
  @ApiPropertyOptional({ maxLength: 255 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  altText?: string;
  @ApiPropertyOptional({ maxLength: 20 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  locale?: string;
  @ApiPropertyOptional({ maxLength: 60 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(60)
  accent?: string;
  @ApiPropertyOptional({ maxLength: 255 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  source?: string;
  @ApiPropertyOptional({ maxLength: 500 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  attribution?: string;
  @ApiPropertyOptional({ maxLength: 120 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  license?: string;
}
export class AdminMediaPatchDto {
  @ApiPropertyOptional({ maxLength: 2048 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2048)
  publicUrl?: string;
  @ApiPropertyOptional({ maxLength: 512 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(512)
  storageKey?: string;
  @ApiPropertyOptional({ maxLength: 120 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  mimeType?: string;
  @ApiPropertyOptional({ maxLength: 255 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  altText?: string;
  @ApiPropertyOptional({ maxLength: 20 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  locale?: string;
  @ApiPropertyOptional({ maxLength: 60 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(60)
  accent?: string;
  @ApiPropertyOptional({ maxLength: 255 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  source?: string;
  @ApiPropertyOptional({ maxLength: 500 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  attribution?: string;
  @ApiPropertyOptional({ maxLength: 120 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  license?: string;
}
export class TopicAssociationParamsDto {
  @ApiProperty() @IsString() @Matches(idPattern) topicId!: string;
  @ApiProperty({
    description:
      'Sense ID is association identity within the route topic (composite key).',
  })
  @IsString()
  @Matches(idPattern)
  associationId!: string;
}
export class TopicParamDto {
  @ApiProperty() @IsString() @Matches(idPattern) topicId!: string;
}
export class EntryParamDto {
  @ApiProperty() @IsString() @Matches(idPattern) entryId!: string;
}
export class EmptyActionDto {
  // Validation metadata makes {} a known DTO under forbidUnknownValues.
  // No JSON value can equal undefined, so this sentinel cannot carry input.
  @ApiHideProperty()
  @Equals(undefined)
  declare readonly actionFields?: never;
}
export class MediaRejectDto {
  @ApiProperty({ minLength: 1, maxLength: 500 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;
}

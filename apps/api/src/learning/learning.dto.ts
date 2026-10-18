import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsArray,
  IsEnum,
  IsInt,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
  ValidateIf,
} from 'class-validator';
import {
  ApiHideProperty,
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import { CefrLevel, LearningActivityType } from '../generated/prisma/enums';

export class CreateLearningSessionDto {
  @ApiProperty({ maxLength: 120, pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$' })
  @IsString()
  @MaxLength(120)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  topicSlug!: string;

  @ApiPropertyOptional({
    enum: CefrLevel,
    description:
      'Local learning target only; must match topic, not an assessment.',
  })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsEnum(CefrLevel)
  targetLevel?: CefrLevel;
}

export class StartActivityParamsDto {
  @ApiProperty({ maxLength: 30 })
  @IsString()
  @MaxLength(30)
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  sessionId!: string;
  @ApiProperty({ enum: LearningActivityType })
  @IsEnum(LearningActivityType)
  activityType!: LearningActivityType;
}

export class SessionIdParamsDto {
  @ApiProperty({ maxLength: 30 })
  @IsString()
  @MaxLength(30)
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  sessionId!: string;
}

export class AttemptIdParamsDto {
  @ApiProperty({ maxLength: 30 })
  @IsString()
  @MaxLength(30)
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  attemptId!: string;
}

export class AnswerInputDto {
  @ApiProperty({ maxLength: 30 })
  @IsString()
  @MaxLength(30)
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  questionId!: string;

  @ApiProperty({
    minLength: 1,
    maxLength: 500,
    description:
      'Opaque option ID for matching; whole word/phrase for text activities. No scoring fields.',
  })
  @IsString()
  @MaxLength(500)
  @Matches(/\S/)
  response!: string;

  @ApiProperty({
    minimum: 1,
    maximum: 5,
    description:
      'Optimistic next response number. A repeated/stale response conflicts; no overwrite.',
  })
  @IsInt()
  @Min(1)
  @Max(5)
  responseNumber!: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 3600000 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(3600000)
  responseTimeMs?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 100 })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(100)
  audioReplayCount?: number;
}

export class RecordAnswersDto {
  @ApiProperty({ type: [AnswerInputDto], minItems: 1, maxItems: 20 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => AnswerInputDto)
  answers!: AnswerInputDto[];
}

/** Validates no-input POST actions through the existing whitelist pipe. */
export class EmptyLearningActionDto {
  @ApiHideProperty()
  @Equals(undefined)
  declare readonly actionFields?: never;
}

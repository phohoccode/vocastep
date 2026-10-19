import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { AssignmentStatus, CefrLevel } from '../generated/prisma/enums';
import { PaginationDto } from '../content/content.dto';

const optional = (_: unknown, value: unknown) => value !== undefined;
const nullable = (_: unknown, value: unknown) =>
  value !== undefined && value !== null;
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
export class CreateAssignmentDto {
  @ApiProperty({ maxLength: 160 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title!: string;
  @ApiPropertyOptional({ maxLength: 2000, nullable: true })
  @ValidateIf(nullable)
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  instructions?: string | null;
  @ApiProperty({ maxLength: 30 })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  topicId!: string;
  @ApiProperty({ enum: CefrLevel })
  @IsEnum(CefrLevel)
  targetCefrLevel!: CefrLevel;
  @ApiPropertyOptional({
    type: String,
    format: 'date-time',
    nullable: true,
    description:
      'UTC ISO timestamp ending Z, strictly future on create/edit/publish.',
  })
  @ValidateIf(nullable)
  @IsDateString({ strict: true })
  @Matches(/T.*Z$/)
  dueAt?: string | null;
  @ApiPropertyOptional({ minimum: 1, maximum: 5, default: 1 })
  @ValidateIf(optional)
  @IsInt()
  @Min(1)
  @Max(5)
  maxRuns?: number;
  @ApiPropertyOptional({ minimum: 0, maximum: 100, nullable: true })
  @ValidateIf(nullable)
  @IsInt()
  @Min(0)
  @Max(100)
  passPercent?: number | null;
  @ApiPropertyOptional({ type: [String], maxItems: 50, default: [] })
  @ValidateIf(optional)
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(/^[A-Za-z0-9_-]{1,30}$/, { each: true })
  classroomIds?: string[];
  @ApiPropertyOptional({
    type: [String],
    maxItems: 100,
    default: [],
    description:
      'Explicit targets; must be active students in at least one active owned classroom at validation time.',
  })
  @ValidateIf(optional)
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(/^[A-Za-z0-9_-]{1,30}$/, { each: true })
  studentIds?: string[];
}
export class UpdateAssignmentDto extends PartialType(CreateAssignmentDto, {
  skipNullProperties: false,
}) {}
export class AssignmentIdDto {
  @ApiProperty({ maxLength: 30 })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  assignmentId!: string;
}
export class AssignmentQueryDto extends PaginationDto {
  @ApiPropertyOptional({ enum: AssignmentStatus })
  @ValidateIf(optional)
  @IsEnum(AssignmentStatus)
  status?: AssignmentStatus;
  @ApiPropertyOptional()
  @ValidateIf(optional)
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  classroomId?: string;
  @ApiPropertyOptional()
  @ValidateIf(optional)
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  topicId?: string;
  @ApiPropertyOptional({ maxLength: 100 })
  @ValidateIf(optional)
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;
}
export class StartAssignmentDto {
  @ApiPropertyOptional({
    default: false,
    description:
      'Explicit full-run retry after a terminal run; active runs always resume.',
  })
  @ValidateIf(optional)
  @IsBoolean()
  retry?: boolean;
}

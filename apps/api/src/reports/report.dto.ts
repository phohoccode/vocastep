import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsString,
  Matches,
  ValidateIf,
} from 'class-validator';
import { CefrLevel } from '../generated/prisma/enums';
import { PaginationDto } from '../content/content.dto';
import { ClassroomIdDto } from '../classrooms/classroom.dto';
import { invalid } from '../admin/content-errors';

const datePattern =
  /^(?:[1-9]\d{3}-\d{2}-\d{2}|[1-9]\d{3}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)$/;
export class ReportPeriodDto {
  @ApiPropertyOptional({
    description:
      'Inclusive UTC ISO timestamp or YYYY-MM-DD. Default is a 30-day window.',
  })
  @ValidateIf((_, v: unknown) => v !== undefined)
  @IsDateString({ strict: true })
  @Matches(datePattern)
  from?: string;
  @ApiPropertyOptional({
    description:
      'Exclusive UTC timestamp; a date-only value includes that whole UTC day.',
  })
  @ValidateIf((_, v: unknown) => v !== undefined)
  @IsDateString({ strict: true })
  @Matches(datePattern)
  to?: string;
}
export class ReportOverviewQueryDto extends ReportPeriodDto {
  @ApiPropertyOptional({ maxLength: 30 })
  @ValidateIf((_, v: unknown) => v !== undefined)
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  classroomId?: string;
}
export class ReportPageDto extends PaginationDto {
  @ApiPropertyOptional({
    description: 'Inclusive UTC timestamp or date, maximum window 366 days.',
  })
  @ValidateIf((_, v: unknown) => v !== undefined)
  @IsDateString({ strict: true })
  @Matches(datePattern)
  from?: string;
  @ApiPropertyOptional({
    description: 'Exclusive timestamp, or inclusive whole UTC date.',
  })
  @ValidateIf((_, v: unknown) => v !== undefined)
  @IsDateString({ strict: true })
  @Matches(datePattern)
  to?: string;
}
export class ReportLearningQueryDto extends ReportPageDto {
  @ApiPropertyOptional({ enum: CefrLevel })
  @ValidateIf((_, v: unknown) => v !== undefined)
  @IsEnum(CefrLevel)
  level?: CefrLevel;
  @ApiPropertyOptional({ maxLength: 30 })
  @ValidateIf((_, v: unknown) => v !== undefined)
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  topicId?: string;
}
export class ReportStudentParamsDto extends ClassroomIdDto {
  @ApiProperty({ maxLength: 30 })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  studentId!: string;
}
export interface ReportWindow {
  from: Date;
  to: Date;
  asOf: Date;
}
export function reportWindow(
  q: ReportPeriodDto,
  now = new Date(),
): ReportWindow {
  const days = 86400000;
  const parse = (v: string, end = false) =>
    new Date(v.length === 10 ? `${v}T00:00:00.000Z` : v).getTime() +
    (end && v.length === 10 ? days : 0);
  let from = q.from === undefined ? undefined : parse(q.from);
  let to = q.to === undefined ? undefined : parse(q.to, true);
  if (from === undefined && to === undefined) to = now.getTime();
  from ??= to! - 30 * days;
  to ??= from + 30 * days;
  if (
    !Number.isFinite(from) ||
    !Number.isFinite(to) ||
    from >= to ||
    to - from > 366 * days
  ) {
    invalid(
      'period',
      'invalidRange',
      'Use an increasing UTC range of at most 366 days.',
    );
  }
  return { from: new Date(from), to: new Date(to), asOf: now };
}

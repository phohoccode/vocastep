import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  AttendanceSessionStatus,
  AttendanceStatus,
} from '../generated/prisma/enums';
import { PaginationDto } from '../content/content.dto';
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
export class CreateAttendanceDto {
  @ApiProperty({ maxLength: 160 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title!: string;
  @ApiProperty({
    format: 'date-time',
    description:
      'UTC ISO timestamp ending Z, maximum millisecond precision; past or future allowed.',
  })
  @IsDateString({ strict: true })
  @Matches(/^[1-9]\d{3}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/)
  startsAt!: string;
}
export class AttendanceIdDto {
  @ApiProperty({ maxLength: 30 })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  sessionId!: string;
}
export class AttendanceStudentIdDto extends AttendanceIdDto {
  @ApiProperty({ maxLength: 30 })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/)
  studentId!: string;
}
export class MarkAttendanceDto {
  @ApiProperty({ enum: AttendanceStatus })
  @IsEnum(AttendanceStatus)
  status!: AttendanceStatus;
  @ApiPropertyOptional({
    maxLength: 500,
    nullable: true,
    description:
      'Visible to the student. Omission preserves the current note; null clears it.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined && value !== null)
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string | null;
}
export class AttendanceQueryDto extends PaginationDto {
  @ApiPropertyOptional({ enum: AttendanceSessionStatus })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsEnum(AttendanceSessionStatus)
  status?: AttendanceSessionStatus;
}

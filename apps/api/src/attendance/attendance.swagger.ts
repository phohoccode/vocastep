import { applyDecorators, type Type } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiProperty,
  ApiResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import {
  AttendanceSessionStatus,
  AttendanceStatus,
} from '../generated/prisma/enums';
import { PaginationMetaDto } from '../content/content.swagger';
import { requestIdHeader } from '../config/swagger';
export class AttendanceClassDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}
export class AttendanceSessionDto {
  @ApiProperty() id!: string;
  @ApiProperty() classroomId!: string;
  @ApiProperty() createdById!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ format: 'date-time' }) startsAt!: string;
  @ApiProperty({ enum: AttendanceSessionStatus }) status!: string;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  closedAt!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}
export class AttendanceListDto extends AttendanceSessionDto {
  @ApiProperty({ type: AttendanceClassDto }) classroom!: AttendanceClassDto;
}
export class AttendanceRecordDto {
  @ApiProperty() sessionId!: string;
  @ApiProperty() studentId!: string;
  @ApiProperty({ enum: AttendanceStatus }) status!: string;
  @ApiProperty({ type: String, nullable: true }) note!: string | null;
  @ApiProperty() markedById!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}
class AttendanceStudentDto {
  @ApiProperty() id!: string;
  @ApiProperty() displayName!: string;
}
class AttendanceRosterItemDto {
  @ApiProperty({ type: AttendanceStudentDto }) student!: AttendanceStudentDto;
  @ApiProperty({
    type: AttendanceRecordDto,
    nullable: true,
    description: 'null means UNMARKED, never ABSENT.',
  })
  record!: AttendanceRecordDto | null;
}
class AttendanceRosterDto {
  @ApiProperty({ type: [AttendanceRosterItemDto] })
  items!: AttendanceRosterItemDto[];
  @ApiProperty({ type: PaginationMetaDto }) meta!: PaginationMetaDto;
}
class AttendanceSummaryDto {
  @ApiProperty() total!: number;
  @ApiProperty() unmarked!: number;
  @ApiProperty() present!: number;
  @ApiProperty() absent!: number;
  @ApiProperty() late!: number;
  @ApiProperty() excused!: number;
}
export class AttendanceDetailDto {
  @ApiProperty({ type: AttendanceSessionDto }) session!: AttendanceSessionDto;
  @ApiProperty({ type: AttendanceSummaryDto }) summary!: AttendanceSummaryDto;
  @ApiProperty({ type: AttendanceRosterDto }) roster!: AttendanceRosterDto;
}
class AttendanceHistorySessionDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ format: 'date-time' }) startsAt!: string;
  @ApiProperty({ enum: AttendanceSessionStatus }) status!: string;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  closedAt!: string | null;
  @ApiProperty({ type: AttendanceClassDto }) classroom!: AttendanceClassDto;
}
export class AttendanceHistoryDto {
  @ApiProperty({ enum: AttendanceStatus }) status!: string;
  @ApiProperty({ type: String, nullable: true }) note!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
  @ApiProperty({ type: AttendanceHistorySessionDto })
  session!: AttendanceHistorySessionDto;
}
export function AttendanceResponse(
  model: Type<unknown>,
  list = false,
  status = 200,
) {
  return applyDecorators(
    ApiExtraModels(model, PaginationMetaDto),
    ApiResponse({
      status,
      description:
        'Attendance envelope; see ATTENDANCE_API.md. Detail summary/roster are live membership views.',
      headers: {
        'X-Request-ID': requestIdHeader,
        'Cache-Control': { schema: { type: 'string', enum: ['no-store'] } },
      },
      schema: {
        type: 'object',
        required: ['success', 'message', 'data', ...(list ? ['meta'] : [])],
        properties: {
          success: { type: 'boolean', enum: [true] },
          message: { type: 'string' },
          data: list
            ? { type: 'array', items: { $ref: getSchemaPath(model) } }
            : { $ref: getSchemaPath(model) },
          ...(list ? { meta: { $ref: getSchemaPath(PaginationMetaDto) } } : {}),
        },
      },
    }),
  );
}

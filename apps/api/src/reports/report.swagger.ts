import { applyDecorators, type Type } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiOkResponse,
  ApiProperty,
  ApiResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { ErrorEnvelopeDto } from '../common/http/api-schema.dto';
import { PaginationMetaDto } from '../content/content.swagger';
import { requestIdHeader } from '../config/swagger';
import { CefrLevel, LearningActivityType } from '../generated/prisma/enums';

class ReportPeriodViewDto {
  @ApiProperty({ format: 'date-time' }) from!: string;
  @ApiProperty({ format: 'date-time' }) toExclusive!: string;
  @ApiProperty({ format: 'date-time' }) asOf!: string;
  @ApiProperty({ enum: ['UTC'] }) timezone!: string;
}
class ReportAssignmentMetricsDto {
  @ApiProperty({ enum: ['AVAILABLE'] }) availability!: string;
  @ApiProperty() recipients!: number;
  @ApiProperty() completed!: number;
  @ApiProperty() overdue!: number;
  @ApiProperty() scoredRecipients!: number;
  @ApiProperty({ type: Number, nullable: true }) completionPercent!:
    number | null;
  @ApiProperty({ type: Number, nullable: true }) averageBestPercent!:
    number | null;
}
class ReportAttendanceMetricsDto {
  @ApiProperty({ enum: ['AVAILABLE'] }) availability!: string;
  @ApiProperty() opportunities!: number;
  @ApiProperty() present!: number;
  @ApiProperty() late!: number;
  @ApiProperty() absent!: number;
  @ApiProperty() excused!: number;
  @ApiProperty() unmarked!: number;
  @ApiProperty({ type: Number, nullable: true }) attendancePercent!:
    number | null;
}
class ReportAttendanceSummaryDto extends ReportAttendanceMetricsDto {
  @ApiProperty() sessions!: number;
}
class ReportLearningMetricsDto {
  @ApiProperty({ enum: ['AVAILABLE'] }) availability!: string;
  @ApiProperty() startedRuns!: number;
  @ApiProperty() completedRuns!: number;
  @ApiProperty() scoredRuns!: number;
  @ApiProperty({ type: Number, nullable: true }) totalScore!: number | null;
  @ApiProperty({ type: Number, nullable: true }) maxScore!: number | null;
  @ApiProperty({ type: Number, nullable: true }) accuracyPercent!:
    number | null;
}
class ReportUnavailableDto {
  @ApiProperty({ enum: ['UNAVAILABLE'] }) availability!: string;
  @ApiProperty({ enum: ['SELF_STUDY_NOT_CLASS_ATTRIBUTABLE'] }) reason!: string;
}
export class ReportSummaryDto {
  @ApiProperty({ type: ReportPeriodViewDto }) period!: ReportPeriodViewDto;
  @ApiProperty() classroomCount!: number;
  @ApiProperty() learnerCount!: number;
  @ApiProperty({ type: ReportAssignmentMetricsDto })
  assignments!: ReportAssignmentMetricsDto;
  @ApiProperty({ type: ReportAttendanceSummaryDto })
  attendance!: ReportAttendanceSummaryDto;
  @ApiProperty({ type: ReportLearningMetricsDto })
  learning!: ReportLearningMetricsDto;
  @ApiProperty({ type: ReportUnavailableDto }) selfStudy!: ReportUnavailableDto;
}
class ReportStudentIdentityDto {
  @ApiProperty() id!: string;
  @ApiProperty() displayName!: string;
}
export class ReportStudentDto {
  @ApiProperty({ type: ReportStudentIdentityDto })
  student!: ReportStudentIdentityDto;
  @ApiProperty({ type: ReportPeriodViewDto }) period!: ReportPeriodViewDto;
  @ApiProperty({ type: ReportAssignmentMetricsDto })
  assignments!: ReportAssignmentMetricsDto;
  @ApiProperty({ type: ReportAttendanceMetricsDto })
  attendance!: ReportAttendanceMetricsDto;
  @ApiProperty({ type: ReportLearningMetricsDto })
  learning!: ReportLearningMetricsDto;
}
class ReportAssignmentIdentityDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ enum: ['PUBLISHED', 'ARCHIVED'] }) status!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) dueAt!:
    string | null;
  @ApiProperty({ format: 'date-time' }) publishedAt!: string;
}
export class ReportAssignmentDto extends ReportAssignmentMetricsDto {
  @ApiProperty({ type: ReportAssignmentIdentityDto })
  assignment!: ReportAssignmentIdentityDto;
  @ApiProperty({ type: ReportPeriodViewDto }) period!: ReportPeriodViewDto;
}
class ReportMeetingIdentityDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ enum: ['OPEN', 'CLOSED'] }) status!: string;
  @ApiProperty({ format: 'date-time' }) startsAt!: string;
}
export class ReportAttendanceDto extends ReportAttendanceMetricsDto {
  @ApiProperty({ type: ReportMeetingIdentityDto })
  session!: ReportMeetingIdentityDto;
  @ApiProperty({ type: ReportPeriodViewDto }) period!: ReportPeriodViewDto;
}
class ReportTopicIdentityDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
}
export class ReportLearningDto {
  @ApiProperty({ type: ReportTopicIdentityDto }) topic!: ReportTopicIdentityDto;
  @ApiProperty({ enum: CefrLevel }) level!: string;
  @ApiProperty({ enum: LearningActivityType }) activityType!: string;
  @ApiProperty({ type: ReportPeriodViewDto }) period!: ReportPeriodViewDto;
  @ApiProperty() completedAttempts!: number;
  @ApiProperty() scoredAttempts!: number;
  @ApiProperty({ type: Number, nullable: true }) totalScore!: number | null;
  @ApiProperty({ type: Number, nullable: true }) maxScore!: number | null;
  @ApiProperty({ type: Number, nullable: true }) accuracyPercent!:
    number | null;
}
export function ReportResponse(model: Type<unknown>, array = false) {
  return applyDecorators(
    ApiExtraModels(model, PaginationMetaDto, ErrorEnvelopeDto),
    ApiOkResponse({
      description:
        'Private TEACHER report. UTC cohort and current-roster rules are documented in TEACHER_REPORTS_API.md.',
      headers: {
        'X-Request-ID': requestIdHeader,
        'Cache-Control': { schema: { type: 'string', example: 'no-store' } },
      },
      schema: {
        type: 'object',
        required: ['success', 'message', 'data', ...(array ? ['meta'] : [])],
        properties: {
          success: { type: 'boolean', enum: [true] },
          message: { type: 'string' },
          data: array
            ? { type: 'array', items: { $ref: getSchemaPath(model) } }
            : { $ref: getSchemaPath(model) },
          ...(array
            ? { meta: { $ref: getSchemaPath(PaginationMetaDto) } }
            : {}),
        },
      },
    }),
    ...[400, 401, 403, 404, 500, 503].map((status) =>
      ApiResponse({
        status,
        description:
          'Standard sanitized error envelope; foreign class/member is 404.',
        headers: { 'X-Request-ID': requestIdHeader },
        schema: { $ref: getSchemaPath(ErrorEnvelopeDto) },
      }),
    ),
  );
}

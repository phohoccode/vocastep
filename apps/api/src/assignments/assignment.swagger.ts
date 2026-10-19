import { applyDecorators } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiProperty,
  ApiResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { AssignmentStatus, CefrLevel } from '../generated/prisma/enums';
import { PaginationMetaDto } from '../content/content.swagger';
import { requestIdHeader } from '../config/swagger';

export class AssignmentTopicDto {
  @ApiProperty() id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ enum: CefrLevel }) cefrLevel!: string;
}
export class AssignmentProgressDto {
  @ApiProperty({ enum: ['AVAILABLE', 'IN_PROGRESS', 'COMPLETED'] })
  state!: string;
  @ApiProperty() isOverdue!: boolean;
  @ApiProperty() runsStarted!: number;
  @ApiProperty() completedRuns!: number;
  @ApiProperty() mayStart!: boolean;
  @ApiProperty() mayRetry!: boolean;
  @ApiProperty({ type: Number, nullable: true }) bestScore!: number | null;
  @ApiProperty({ type: Number, nullable: true }) maxScore!: number | null;
  @ApiProperty({ type: Number, nullable: true }) percent!: number | null;
  @ApiProperty({ type: Boolean, nullable: true }) passed!: boolean | null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  completedAt!: string | null;
}
class AssignmentClassTargetDto {
  @ApiProperty() classroomId!: string;
  @ApiProperty({
    type: 'object',
    properties: {
      id: { type: 'string' },
      name: { type: 'string' },
      status: { type: 'string', enum: ['ACTIVE', 'ARCHIVED'] },
    },
  })
  classroom!: object;
}
class AssignmentStudentTargetDto {
  @ApiProperty() studentId!: string;
  @ApiProperty({
    type: 'object',
    properties: { id: { type: 'string' }, displayName: { type: 'string' } },
  })
  student!: object;
}
export class LearnerAssignmentDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, nullable: true }) instructions!: string | null;
  @ApiProperty({ type: AssignmentTopicDto }) topic!: AssignmentTopicDto;
  @ApiProperty({ enum: CefrLevel }) targetCefrLevel!: string;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' }) dueAt!:
    string | null;
  @ApiProperty({ minimum: 1, maximum: 5 }) maxRuns!: number;
  @ApiProperty({ type: Number, nullable: true }) passPercent!: number | null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  publishedAt!: string | null;
  @ApiProperty({ type: AssignmentProgressDto })
  progress!: AssignmentProgressDto;
  @ApiProperty({ type: String, nullable: true }) latestSessionId!:
    string | null;
}
export class TeacherAssignmentDto {
  @ApiProperty() id!: string;
  @ApiProperty() teacherId!: string;
  @ApiProperty() topicId!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: String, nullable: true }) instructions!: string | null;
  @ApiProperty({ type: AssignmentTopicDto }) topic!: AssignmentTopicDto;
  @ApiProperty({ enum: CefrLevel }) targetCefrLevel!: string;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' }) dueAt!:
    string | null;
  @ApiProperty() maxRuns!: number;
  @ApiProperty({ type: Number, nullable: true }) passPercent!: number | null;
  @ApiProperty({ enum: AssignmentStatus }) status!: string;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  publishedAt!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  archivedAt!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
  @ApiProperty({ type: [AssignmentClassTargetDto] })
  classroomTargets!: AssignmentClassTargetDto[];
  @ApiProperty({ type: [AssignmentStudentTargetDto] })
  studentTargets!: AssignmentStudentTargetDto[];
}
export class AssignmentResultDto {
  @ApiProperty({
    type: 'object',
    properties: { id: { type: 'string' }, displayName: { type: 'string' } },
  })
  student!: object;
  @ApiProperty({ type: AssignmentProgressDto })
  progress!: AssignmentProgressDto;
}
export function AssignmentResponse(
  model:
    | typeof TeacherAssignmentDto
    | typeof LearnerAssignmentDto
    | typeof AssignmentResultDto,
  list = false,
  status = 200,
) {
  return applyDecorators(
    ApiExtraModels(model, PaginationMetaDto),
    ApiResponse({
      status,
      description: 'Assignment envelope; see ASSIGNMENTS_API.md and ADR 0002.',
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

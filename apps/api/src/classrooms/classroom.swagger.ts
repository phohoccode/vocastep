import { applyDecorators } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiProperty,
  ApiResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import {
  CefrLevel,
  ClassroomStatus,
  ClassroomMembershipStatus,
} from '../generated/prisma/enums';
import { PaginationMetaDto } from '../content/content.swagger';
import { requestIdHeader } from '../config/swagger';

export class ClassroomViewDto {
  @ApiProperty() id!: string;
  @ApiProperty() teacherId!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ enum: CefrLevel, nullable: true }) targetCefrLevel!:
    string | null;
  @ApiProperty({ enum: ClassroomStatus }) status!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  archivedAt!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}
class ClassroomCountsDto {
  @ApiProperty() memberships!: number;
}
export class TeacherClassroomViewDto extends ClassroomViewDto {
  @ApiProperty() joinCodeEnabled!: boolean;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  joinCodeExpiresAt!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  joinCodeRotatedAt!: string | null;
  @ApiProperty({ type: ClassroomCountsDto }) _count!: ClassroomCountsDto;
}
export class MembershipViewDto {
  @ApiProperty() id!: string;
  @ApiProperty() classroomId!: string;
  @ApiProperty() studentId!: string;
  @ApiProperty({ enum: ClassroomMembershipStatus }) status!: string;
  @ApiProperty({ format: 'date-time' }) joinedAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  removedAt!: string | null;
}
class RosterStudentDto {
  @ApiProperty() id!: string;
  @ApiProperty() displayName!: string;
}
export class RosterViewDto extends MembershipViewDto {
  @ApiProperty({ type: RosterStudentDto }) student!: RosterStudentDto;
}
export class StudentClassroomViewDto extends MembershipViewDto {
  @ApiProperty({ type: ClassroomViewDto }) classroom!: ClassroomViewDto;
}
export class JoinCodeViewDto {
  @ApiProperty() classroomId!: string;
  @ApiProperty({
    description:
      'One-time delivery of 128-bit code. Never retained by API in plaintext.',
  })
  code!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
}
export function ClassroomResponse(
  model:
    typeof ClassroomViewDto | typeof MembershipViewDto | typeof JoinCodeViewDto,
  list = false,
  status = 200,
) {
  return applyDecorators(
    ApiExtraModels(model, PaginationMetaDto),
    ApiResponse({
      status,
      description: 'Private classroom envelope; see CLASSROOM_API.md.',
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

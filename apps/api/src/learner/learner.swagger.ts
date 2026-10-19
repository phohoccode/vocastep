import { applyDecorators } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiOkResponse,
  ApiProperty,
  getSchemaPath,
} from '@nestjs/swagger';
import { CefrLevelDto, PaginationMetaDto } from '../content/content.swagger';
import { requestIdHeader } from '../config/swagger';

export class LearnerMetricsDto {
  @ApiProperty() hasActivity!: boolean;
  @ApiProperty() startedSessions!: number;
  @ApiProperty() activeSessions!: number;
  @ApiProperty() completedSessions!: number;
  @ApiProperty() abandonedSessions!: number;
  @ApiProperty() completedActivities!: number;
  @ApiProperty() startedTopics!: number;
  @ApiProperty() completedTopics!: number;
  @ApiProperty() scoredCompletedSessions!: number;
  @ApiProperty({ type: Number, nullable: true }) topicCompletionPercent!:
    number | null;
  @ApiProperty({ type: Number, nullable: true }) totalScore!: number | null;
  @ApiProperty({ type: Number, nullable: true }) maxScore!: number | null;
  @ApiProperty({ type: Number, nullable: true }) accuracyPercent!:
    number | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  lastActivityAt!: string | null;
}
export class LearnerTopicDto {
  @ApiProperty() id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: CefrLevelDto }) level!: CefrLevelDto;
}
export class LearnerSessionDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ['ACTIVE', 'COMPLETED', 'ABANDONED'] }) status!: string;
  @ApiProperty({ type: LearnerTopicDto }) topic!: LearnerTopicDto;
  @ApiProperty({ format: 'date-time' }) startedAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  completedAt!: string | null;
  @ApiProperty({ format: 'date-time' }) lastActivityAt!: string;
  @ApiProperty() completedActivities!: number;
  @ApiProperty({ type: Number, nullable: true }) totalScore!: number | null;
  @ApiProperty({ type: Number, nullable: true }) maxScore!: number | null;
  @ApiProperty({ type: Number, nullable: true }) accuracyPercent!:
    number | null;
}
export class LearnerDashboardDto {
  @ApiProperty({ type: LearnerMetricsDto }) summary!: LearnerMetricsDto;
  @ApiProperty({ type: [LearnerSessionDto] })
  recentSessions!: LearnerSessionDto[];
}
export class LearnerLevelProgressDto extends LearnerMetricsDto {
  @ApiProperty({ type: CefrLevelDto }) level!: CefrLevelDto;
}
export class LearnerTopicProgressDto extends LearnerMetricsDto {
  @ApiProperty({ type: LearnerTopicDto }) topic!: LearnerTopicDto;
}
export class LearnerProgressDto {
  @ApiProperty({ type: [LearnerLevelProgressDto] })
  levels!: LearnerLevelProgressDto[];
  @ApiProperty({ type: [LearnerTopicProgressDto] })
  topics!: LearnerTopicProgressDto[];
}
export class LearnerReviewWordDto {
  @ApiProperty() senseId!: string;
  @ApiProperty() entryId!: string;
  @ApiProperty() headword!: string;
  @ApiProperty() meaningVi!: string;
  @ApiProperty({ type: CefrLevelDto }) level!: CefrLevelDto;
  @ApiProperty() incorrectFirstAnswers!: number;
  @ApiProperty({ format: 'date-time' }) lastIncorrectAt!: string;
  @ApiProperty({ type: [LearnerTopicDto] }) topics!: LearnerTopicDto[];
}

export function LearnerResponse(
  kind: 'dashboard' | 'sessions' | 'progress' | 'review',
) {
  const model = {
    dashboard: LearnerDashboardDto,
    sessions: LearnerSessionDto,
    progress: LearnerProgressDto,
    review: LearnerReviewWordDto,
  }[kind];
  const array = kind === 'sessions' || kind === 'review';
  const paginated = kind !== 'dashboard';
  return applyDecorators(
    ApiExtraModels(model, PaginationMetaDto),
    ApiOkResponse({
      description:
        'Private STUDENT success envelope. See LEARNER_PROGRESS_API.md for metric definitions.',
      headers: {
        'X-Request-ID': requestIdHeader,
        'Cache-Control': { schema: { type: 'string', enum: ['no-store'] } },
      },
      schema: {
        type: 'object',
        required: [
          'success',
          'message',
          'data',
          ...(paginated ? ['meta'] : []),
        ],
        properties: {
          success: { type: 'boolean', enum: [true] },
          message: { type: 'string' },
          data: array
            ? { type: 'array', items: { $ref: getSchemaPath(model) } }
            : { $ref: getSchemaPath(model) },
          ...(paginated
            ? { meta: { $ref: getSchemaPath(PaginationMetaDto) } }
            : {}),
        },
      },
    }),
  );
}

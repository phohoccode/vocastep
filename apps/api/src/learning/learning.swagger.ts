import { applyDecorators, Header } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiProperty,
  ApiPropertyOptional,
  ApiResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { ErrorEnvelopeDto } from '../common/http/api-schema.dto';
import { requestIdHeader } from '../config/swagger';
import {
  LEARNING_READINESS_MESSAGES,
  type LearningReadinessReason,
} from './learning-readiness.error';
import {
  CefrLevel,
  LearningActivityType,
  LearningAttemptStatus,
  LearningSessionStatus,
} from '../generated/prisma/enums';

class GameAudioDto {
  @ApiProperty() url!: string;
}
class GameImageDto extends GameAudioDto {
  @ApiProperty() altText!: string;
}
class GameOptionDto {
  @ApiProperty() id!: string;
  @ApiPropertyOptional() word?: string;
  @ApiPropertyOptional({ type: GameImageDto }) image?: GameImageDto;
}
class GamePromptDto {
  @ApiPropertyOptional() word?: string;
  @ApiPropertyOptional({ type: GameAudioDto }) audio?: GameAudioDto;
  @ApiPropertyOptional({ type: GameImageDto }) image?: GameImageDto;
  @ApiPropertyOptional({ type: [GameOptionDto] }) options?: GameOptionDto[];
  @ApiPropertyOptional() mask?: string;
  @ApiPropertyOptional({ enum: ['WHOLE_WORD'] }) answerMode?: string;
}
class SavedResponseDto {
  @ApiProperty() responseNumber!: number;
  @ApiProperty() response!: string;
  @ApiProperty({ format: 'date-time' }) submittedAt!: string;
}
class ReviewResponseDto extends SavedResponseDto {
  @ApiProperty() isCorrect!: boolean;
}
class GameQuestionDto {
  @ApiProperty() id!: string;
  @ApiProperty() ordinal!: number;
  @ApiProperty({ type: GamePromptDto }) prompt!: GamePromptDto;
  @ApiProperty({ type: [SavedResponseDto] }) responses!: SavedResponseDto[];
}
class ReviewQuestionDto {
  @ApiProperty() questionId!: string;
  @ApiProperty() headword!: string;
  @ApiProperty() meaningVi!: string;
  @ApiProperty({ type: [ReviewResponseDto] }) responses!: ReviewResponseDto[];
  @ApiProperty() firstTryCorrect!: boolean;
  @ApiProperty() finalCorrect!: boolean;
}
class AttemptSummaryDto {
  @ApiProperty() id!: string;
  @ApiProperty() attemptNumber!: number;
  @ApiProperty({ enum: LearningAttemptStatus }) status!: LearningAttemptStatus;
  @ApiProperty({ type: Number, nullable: true }) score!: number | null;
  @ApiProperty({ type: Number, nullable: true }) maxScore!: number | null;
  @ApiProperty({ type: Number, nullable: true }) correctCount!: number | null;
  @ApiProperty({ type: Number, nullable: true }) questionCount!: number | null;
}
export class LearningAttemptDto extends AttemptSummaryDto {
  @ApiProperty() sessionId!: string;
  @ApiProperty({ enum: LearningActivityType })
  activityType!: LearningActivityType;
  @ApiProperty() sequenceOrder!: number;
  @ApiProperty({ format: 'date-time' }) startedAt!: string;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  completedAt!: string | null;
  @ApiProperty({ type: Number, nullable: true }) durationMs!: number | null;
  @ApiProperty({ type: [GameQuestionDto] }) questions!: GameQuestionDto[];
  @ApiProperty({ type: [ReviewQuestionDto] }) review!: ReviewQuestionDto[];
}
class SessionTopicDto {
  @ApiProperty() slug!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ enum: CefrLevel }) level!: CefrLevel;
}
class SessionActivityDto {
  @ApiProperty({ enum: LearningActivityType })
  activityType!: LearningActivityType;
  @ApiProperty() sequenceOrder!: number;
  @ApiProperty() completed!: boolean;
  @ApiProperty() available!: boolean;
  @ApiProperty({ type: String, nullable: true }) inProgressAttemptId!:
    string | null;
  @ApiProperty({ type: [AttemptSummaryDto] }) attempts!: AttemptSummaryDto[];
}
export class LearningSessionDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: LearningSessionStatus }) status!: LearningSessionStatus;
  @ApiProperty({ type: SessionTopicDto }) topic!: SessionTopicDto;
  @ApiProperty({ format: 'date-time' }) startedAt!: string;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  completedAt!: string | null;
  @ApiProperty() completedActivities!: number;
  @ApiProperty({ type: Number, nullable: true }) totalScore!: number | null;
  @ApiProperty({ type: [SessionActivityDto] })
  activities!: SessionActivityDto[];
}
class AcceptedResponseDto {
  @ApiProperty() questionId!: string;
  @ApiProperty() responseNumber!: number;
}
export class LearningReceiptDto {
  @ApiProperty() attemptId!: string;
  @ApiProperty({ type: [AcceptedResponseDto] })
  accepted!: AcceptedResponseDto[];
}

class LearningReadinessDto {
  @ApiProperty() topicSlug!: string;
  @ApiProperty({ enum: CefrLevel }) level!: string;
  @ApiProperty() learningReady!: boolean;
  @ApiProperty({
    isArray: true,
    enum: Object.keys(LEARNING_READINESS_MESSAGES),
  })
  reasonCodes!: LearningReadinessReason[];
  @ApiProperty({ format: 'date-time' }) checkedAt!: string;
}
export function LearningResponse(
  kind: 'session' | 'attempt' | 'receipt' | 'readiness',
) {
  const model =
    kind === 'session'
      ? LearningSessionDto
      : kind === 'attempt'
        ? LearningAttemptDto
        : kind === 'receipt'
          ? LearningReceiptDto
          : LearningReadinessDto;
  return applyDecorators(
    Header('Cache-Control', 'no-store'),
    ApiExtraModels(model, ErrorEnvelopeDto),
    ...[400, 401, 403, 404, 409, 422, 503].map((status) =>
      ApiResponse({
        status,
        description:
          'Safe error envelope; foreign private resources return404; stale operations409; checked unusable content422 LEARNING_TOPIC_NOT_READY with learner-safe detail codes.',
        type: ErrorEnvelopeDto,
        headers: { 'X-Request-ID': requestIdHeader },
      }),
    ),
    ApiResponse({
      status: 200,
      description:
        'Authenticated STUDENT response. Hidden answer keys are not projected before completion.',
      headers: { 'X-Request-ID': requestIdHeader },
      schema: {
        type: 'object',
        required: ['success', 'message', 'data'],
        properties: {
          success: { type: 'boolean', enum: [true] },
          message: { type: 'string' },
          data: { $ref: getSchemaPath(model) },
        },
      },
    }),
  );
}

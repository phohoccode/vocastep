import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthEnabledGuard,
  AccessTokenGuard,
  AuthOriginGuard,
  CurrentUser,
} from '../auth/auth.guards';
import type { Identity } from '../auth/auth.repository';
import { LearnerGuard } from './learner.guard';
import { LearningService } from './learning.service';
import {
  AttemptIdParamsDto,
  CreateLearningSessionDto,
  EmptyLearningActionDto,
  RecordAnswersDto,
  SessionIdParamsDto,
  StartActivityParamsDto,
} from './learning.dto';
import { LearningResponse } from './learning.swagger';
import { ResponseMessage } from '../common/http/api-response';
import { TopicSlugDto } from '../content/content.dto';

@ApiTags('Learning')
@ApiBearerAuth('accessToken')
@UseGuards(AuthEnabledGuard, AccessTokenGuard, LearnerGuard, AuthOriginGuard)
@Controller('learning')
export class LearningController {
  constructor(private readonly learning: LearningService) {}

  @Get('topics/:slug/readiness')
  @ResponseMessage('Learning readiness checked')
  @ApiOperation({
    summary:
      'STUDENT: read-only readiness for an effective published topic. Session creation revalidates independently.',
  })
  @LearningResponse('readiness')
  readiness(
    @Param() params: TopicSlugDto,
    @Query() query: EmptyLearningActionDto,
  ) {
    void query;
    return this.learning.readiness(params.slug);
  }

  @Post('sessions')
  @HttpCode(200)
  @ResponseMessage('Learning session ready')
  @ApiOperation({
    summary:
      'STUDENT: create or resume one active session for a published topic.',
  })
  @LearningResponse('session')
  create(
    @CurrentUser() user: Identity,
    @Body() body: CreateLearningSessionDto,
  ) {
    return this.learning.create(user.id, body);
  }

  @Get('sessions/:sessionId')
  @ResponseMessage('Learning session retrieved')
  @LearningResponse('session')
  session(@CurrentUser() user: Identity, @Param() params: SessionIdParamsDto) {
    return this.learning.session(user.id, params.sessionId);
  }

  @Post('sessions/:sessionId/activities/:activityType/attempts')
  @HttpCode(200)
  @ResponseMessage('Activity attempt ready')
  @ApiOperation({
    summary:
      'Start/resume eligible activity; completed activity starts a distinct retry. Empty JSON body.',
  })
  @LearningResponse('attempt')
  start(
    @CurrentUser() user: Identity,
    @Param() params: StartActivityParamsDto,
    @Body() _body: EmptyLearningActionDto,
  ) {
    void _body;
    return this.learning.start(user.id, params.sessionId, params.activityType);
  }

  @Get('attempts/:attemptId')
  @ResponseMessage('Activity attempt retrieved')
  @LearningResponse('attempt')
  attempt(@CurrentUser() user: Identity, @Param() params: AttemptIdParamsDto) {
    return this.learning.attempt(user.id, params.attemptId);
  }

  @Post('attempts/:attemptId/answers')
  @HttpCode(200)
  @ResponseMessage('Responses recorded')
  @LearningResponse('receipt')
  answers(
    @CurrentUser() user: Identity,
    @Param() params: AttemptIdParamsDto,
    @Body() body: RecordAnswersDto,
  ) {
    return this.learning.answers(user.id, params.attemptId, body.answers);
  }

  @Post('attempts/:attemptId/submit')
  @HttpCode(200)
  @ResponseMessage('Activity attempt completed')
  @LearningResponse('attempt')
  submit(
    @CurrentUser() user: Identity,
    @Param() params: AttemptIdParamsDto,
    @Body() _body: EmptyLearningActionDto,
  ) {
    void _body;
    return this.learning.submit(user.id, params.attemptId);
  }

  @Post('sessions/:sessionId/abandon')
  @HttpCode(200)
  @ResponseMessage('Learning session closed')
  @ApiOperation({
    summary:
      'Recover from stale content: abandon active session, retaining all history. Completed sessions only cancel an unfinished retry.',
  })
  @LearningResponse('session')
  abandon(
    @CurrentUser() user: Identity,
    @Param() params: SessionIdParamsDto,
    @Body() _body: EmptyLearningActionDto,
  ) {
    void _body;
    return this.learning.abandon(user.id, params.sessionId);
  }
}

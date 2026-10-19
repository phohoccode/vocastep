import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AccessTokenGuard,
  AuthEnabledGuard,
  CurrentUser,
} from '../auth/auth.guards';
import type { Identity } from '../auth/auth.repository';
import { LearnerGuard } from '../learning/learner.guard';
import { ResponseMessage } from '../common/http/api-response';
import { PaginationDto } from '../content/content.dto';
import {
  LearnerDashboardQueryDto,
  LearnerProgressQueryDto,
} from './learner.dto';
import { LearnerService } from './learner.service';
import { LearnerResponse } from './learner.swagger';

@ApiTags('Learner progress')
@ApiBearerAuth('accessToken')
@UseGuards(AuthEnabledGuard, AccessTokenGuard, LearnerGuard)
@Controller('learner')
export class LearnerController {
  constructor(private readonly learner: LearnerService) {}

  @Get('dashboard')
  @Header('Cache-Control', 'no-store')
  @ResponseMessage('Learner dashboard retrieved')
  @ApiOperation({
    summary:
      'STUDENT: own persisted summary and five most recently active visible runs.',
  })
  @LearnerResponse('dashboard')
  dashboard(
    @CurrentUser() user: Identity,
    @Query() _query: LearnerDashboardQueryDto,
  ) {
    void _query;
    return this.learner.dashboard(user.id);
  }

  @Get('sessions')
  @Header('Cache-Control', 'no-store')
  @ResponseMessage('Learner sessions retrieved')
  @ApiOperation({
    summary: 'STUDENT: own history ordered by lastActivityAt DESC, id DESC.',
  })
  @LearnerResponse('sessions')
  sessions(@CurrentUser() user: Identity, @Query() query: PaginationDto) {
    return this.learner.sessions(user.id, query);
  }

  @Get('progress')
  @Header('Cache-Control', 'no-store')
  @ResponseMessage('Learner progress retrieved')
  @ApiOperation({
    summary:
      'STUDENT: CEFR summaries and paginated started topic/target-level groups.',
  })
  @LearnerResponse('progress')
  progress(
    @CurrentUser() user: Identity,
    @Query() query: LearnerProgressQueryDto,
  ) {
    return this.learner.progress(user.id, query);
  }

  @Get('review-words')
  @Header('Cache-Control', 'no-store')
  @ResponseMessage('Learner review words retrieved')
  @ApiOperation({
    summary:
      'STUDENT: distinct published senses missed on first responses of first completed attempts.',
  })
  @LearnerResponse('review')
  review(@CurrentUser() user: Identity, @Query() query: PaginationDto) {
    return this.learner.reviewWords(user.id, query);
  }
}

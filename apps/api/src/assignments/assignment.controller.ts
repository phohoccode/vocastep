import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  AuthEnabledGuard,
  AccessTokenGuard,
  AuthOriginGuard,
  CurrentUser,
} from '../auth/auth.guards';
import type { Identity } from '../auth/auth.repository';
import { TeacherGuard } from '../classrooms/teacher.guard';
import { LearnerGuard } from '../learning/learner.guard';
import { EmptyClassroomDto } from '../classrooms/classroom.dto';
import { PaginationDto } from '../content/content.dto';
import { LearningResponse } from '../learning/learning.swagger';
import {
  AssignmentIdDto,
  AssignmentQueryDto,
  CreateAssignmentDto,
  StartAssignmentDto,
  UpdateAssignmentDto,
} from './assignment.dto';
import { AssignmentService } from './assignment.service';
import {
  AssignmentResponse,
  AssignmentResultDto,
  LearnerAssignmentDto,
  TeacherAssignmentDto,
} from './assignment.swagger';

@ApiTags('Teacher assignments')
@ApiBearerAuth('accessToken')
@ApiHeader({
  name: 'Origin',
  required: false,
  description:
    'All writes require trusted WEB_ORIGIN; cross-site Fetch Metadata forbidden.',
})
@UseGuards(AuthEnabledGuard, AccessTokenGuard, TeacherGuard, AuthOriginGuard)
@Controller('teacher/assignments')
export class TeacherAssignmentController {
  constructor(private readonly assignments: AssignmentService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  @AssignmentResponse(TeacherAssignmentDto, true)
  list(@CurrentUser() user: Identity, @Query() q: AssignmentQueryDto) {
    return this.assignments.list(user.id, q);
  }
  @Post()
  @Header('Cache-Control', 'no-store')
  @AssignmentResponse(TeacherAssignmentDto, false, 201)
  create(@CurrentUser() user: Identity, @Body() body: CreateAssignmentDto) {
    return this.assignments.create(user.id, body);
  }
  @Get(':assignmentId')
  @Header('Cache-Control', 'no-store')
  @AssignmentResponse(TeacherAssignmentDto)
  detail(
    @CurrentUser() user: Identity,
    @Param() p: AssignmentIdDto,
    @Query() _query: EmptyClassroomDto,
  ) {
    void _query;
    return this.assignments.detail(user.id, p.assignmentId);
  }
  @Patch(':assignmentId')
  @Header('Cache-Control', 'no-store')
  @AssignmentResponse(TeacherAssignmentDto)
  update(
    @CurrentUser() user: Identity,
    @Param() p: AssignmentIdDto,
    @Body() body: UpdateAssignmentDto,
  ) {
    return this.assignments.update(user.id, p.assignmentId, body);
  }
  @Post(':assignmentId/publish')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @AssignmentResponse(TeacherAssignmentDto)
  publish(
    @CurrentUser() user: Identity,
    @Param() p: AssignmentIdDto,
    @Body() _body: EmptyClassroomDto,
  ) {
    void _body;
    return this.assignments.publish(user.id, p.assignmentId);
  }
  @Post(':assignmentId/archive')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @AssignmentResponse(TeacherAssignmentDto)
  archive(
    @CurrentUser() user: Identity,
    @Param() p: AssignmentIdDto,
    @Body() _body: EmptyClassroomDto,
  ) {
    void _body;
    return this.assignments.archive(user.id, p.assignmentId);
  }
  @Get(':assignmentId/results')
  @Header('Cache-Control', 'no-store')
  @AssignmentResponse(AssignmentResultDto, true)
  results(
    @CurrentUser() user: Identity,
    @Param() p: AssignmentIdDto,
    @Query() q: PaginationDto,
  ) {
    return this.assignments.results(user.id, p.assignmentId, q);
  }
}
@ApiTags('Learner assignments')
@ApiBearerAuth('accessToken')
@UseGuards(AuthEnabledGuard, AccessTokenGuard, LearnerGuard, AuthOriginGuard)
@Controller('learner/assignments')
export class LearnerAssignmentController {
  constructor(private readonly assignments: AssignmentService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  @AssignmentResponse(LearnerAssignmentDto, true)
  list(@CurrentUser() user: Identity, @Query() q: PaginationDto) {
    return this.assignments.learnerList(user.id, q);
  }
  @Get(':assignmentId')
  @Header('Cache-Control', 'no-store')
  @AssignmentResponse(LearnerAssignmentDto)
  detail(
    @CurrentUser() user: Identity,
    @Param() p: AssignmentIdDto,
    @Query() _query: EmptyClassroomDto,
  ) {
    void _query;
    return this.assignments.learnerDetail(user.id, p.assignmentId);
  }
  @Post(':assignmentId/start')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @LearningResponse('session')
  @ApiHeader({
    name: 'Origin',
    required: true,
    description: 'Must equal WEB_ORIGIN.',
  })
  @ApiOperation({
    summary:
      'Start/resume assigned five-activity run using LearningService. retry:true explicitly requests a new full run within maxRuns.',
  })
  start(
    @CurrentUser() user: Identity,
    @Param() p: AssignmentIdDto,
    @Body() body: StartAssignmentDto,
  ) {
    return this.assignments.start(user.id, p.assignmentId, body.retry);
  }
}

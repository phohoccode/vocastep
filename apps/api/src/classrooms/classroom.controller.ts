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
import { ThrottlerGuard } from '@nestjs/throttler';
import {
  AccessTokenGuard,
  AuthEnabledGuard,
  AuthOriginGuard,
  CurrentUser,
} from '../auth/auth.guards';
import type { Identity } from '../auth/auth.repository';
import { LearnerGuard } from '../learning/learner.guard';
import { ResponseMessage } from '../common/http/api-response';
import { PaginationDto } from '../content/content.dto';
import {
  ClassroomIdDto,
  ClassroomQueryDto,
  CreateClassroomDto,
  EmptyClassroomDto,
  JoinClassroomDto,
  MembershipIdDto,
  UpdateClassroomDto,
} from './classroom.dto';
import { TeacherGuard } from './teacher.guard';
import { ClassroomService } from './classroom.service';
import {
  ClassroomResponse,
  JoinCodeViewDto,
  MembershipViewDto,
  RosterViewDto,
  StudentClassroomViewDto,
  TeacherClassroomViewDto,
} from './classroom.swagger';

@ApiTags('Teacher classrooms')
@ApiBearerAuth('accessToken')
@ApiHeader({
  name: 'Origin',
  required: false,
  description:
    'Writes require configured WEB_ORIGIN and reject cross-site Fetch Metadata.',
})
@UseGuards(AuthEnabledGuard, AccessTokenGuard, TeacherGuard, AuthOriginGuard)
@Controller('classrooms')
export class ClassroomController {
  constructor(private readonly classrooms: ClassroomService) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  @ResponseMessage('Classroom created')
  @ClassroomResponse(TeacherClassroomViewDto, false, 201)
  @ApiOperation({
    summary: 'TEACHER: create an owned class. Join code starts disabled.',
  })
  create(@CurrentUser() user: Identity, @Body() body: CreateClassroomDto) {
    return this.classrooms.create(user.id, body);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @ResponseMessage('Classrooms retrieved')
  @ClassroomResponse(TeacherClassroomViewDto, true)
  list(@CurrentUser() user: Identity, @Query() query: ClassroomQueryDto) {
    return this.classrooms.list(user.id, query);
  }

  @Get(':classroomId')
  @Header('Cache-Control', 'no-store')
  @ClassroomResponse(TeacherClassroomViewDto)
  detail(
    @CurrentUser() user: Identity,
    @Param() params: ClassroomIdDto,
    @Query() _query: EmptyClassroomDto,
  ) {
    void _query;
    return this.classrooms.detail(user.id, params.classroomId);
  }

  @Get(':classroomId/members')
  @Header('Cache-Control', 'no-store')
  @ClassroomResponse(RosterViewDto, true)
  roster(
    @CurrentUser() user: Identity,
    @Param() params: ClassroomIdDto,
    @Query() query: PaginationDto,
  ) {
    return this.classrooms.roster(user.id, params.classroomId, query);
  }

  @Patch(':classroomId')
  @Header('Cache-Control', 'no-store')
  @ClassroomResponse(TeacherClassroomViewDto)
  update(
    @CurrentUser() user: Identity,
    @Param() params: ClassroomIdDto,
    @Body() body: UpdateClassroomDto,
  ) {
    return this.classrooms.update(user.id, params.classroomId, body);
  }

  @Post(':classroomId/archive')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ClassroomResponse(TeacherClassroomViewDto)
  archive(
    @CurrentUser() user: Identity,
    @Param() params: ClassroomIdDto,
    @Body() _body: EmptyClassroomDto,
  ) {
    void _body;
    return this.classrooms.lifecycle(user.id, params.classroomId, true);
  }

  @Post(':classroomId/unarchive')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ClassroomResponse(TeacherClassroomViewDto)
  unarchive(
    @CurrentUser() user: Identity,
    @Param() params: ClassroomIdDto,
    @Body() _body: EmptyClassroomDto,
  ) {
    void _body;
    return this.classrooms.lifecycle(user.id, params.classroomId, false);
  }

  @Post(':classroomId/join-code/rotate')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ClassroomResponse(JoinCodeViewDto)
  @ApiOperation({
    summary:
      'TEACHER owner: generate/rotate 7-day join code; plaintext is returned only here.',
  })
  rotate(
    @CurrentUser() user: Identity,
    @Param() params: ClassroomIdDto,
    @Body() _body: EmptyClassroomDto,
  ) {
    void _body;
    return this.classrooms.rotate(user.id, params.classroomId);
  }

  @Post(':classroomId/join-code/disable')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ClassroomResponse(TeacherClassroomViewDto)
  disable(
    @CurrentUser() user: Identity,
    @Param() params: ClassroomIdDto,
    @Body() _body: EmptyClassroomDto,
  ) {
    void _body;
    return this.classrooms.disable(user.id, params.classroomId);
  }

  @Post(':classroomId/members/:membershipId/remove')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ClassroomResponse(MembershipViewDto)
  remove(
    @CurrentUser() user: Identity,
    @Param() params: MembershipIdDto,
    @Body() _body: EmptyClassroomDto,
  ) {
    void _body;
    return this.classrooms.remove(
      user.id,
      params.classroomId,
      params.membershipId,
    );
  }
}

@ApiTags('Student classrooms')
@ApiBearerAuth('accessToken')
@UseGuards(AuthEnabledGuard, AccessTokenGuard, LearnerGuard, AuthOriginGuard)
@Controller('student/classrooms')
export class StudentClassroomController {
  constructor(private readonly classrooms: ClassroomService) {}

  @Post('join')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Header('Cache-Control', 'no-store')
  @ClassroomResponse(StudentClassroomViewDto)
  @ApiOperation({
    summary:
      'STUDENT: join via code. 10 attempts/IP/minute, shared with other join attempts in this process. Body only, never URL.',
  })
  @ApiHeader({
    name: 'Origin',
    required: true,
    description: 'Must equal WEB_ORIGIN.',
  })
  join(@CurrentUser() user: Identity, @Body() body: JoinClassroomDto) {
    return this.classrooms.join(user.id, body.code);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @ClassroomResponse(StudentClassroomViewDto, true)
  list(@CurrentUser() user: Identity, @Query() query: PaginationDto) {
    return this.classrooms.studentList(user.id, query);
  }

  @Get(':classroomId')
  @Header('Cache-Control', 'no-store')
  @ClassroomResponse(StudentClassroomViewDto)
  detail(
    @CurrentUser() user: Identity,
    @Param() params: ClassroomIdDto,
    @Query() _query: EmptyClassroomDto,
  ) {
    void _query;
    return this.classrooms.studentDetail(user.id, params.classroomId);
  }
}

import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import {
  AccessTokenGuard,
  AuthEnabledGuard,
  AuthOriginGuard,
  CurrentUser,
} from '../auth/auth.guards';
import type { Identity } from '../auth/auth.repository';
import { TeacherGuard } from '../classrooms/teacher.guard';
import { LearnerGuard } from '../learning/learner.guard';
import { ClassroomIdDto, EmptyClassroomDto } from '../classrooms/classroom.dto';
import { PaginationDto } from '../content/content.dto';
import {
  AttendanceIdDto,
  AttendanceStudentIdDto,
  AttendanceQueryDto,
  CreateAttendanceDto,
  MarkAttendanceDto,
} from './attendance.dto';
import { AttendanceService } from './attendance.service';
import {
  AttendanceDetailDto,
  AttendanceHistoryDto,
  AttendanceListDto,
  AttendanceRecordDto,
  AttendanceResponse,
  AttendanceSessionDto,
} from './attendance.swagger';

@ApiTags('Teacher attendance')
@ApiBearerAuth('accessToken')
@ApiHeader({
  name: 'Origin',
  required: false,
  description:
    'Required on every write; must equal WEB_ORIGIN. Cross-site writes forbidden.',
})
@UseGuards(AuthEnabledGuard, AccessTokenGuard, TeacherGuard, AuthOriginGuard)
@Controller()
export class TeacherAttendanceController {
  constructor(private readonly attendance: AttendanceService) {}
  @Post('classrooms/:classroomId/attendance-sessions')
  @Header('Cache-Control', 'no-store')
  @AttendanceResponse(AttendanceSessionDto, false, 201)
  create(
    @CurrentUser() user: Identity,
    @Param() p: ClassroomIdDto,
    @Body() body: CreateAttendanceDto,
  ) {
    return this.attendance.create(user.id, p.classroomId, body);
  }
  @Get('classrooms/:classroomId/attendance-sessions')
  @Header('Cache-Control', 'no-store')
  @AttendanceResponse(AttendanceListDto, true)
  list(
    @CurrentUser() user: Identity,
    @Param() p: ClassroomIdDto,
    @Query() q: AttendanceQueryDto,
  ) {
    return this.attendance.list(user.id, q, p.classroomId);
  }
  @Get('attendance-sessions')
  @Header('Cache-Control', 'no-store')
  @AttendanceResponse(AttendanceListDto, true)
  overview(@CurrentUser() user: Identity, @Query() q: AttendanceQueryDto) {
    return this.attendance.list(user.id, q);
  }
  @Get('attendance-sessions/:sessionId')
  @Header('Cache-Control', 'no-store')
  @AttendanceResponse(AttendanceDetailDto)
  detail(
    @CurrentUser() user: Identity,
    @Param() p: AttendanceIdDto,
    @Query() q: PaginationDto,
  ) {
    return this.attendance.detail(user.id, p.sessionId, q);
  }
  @Patch('attendance-sessions/:sessionId/records/:studentId')
  @Header('Cache-Control', 'no-store')
  @AttendanceResponse(AttendanceRecordDto)
  mark(
    @CurrentUser() user: Identity,
    @Param() p: AttendanceStudentIdDto,
    @Body() body: MarkAttendanceDto,
  ) {
    return this.attendance.mark(user.id, p.sessionId, p.studentId, body);
  }
  @Patch('attendance-sessions/:sessionId/close')
  @Header('Cache-Control', 'no-store')
  @AttendanceResponse(AttendanceSessionDto)
  close(
    @CurrentUser() user: Identity,
    @Param() p: AttendanceIdDto,
    @Body() _body: EmptyClassroomDto,
  ) {
    void _body;
    return this.attendance.close(user.id, p.sessionId);
  }
}
@ApiTags('Student attendance')
@ApiBearerAuth('accessToken')
@UseGuards(AuthEnabledGuard, AccessTokenGuard, LearnerGuard, AuthOriginGuard)
@Controller('student/attendance')
export class StudentAttendanceController {
  constructor(private readonly attendance: AttendanceService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  @AttendanceResponse(AttendanceHistoryDto, true)
  history(@CurrentUser() user: Identity, @Query() q: PaginationDto) {
    return this.attendance.history(user.id, q);
  }
}

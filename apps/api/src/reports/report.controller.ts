import {
  Controller,
  Get,
  Header,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthEnabledGuard,
  AccessTokenGuard,
  CurrentUser,
} from '../auth/auth.guards';
import type { Identity } from '../auth/auth.repository';
import { TeacherGuard } from '../classrooms/teacher.guard';
import { ClassroomIdDto } from '../classrooms/classroom.dto';
import { ReportService } from './report.service';
import {
  ReportOverviewQueryDto,
  ReportPeriodDto,
  ReportPageDto,
  ReportLearningQueryDto,
  ReportStudentParamsDto,
} from './report.dto';
import {
  ReportResponse,
  ReportSummaryDto,
  ReportStudentDto,
  ReportAssignmentDto,
  ReportAttendanceDto,
  ReportLearningDto,
} from './report.swagger';

@ApiTags('Teacher reports')
@ApiBearerAuth('accessToken')
@UseGuards(AuthEnabledGuard, AccessTokenGuard, TeacherGuard)
@Controller('teacher/reports')
export class ReportOverviewController {
  constructor(private readonly reports: ReportService) {}
  @Get('overview')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary:
      'TEACHER: read aggregate reports across owned ACTIVE classrooms or one owned classroom.',
  })
  @ReportResponse(ReportSummaryDto)
  overview(@CurrentUser() user: Identity, @Query() q: ReportOverviewQueryDto) {
    return this.reports.overview(user.id, q);
  }
}
@ApiTags('Teacher reports')
@ApiBearerAuth('accessToken')
@UseGuards(AuthEnabledGuard, AccessTokenGuard, TeacherGuard)
@Controller('classrooms/:classroomId/reports')
export class ReportController {
  constructor(private readonly reports: ReportService) {}
  @Get('summary')
  @Header('Cache-Control', 'no-store')
  @ReportResponse(ReportSummaryDto)
  @ApiOperation({
    summary:
      'TEACHER owner: current eligible roster and assignment/attendance/linked learning aggregates.',
  })
  summary(
    @CurrentUser() u: Identity,
    @Param() p: ClassroomIdDto,
    @Query() q: ReportPeriodDto,
  ) {
    return this.reports.summary(
      { teacherId: u.id, classroomId: p.classroomId },
      q,
    );
  }
  @Get('students')
  @Header('Cache-Control', 'no-store')
  @ReportResponse(ReportStudentDto, true)
  @ApiOperation({
    summary:
      'TEACHER owner: paginated current learner metrics, deterministic student ID order.',
  })
  students(
    @CurrentUser() u: Identity,
    @Param() p: ClassroomIdDto,
    @Query() q: ReportPageDto,
  ) {
    return this.reports.students(
      { teacherId: u.id, classroomId: p.classroomId },
      q,
    );
  }
  @Get('students/:studentId')
  @Header('Cache-Control', 'no-store')
  @ReportResponse(ReportStudentDto)
  @ApiOperation({
    summary:
      'TEACHER owner: one current eligible class member; foreign/removed learner is 404.',
  })
  student(
    @CurrentUser() u: Identity,
    @Param() p: ReportStudentParamsDto,
    @Query() q: ReportPeriodDto,
  ) {
    return this.reports.student(
      { teacherId: u.id, classroomId: p.classroomId, studentId: p.studentId },
      q,
    );
  }
  @Get('assignments')
  @Header('Cache-Control', 'no-store')
  @ReportResponse(ReportAssignmentDto, true)
  @ApiOperation({
    summary:
      'TEACHER owner: assignment cohort completion, overdue and best first-answer percentages.',
  })
  assignments(
    @CurrentUser() u: Identity,
    @Param() p: ClassroomIdDto,
    @Query() q: ReportPageDto,
  ) {
    return this.reports.assignments(
      { teacherId: u.id, classroomId: p.classroomId },
      q,
    );
  }
  @Get('attendance')
  @Header('Cache-Control', 'no-store')
  @ReportResponse(ReportAttendanceDto, true)
  @ApiOperation({
    summary:
      'TEACHER owner: meeting counts with explicit UNMARKED and excused treatment.',
  })
  attendance(
    @CurrentUser() u: Identity,
    @Param() p: ClassroomIdDto,
    @Query() q: ReportPageDto,
  ) {
    return this.reports.attendance(
      { teacherId: u.id, classroomId: p.classroomId },
      q,
    );
  }
  @Get('learning')
  @Header('Cache-Control', 'no-store')
  @ReportResponse(ReportLearningDto, true)
  @ApiOperation({
    summary:
      'TEACHER owner: first-completed activity metrics by topic/target level/type for attributable assigned runs.',
  })
  learning(
    @CurrentUser() u: Identity,
    @Param() p: ClassroomIdDto,
    @Query() q: ReportLearningQueryDto,
  ) {
    return this.reports.learning(
      { teacherId: u.id, classroomId: p.classroomId },
      q,
    );
  }
}

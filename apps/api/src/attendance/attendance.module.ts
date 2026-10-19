import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { TeacherGuard } from '../classrooms/teacher.guard';
import { LearnerGuard } from '../learning/learner.guard';
import {
  TeacherAttendanceController,
  StudentAttendanceController,
} from './attendance.controller';
import { AttendanceRepository } from './attendance.repository';
import { AttendanceService } from './attendance.service';
@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [TeacherAttendanceController, StudentAttendanceController],
  providers: [
    AttendanceRepository,
    AttendanceService,
    TeacherGuard,
    LearnerGuard,
  ],
})
export class AttendanceModule {}

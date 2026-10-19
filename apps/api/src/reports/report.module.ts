import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { TeacherGuard } from '../classrooms/teacher.guard';
import {
  ReportController,
  ReportOverviewController,
} from './report.controller';
import { ReportRepository } from './report.repository';
import { ReportService } from './report.service';
@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [ReportController, ReportOverviewController],
  providers: [TeacherGuard, ReportRepository, ReportService],
})
export class ReportModule {}

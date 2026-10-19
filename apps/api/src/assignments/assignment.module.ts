import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { LearningModule } from '../learning/learning.module';
import { TeacherGuard } from '../classrooms/teacher.guard';
import { LearnerGuard } from '../learning/learner.guard';
import { PublicationService } from '../admin/publication.service';
import { AssignmentRepository } from './assignment.repository';
import { AssignmentService } from './assignment.service';
import {
  LearnerAssignmentController,
  TeacherAssignmentController,
} from './assignment.controller';

@Module({
  imports: [AuthModule, PrismaModule, LearningModule],
  controllers: [TeacherAssignmentController, LearnerAssignmentController],
  providers: [
    AssignmentRepository,
    AssignmentService,
    PublicationService,
    TeacherGuard,
    LearnerGuard,
  ],
})
export class AssignmentModule {}

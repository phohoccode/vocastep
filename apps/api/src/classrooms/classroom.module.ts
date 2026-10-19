import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { LearnerGuard } from '../learning/learner.guard';
import { TeacherGuard } from './teacher.guard';
import {
  ClassroomController,
  StudentClassroomController,
} from './classroom.controller';
import { ClassroomRepository } from './classroom.repository';
import { ClassroomService } from './classroom.service';

@Module({
  imports: [
    AuthModule,
    PrismaModule,
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 10 }]),
  ],
  controllers: [ClassroomController, StudentClassroomController],
  providers: [
    TeacherGuard,
    LearnerGuard,
    ClassroomRepository,
    ClassroomService,
  ],
})
export class ClassroomModule {}

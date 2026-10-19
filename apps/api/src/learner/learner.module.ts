import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { LearnerGuard } from '../learning/learner.guard';
import { LearnerController } from './learner.controller';
import { LearnerRepository } from './learner.repository';
import { LearnerService } from './learner.service';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [LearnerController],
  providers: [LearnerRepository, LearnerService, LearnerGuard],
})
export class LearnerModule {}

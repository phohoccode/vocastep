import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { PublicationService } from '../admin/publication.service';
import { LearningController } from './learning.controller';
import { LearningRepository } from './learning.repository';
import { LearningService } from './learning.service';
import { LearnerGuard } from './learner.guard';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [LearningController],
  providers: [
    LearningRepository,
    LearningService,
    LearnerGuard,
    PublicationService,
  ],
  exports: [LearningService],
})
export class LearningModule {}

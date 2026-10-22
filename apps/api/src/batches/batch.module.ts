import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AdminGuard } from '../admin/admin.guard';
import { BatchController } from './batch.controller';
import { BatchService } from './batch.service';
import { BatchRepository } from './batch.repository';
import { ImportModule } from '../content-import/import.module';
@Module({
  imports: [AuthModule, PrismaModule, ImportModule],
  controllers: [BatchController],
  providers: [AdminGuard, BatchService, BatchRepository],
})
export class BatchModule {}

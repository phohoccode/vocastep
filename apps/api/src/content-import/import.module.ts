import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AdminGuard } from '../admin/admin.guard';
import { ImportController } from './import.controller';
import { ImportService } from './import.service';
import { ImportRepository } from './import.repository';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [ImportController],
  providers: [AdminGuard, ImportService, ImportRepository],
  exports: [ImportService],
})
export class ImportModule {}

import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AdminController } from './admin.controller';
import { AdminGuard } from './admin.guard';
import { AdminRepository } from './admin.repository';
import { AdminService } from './admin.service';
import { PublicationService } from './publication.service';
@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [AdminController],
  providers: [AdminGuard, AdminRepository, AdminService, PublicationService],
})
export class AdminModule {}

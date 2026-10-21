import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AdminGuard } from '../admin/admin.guard';
import { EnrichmentController } from './enrichment.controller';
import { EnrichmentRepository } from './enrichment.repository';
import { EnrichmentService } from './enrichment.service';
import { EnrichmentSettings } from './enrichment.settings';
import { ProviderRunner } from './provider.runner';
import { SyntheticProvider } from './synthetic.provider';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [EnrichmentController],
  providers: [
    AdminGuard,
    EnrichmentRepository,
    EnrichmentService,
    EnrichmentSettings,
    ProviderRunner,
    SyntheticProvider,
  ],
})
export class EnrichmentModule {}

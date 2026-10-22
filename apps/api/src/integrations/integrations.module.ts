import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminGuard } from '../admin/admin.guard';
import { EnrichmentModule } from '../enrichment/enrichment.module';
import { MediaEnrichmentModule } from '../media-enrichment/media-enrichment.module';
import { IntegrationsController } from './integrations.controller';
import { IntegrationsService } from './integrations.service';

@Module({
  imports: [AuthModule, EnrichmentModule, MediaEnrichmentModule],
  controllers: [IntegrationsController],
  providers: [AdminGuard, IntegrationsService],
})
export class IntegrationsModule {}

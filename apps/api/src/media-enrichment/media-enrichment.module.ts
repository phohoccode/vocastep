import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { MediaModule } from '../media/media.module';
import { AdminGuard } from '../admin/admin.guard';
import { MediaProviderTransport } from './provider-http';
import { WikimediaProvider } from './wikimedia.provider';
import { GoogleTtsProvider } from './google-tts.provider';
import { MediaEnrichmentController } from './media-enrichment.controller';
import { MediaEnrichmentService } from './media-enrichment.service';
import { MediaEnrichmentRepository } from './media-enrichment.repository';
@Module({
  imports: [AuthModule, PrismaModule, MediaModule],
  controllers: [MediaEnrichmentController],
  providers: [
    AdminGuard,
    MediaProviderTransport,
    WikimediaProvider,
    GoogleTtsProvider,
    MediaEnrichmentService,
    MediaEnrichmentRepository,
  ],
  exports: [GoogleTtsProvider, MediaEnrichmentService],
})
export class MediaEnrichmentModule {}

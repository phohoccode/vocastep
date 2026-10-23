import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { MediaModule } from '../media/media.module';
import { MediaEnrichmentModule } from '../media-enrichment/media-enrichment.module';
import { PublicationService } from '../admin/publication.service';
import { AdminGuard } from '../admin/admin.guard';
import { MediaAutoRepository } from './media-auto.repository';
import { MediaAutoCoverage } from './media-auto.coverage';
import { MediaAutoService } from './media-auto.service';
import { MediaAutoController } from './media-auto.controller';
@Module({
  imports: [AuthModule, PrismaModule, MediaModule, MediaEnrichmentModule],
  controllers: [MediaAutoController],
  providers: [
    AdminGuard,
    PublicationService,
    MediaAutoRepository,
    MediaAutoCoverage,
    MediaAutoService,
  ],
})
export class MediaAutoModule {}

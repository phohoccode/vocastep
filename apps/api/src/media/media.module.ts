import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { MediaController } from './media.controller';
import { PublicMediaController } from './public-media.controller';
import { AdminGuard } from '../admin/admin.guard';
import { MediaRepository, PrismaMediaRepository } from './media.repository';
import { MediaService } from './media.service';
import { S3StorageProvider, StorageProvider } from './storage.provider';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [MediaController, PublicMediaController],
  providers: [
    AdminGuard,
    MediaService,
    S3StorageProvider,
    { provide: StorageProvider, useExisting: S3StorageProvider },
    { provide: MediaRepository, useClass: PrismaMediaRepository },
  ],
  exports: [MediaService, StorageProvider],
})
export class MediaModule {}

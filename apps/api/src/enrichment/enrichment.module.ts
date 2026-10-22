import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AdminGuard } from '../admin/admin.guard';
import { EnrichmentController } from './enrichment.controller';
import { EnrichmentRepository } from './enrichment.repository';
import { EnrichmentService } from './enrichment.service';
import { EnrichmentSettings } from './enrichment.settings';
import { ProviderRunner } from './provider.runner';
import { TEST_DICTIONARY_PROVIDER } from './enrichment.types';
import { DictionaryFetch, DictionaryHttp } from './dictionary-http';
import {
  FreeDictionaryProvider,
  OxfordProvider,
  CambridgeProvider,
} from './live-adapters';
import { ProviderRegistry } from './provider.registry';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [EnrichmentController],
  providers: [
    AdminGuard,
    EnrichmentRepository,
    EnrichmentService,
    EnrichmentSettings,
    ProviderRunner,
    { provide: TEST_DICTIONARY_PROVIDER, useValue: null },
    DictionaryFetch,
    DictionaryHttp,
    FreeDictionaryProvider,
    OxfordProvider,
    CambridgeProvider,
    ProviderRegistry,
  ],
  exports: [EnrichmentSettings, ProviderRegistry],
})
export class EnrichmentModule {}

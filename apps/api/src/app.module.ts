import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnvironment } from './config/environment';
import { HealthModule } from './health/health.module';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { ApiExceptionFilter } from './common/http/api-exception.filter';
import { SuccessInterceptor } from './common/http/success.interceptor';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { ContentModule } from './content/content.module';
import { AdminModule } from './admin/admin.module';
import { LearningModule } from './learning/learning.module';
import { MediaModule } from './media/media.module';
import { LearnerModule } from './learner/learner.module';
import { ClassroomModule } from './classrooms/classroom.module';
import { AssignmentModule } from './assignments/assignment.module';
import { AttendanceModule } from './attendance/attendance.module';
import { ReportModule } from './reports/report.module';
import { ImportModule } from './content-import/import.module';
import { EnrichmentModule } from './enrichment/enrichment.module';
import { MediaEnrichmentModule } from './media-enrichment/media-enrichment.module';
import { IntegrationsModule } from './integrations/integrations.module';
import { BatchModule } from './batches/batch.module';
import { MediaAutoModule } from './media-auto/media-auto.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    HealthModule,
    PrismaModule,
    AuthModule,
    ContentModule,
    AdminModule,
    LearningModule,
    MediaModule,
    LearnerModule,
    ClassroomModule,
    AssignmentModule,
    AttendanceModule,
    ReportModule,
    ImportModule,
    EnrichmentModule,
    MediaEnrichmentModule,
    IntegrationsModule,
    BatchModule,
    MediaAutoModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: SuccessInterceptor },
  ],
})
export class AppModule {}

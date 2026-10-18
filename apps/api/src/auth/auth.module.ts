import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import type { Environment } from '../config/environment';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthRepository } from './auth.repository';
import { PasswordService } from './password.service';
import {
  AccessTokenGuard,
  AuthEnabledGuard,
  AuthOriginGuard,
} from './auth.guards';

@Module({
  imports: [
    PrismaModule,
    JwtModule.register({}),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>) => {
        const auth = config.get('AUTH', { infer: true });
        return [
          { ttl: auth?.rateWindowMs ?? 60000, limit: auth?.rateLimit ?? 10 },
        ];
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthRepository,
    PasswordService,
    AccessTokenGuard,
    AuthEnabledGuard,
    AuthOriginGuard,
  ],
  exports: [AuthService, AccessTokenGuard, AuthEnabledGuard, AuthOriginGuard],
})
export class AuthModule {}

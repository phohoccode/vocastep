import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../generated/prisma/client';
import type { Environment } from '../config/environment';

@Injectable()
export class PrismaService implements OnModuleDestroy {
  private instance?: PrismaClient;

  constructor(private readonly config: ConfigService<Environment, true>) {}

  /** Lazy client: construction/import/startup/liveness do not connect to MySQL. */
  get client(): PrismaClient {
    if (!this.instance) {
      const configuredUrl = this.config.get('DATABASE_URL', { infer: true });
      if (!configuredUrl) throw new ServiceUnavailableException();
      const url = new URL(configuredUrl);
      url.searchParams.set('timezone', 'Z');
      this.instance = new PrismaClient({
        adapter: new PrismaMariaDb(url.toString()),
        log: [],
      });
    }
    return this.instance;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.instance) {
      await this.instance.$disconnect();
      this.instance = undefined;
    }
  }
}

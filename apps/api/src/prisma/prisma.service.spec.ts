import { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException } from '@nestjs/common';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { validateEnvironment } from '../config/environment';
import type { Environment } from '../config/environment';
import { PrismaService } from './prisma.service';

describe('PrismaService lifecycle', () => {
  it('constructs and shuts down without database configuration', async () => {
    const config = new ConfigService<Environment, true>(
      validateEnvironment({}),
    );
    const service = new PrismaService(config);
    expect(() => service.client).toThrow(ServiceUnavailableException);
    await expect(service.onModuleDestroy()).resolves.toBeUndefined();
  });

  it('creates and reuses a lazy client and disconnects an instantiated client', async () => {
    const connect = jest.spyOn(PrismaMariaDb.prototype, 'connect');
    const config = new ConfigService<Environment, true>(
      validateEnvironment({
        DATABASE_URL: 'mysql://USER:PASSWORD@127.0.0.1:1/not_connected',
      }),
    );
    const service = new PrismaService(config);
    const client = service.client;
    expect(service.client).toBe(client);
    expect(connect).not.toHaveBeenCalled();
    const disconnect = jest.spyOn(client, '$disconnect').mockResolvedValue();
    await service.onModuleDestroy();
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(connect).not.toHaveBeenCalled();
    jest.restoreAllMocks();
  });
});

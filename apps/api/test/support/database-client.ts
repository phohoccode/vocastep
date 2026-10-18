import { ConfigService } from '@nestjs/config';
import { validateEnvironment } from '../../src/config/environment';
import type { Environment } from '../../src/config/environment';
import { PrismaService } from '../../src/prisma/prisma.service';
import { localTestDatabase } from './local-database';
import { xamppDatabase } from './xampp-database';

export function testDatabaseService(): PrismaService {
  const url =
    process.env.VOCASTEP_DB_MODE === 'xampp'
      ? xamppDatabase(process.env)
      : localTestDatabase(process.env);
  // Bound connection attempts; UTC behavior comes from the real runtime service.
  url.searchParams.set('connectTimeout', '2000');
  url.searchParams.set('acquireTimeout', '3000');
  url.searchParams.set('connectionLimit', '2');
  return new PrismaService(
    new ConfigService<Environment, true>(
      validateEnvironment({
        NODE_ENV: 'test',
        DATABASE_URL: url.toString(),
      }),
    ),
  );
}

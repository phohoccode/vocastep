import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../src/prisma/prisma.service';
import { validateEnvironment } from '../src/config/environment';
import { seedContent } from '../src/content/content.seed';
import { xamppDatabase } from '../test/support/xampp-database';
import { inspectDatabase } from '../test/support/database-schema';

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production')
    throw new Error('Seed refused in production.');
  const target = xamppDatabase(process.env);
  target.searchParams.set('connectTimeout', '2000');
  const service = new PrismaService(
    new ConfigService(
      validateEnvironment({
        NODE_ENV: 'development',
        DATABASE_URL: target.toString(),
      }),
    ),
  );
  try {
    await service.client.$queryRaw`SELECT 1`;
    await inspectDatabase(service, 'seed', true);
    const result = await seedContent(service.client);
    console.log(`PASS: content seed completed (${result.created} new topics).`);
  } finally {
    await service.onModuleDestroy();
  }
}
void main().catch(() => {
  console.error('Content seed failed; details suppressed.');
  process.exitCode = 1;
});

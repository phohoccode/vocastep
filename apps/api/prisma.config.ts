import 'dotenv/config';
import { defineConfig } from 'prisma/config';

const args = process.argv.slice(2);
const offline =
  ['generate', 'validate', 'format', '--help', '-h', '--version', '-v'].some(
    (arg) => args.includes(arg),
  ) ||
  (args.includes('diff') &&
    args.includes('--from-empty') &&
    args.some(
      (arg) => arg === '--to-schema' || arg.startsWith('--to-schema='),
    ));
if (!process.env.DATABASE_URL && !offline) {
  throw new Error(
    'DATABASE_URL is required for database-backed Prisma commands; verify a dedicated local target first.',
  );
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    // Prisma 7's diff engine requires datasource metadata even for an offline schema diff.
    // This credential-free loopback placeholder is allowed only for the offline commands above.
    url: process.env.DATABASE_URL ?? 'mysql://127.0.0.1:3306/vocastep_local',
  },
});

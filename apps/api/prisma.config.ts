import 'dotenv/config';
import { defineConfig } from 'prisma/config';
import { prismaCommandPolicy } from './src/config/prisma-command-policy';

// const args = process.argv.slice(2);
// const { offline } = prismaCommandPolicy(args, process.env);

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    // Prisma 7's diff engine requires datasource metadata even for an offline schema diff.
    // This credential-free loopback placeholder is allowed only for the offline commands above.
    // url: offline
    //   ? 'mysql://127.0.0.1:3306/vocastep_local'
    //   : process.env.DATABASE_URL!,
    url: process.env.DATABASE_URL!,
  },
});

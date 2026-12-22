import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Prisma no longer reads .env by itself. Hosts set variables directly and have no file.
if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Migrations need a direct connection, so Neon's pooled address is swapped for the direct one.
  // Generating the client needs no database, so a missing address is fine here.
  datasource: { url: (process.env.DATABASE_URL ?? '').replace('-pooler.', '.') }
});

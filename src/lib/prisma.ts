import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

const CONNECT_TIMEOUT_MS = 15_000;
/** The driver already checks certificates fully for "require", but a later version will not. Ask for it by name. */
const connectionString = process.env.DATABASE_URL?.replace(/\bsslmode=require\b/, 'sslmode=verify-full');

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
/** The driver waits forever by default. Neon can take a few seconds to wake up. */
export const prisma = globalForPrisma.prisma ?? new PrismaClient({ adapter: new PrismaPg({ connectionString, connectionTimeoutMillis: CONNECT_TIMEOUT_MS }) });
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

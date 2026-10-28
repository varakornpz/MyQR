import 'server-only';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';

const globalDb = globalThis as unknown as { prisma?: PrismaClient };
export function db() {
  if (!globalDb.prisma) {
    if (!process.env.DATABASE_URL) throw new Error('Missing configuration: DATABASE_URL');
    globalDb.prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 10, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000 }),
    });
  }
  return globalDb.prisma;
}

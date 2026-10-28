import { config } from 'dotenv';
import { PrismaClient } from '../src/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

config({ path: '.env.local', quiet: true });
if (!process.env.DATABASE_URL) throw new Error('Missing DATABASE_URL');
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
try {
  const result = await db.rateLimit.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  console.log(`Removed ${result.count} expired rate-limit buckets.`);
} finally { await db.$disconnect(); }

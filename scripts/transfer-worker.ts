import { config } from 'dotenv';
config({ path: '.env.local', quiet: true });
const { PrismaClient } = await import('../src/generated/prisma/client');
const { PrismaPg } = await import('@prisma/adapter-pg');
const { runTransferOnce } = await import('../src/lib/transfers');
const { r2Endpoint, mediaStorage } = await import('../src/lib/storage-io');
r2Endpoint(); mediaStorage().destroy();
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 2, connectionTimeoutMillis: 5000 }) });
let stopping = false;
process.on('SIGTERM', () => { stopping = true; });
process.on('SIGINT', () => { stopping = true; });
try {
  do {
    try { if (!(await runTransferOnce(db)) && !process.argv.includes('--once')) await new Promise(resolve => setTimeout(resolve, 2000)); }
    catch { console.error('Worker unavailable; retrying.'); await new Promise(resolve => setTimeout(resolve, 5000)); }
  } while (!stopping && !process.argv.includes('--once'));
} finally { await db.$disconnect(); }

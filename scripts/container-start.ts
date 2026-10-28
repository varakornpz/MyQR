import { spawn } from 'node:child_process';
import { Client } from 'pg';

const mode = process.argv[2] ?? 'app';
if (!['app', 'worker', 'migrate'].includes(mode)) throw new Error('Unknown container mode');
let child: ReturnType<typeof spawn> | undefined;
let stopping = false;
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => { stopping = true; child?.kill(signal); });
async function run(args: string[]) {
  if (stopping) throw new Error('Stopping');
  return new Promise<void>((resolve, reject) => {
    child = spawn(process.execPath, args, { stdio: 'inherit', env: process.env });
    child.once('error', reject);
    child.once('exit', code => { child = undefined; if (code === 0) resolve(); else reject(new Error('Container child failed')); });
  });
}
async function connect() {
  for (let attempt = 0; ; attempt++) {
    if (stopping) throw new Error('Stopping');
    const db = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
    // Keep connection errors handled while the startup session owns its lock.
    db.on('error', () => { child?.kill('SIGTERM'); });
    try { await db.connect(); return db; }
    catch { await db.end().catch(() => {}); if (attempt >= 29) throw new Error('Database unavailable'); await new Promise(resolve => setTimeout(resolve, 2000)); }
  }
}
async function bootstrap() {
  const db = await connect();
  try {
    // Session lock serializes app/worker startup without an open SQL transaction.
    // Prisma 7 also uses its own advisory lock for migrate deploy.
    await db.query('SELECT pg_advisory_lock($1, $2)', [71194, 1]);
    console.log('Applying database migrations before service startup.');
    await run(['node_modules/prisma/build/index.js', 'migrate', 'deploy']);
    if (mode === 'app' && process.env.STORAGE_SETUP_ON_START !== 'false') {
      await run(['scripts/storage-setup.ts']);
      await run(['scripts/r2-setup.ts']);
    }
  } finally { await db.end(); }
}
try {
  await bootstrap();
  if (!stopping && mode !== 'migrate') await run(mode === 'app' ? ['server.js'] : ['scripts/transfer-worker.ts', ...process.argv.slice(3)]);
} catch {
  if (!stopping) { console.error('Container startup failed. Check migration/storage logs above.'); process.exitCode = 1; }
}

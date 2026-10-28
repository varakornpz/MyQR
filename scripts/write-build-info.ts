import { writeFile } from 'node:fs/promises';
// Generated during the image build, not on container startup.
const builtAt = process.env.APP_BUILD_DATE || new Date().toISOString();
if (!Number.isFinite(Date.parse(builtAt))) throw new Error('Invalid APP_BUILD_DATE');
await writeFile(new URL('../build-info.json', import.meta.url), JSON.stringify({ builtAt }) + '\n');

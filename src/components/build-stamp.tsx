import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import packageInfo from '../../package.json';

export function BuildStamp() {
  let builtAt: string | undefined;
  try {
    const info = JSON.parse(readFileSync(join(process.cwd(), 'build-info.json'), 'utf8'));
    if (typeof info.builtAt === 'string' && Number.isFinite(Date.parse(info.builtAt))) builtAt = info.builtAt;
  } catch { /* Development runs may not have an image build date. */ }
  const version = packageInfo.version;
  const label = version.endsWith('.0') ? version.slice(0, -2) : version;
  return <footer className="build-stamp"><span>v{label}</span><span aria-hidden="true">·</span>{process.env.NODE_ENV === 'development' ? <span>Local development</span> : builtAt ? <time dateTime={builtAt}>Built {new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Bangkok' }).format(new Date(builtAt))} (GMT+7)</time> : <span>Build date unavailable</span>}</footer>;
}

import Link from 'next/link';
import { CheckCircle2, Circle, ArrowLeft, ShieldCheck, Database, Cloud, LockKeyhole } from 'lucide-react';
import { currentUser } from '@/lib/server/auth';
import { storageConfigured } from '@/lib/server/config';
import { db } from '@/lib/server/db';
import { Shell } from '@/components/shell';
import { Setup } from '@/components/setup';
import { HttpError } from '@/lib/server/http';
import { isAdmin } from '@/lib/admin';
import { getSettings } from '@/lib/server/app-settings';
import { AppSettingsForm } from '@/components/app-settings-form';

export const dynamic = 'force-dynamic';
export default async function Settings() {
  let who;
  try { who = await currentUser(); } catch(e) { return <Setup auth message={e instanceof HttpError ? e.message : 'Could not load your account.'}/>; }
  if (!isAdmin(who.email)) return <Shell email={who.email} development={who.development}><div className="page-heading"><h1>Settings</h1></div><div className="notice"><LockKeyhole size={20}/><span>Only the app owner can access settings.</span></div><Link href="/" className="text-link">Back to QR codes</Link></Shell>;
  const settings = await getSettings();
  let database = false;
  try { await db().$queryRaw`SELECT 1`; database = true; } catch { /* Do not expose credentials. */ }
  const services = [
    { title: 'PostgreSQL', icon: Database, ready: database, description: 'Private database connection.', vars: ['DATABASE_URL', 'POSTGRES_PASSWORD', 'POSTGRES_ADMIN_PASSWORD'] },
    { title: 'Cloudflare Access', icon: ShieldCheck, ready: !who.development, description: who.development ? 'Using a local development identity.' : 'Verified Cloudflare Access identity.', vars: ['CF_ACCESS_TEAM', 'CF_ACCESS_AUD'] },
    { title: 'R2 uploads', icon: Cloud, ready: storageConfigured(), description: process.env.R2_ENDPOINT ? 'Local S3 emulation. Live R2 is not tested.' : 'Private upload staging.', vars: ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'] },
    { title: 'SeaweedFS', icon: Cloud, ready: ['S3_ENDPOINT', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'S3_BUCKET'].every(key => Boolean(process.env[key])), description: 'Configuration presence only. Upload a file to verify connectivity.', vars: ['S3_ENDPOINT', 'S3_INTERNAL_ENDPOINT', 'S3_REGION', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'S3_BUCKET'] },
  ];
  return <Shell email={who.email} development={who.development} active="settings"><Link href="/" className="text-link"><ArrowLeft size={17}/>Back to QR codes</Link><div className="page-heading" style={{ marginTop: 20 }}><div><h1>Settings</h1><p>App preferences and connections.</p></div></div><section className="connection-panel" style={{ marginBottom: 24 }}><h2 style={{ marginBottom: 20 }}>App preferences</h2><AppSettingsForm initial={{ defaultValidityDays: settings.defaultValidityDays, maxImageMb: settings.maxImageMb, maxVideoMb: settings.maxVideoMb, mediaUrlTtlSeconds: settings.mediaUrlTtlSeconds, version: settings.version }}/></section><h2 style={{ marginBottom: 18 }}>Connections</h2><div className="settings-list">{services.map(({ title, icon: Icon, ready, description, vars }) => <section className="connection-panel" key={title}><div className="connection-title"><Icon size={24}/><h3>{title}</h3><span className={`badge ${ready ? 'active' : 'inactive'}`}>{ready ? <CheckCircle2 size={15}/> : <Circle size={15}/>} {ready ? title === 'SeaweedFS' ? 'Configured' : 'Connected' : 'Not configured'}</span></div><p>{description}</p><div className="env-tags">{vars.map(name => <code key={name}>{name}</code>)}</div></section>)}</div><p className="muted">Connection credentials are managed in .env.local and are never shown here.</p></Shell>;
}

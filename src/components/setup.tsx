import Link from 'next/link';
import { QrCode, ArrowLeft, LockKeyhole } from 'lucide-react';

export function Setup({ message, auth = false }: { message: string; auth?: boolean }) {
  return <main className="standalone"><div className="setup-panel"><span className="brand-icon"><QrCode size={27}/></span><h1>{auth ? 'Sign in to QR Studio' : 'Set up your workspace'}</h1><p>{message}</p>{auth ? <><div className="notice"><LockKeyhole size={20}/><span>Open the admin domain to sign in with Cloudflare Access.</span></div><p className="muted">For local development, enable DEV_AUTH_ENABLED in .env.local and run bun run dev.</p></> : <><p>Check DATABASE_URL and apply the migrations.</p><pre>bun run db:up{`\n`}bun run db:migrate{`\n`}bun run dev</pre></>}<Link href="/" className="text-link"><ArrowLeft size={16}/>Back to home</Link></div></main>;
}

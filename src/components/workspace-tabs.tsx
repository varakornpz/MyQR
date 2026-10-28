import Link from 'next/link';
import { Plus, QrCode } from 'lucide-react';

export function WorkspaceTabs({ active }: { active: 'create' | 'library' }) {
  return <nav className="workspace-tabs" aria-label="QR workspace">
    <Link href="/create" prefetch={false} aria-current={active === 'create' ? 'page' : undefined}><Plus size={18}/>Create QR</Link>
    <Link href="/" prefetch={false} aria-current={active === 'library' ? 'page' : undefined}><QrCode size={18}/>My QR codes</Link>
  </nav>;
}

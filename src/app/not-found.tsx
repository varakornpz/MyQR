import Link from 'next/link';
import { QrCode } from 'lucide-react';
export default function NotFound() { return <main className="standalone"><div className="setup-panel"><QrCode size={40}/><h1>Page not found</h1><p>Check the QR link or contact its creator.</p><Link href="/" className="button primary">Back to home</Link></div></main>; }

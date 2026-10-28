import type { Metadata } from 'next';
import '@fontsource-variable/noto-sans-thai';
import './globals.css';

// Nonced framework scripts must be rendered for each request.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: { default: 'my QR', template: '%s | my QR' }, description: 'Create QR codes for links, images, and videos.', robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

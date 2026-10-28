import { permanentRedirect, notFound } from 'next/navigation';
export default async function LegacyQr({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[A-Za-z0-9_-]{24}$/.test(slug)) notFound();
  permanentRedirect(`/public/${slug}`);
}

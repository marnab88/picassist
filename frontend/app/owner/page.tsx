import type { Metadata, Viewport } from 'next';
import OwnerApp from '@/components/bot/OwnerApp';

export const metadata: Metadata = { title: 'Owner | PicAssist', robots: { index: false } };
export const viewport: Viewport = { themeColor: '#0B1028', width: 'device-width', initialScale: 1 };

export default function OwnerPage() {
  return <OwnerApp />;
}

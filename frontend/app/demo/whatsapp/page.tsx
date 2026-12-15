import type { Metadata } from 'next';
import Simulator from '@/components/bot/Simulator';

export const metadata: Metadata = {
  title: 'WhatsApp ordering bot demo | PicAssist',
  description: 'Try the PicAssist WhatsApp bot for shops without a website: book, pick up, track and get notified, all on WhatsApp.',
};

export default function WhatsAppDemoPage() {
  return <Simulator />;
}

import type { Metadata } from 'next';
import AppHome from '@/components/biz/AppHome';

export const metadata: Metadata = {
  title: 'PicAssist Business app: WhatsApp bookings, leads and reminders',
  description: 'Bookings on WhatsApp 24x7, a calendar that fills itself, automatic reminders, a lead pipeline, follow-up nudges and a shared inbox for your team.',
  robots: { index: true, follow: true },
};

export default function Page() {
  return <AppHome />;
}

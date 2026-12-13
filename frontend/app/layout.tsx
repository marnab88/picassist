import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import PiaWidget from '@/components/pia/PiaWidget';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '500', '600', '700', '800'],
  style: ['normal', 'italic'],
  variable: '--font-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'PicAssist: your 24x7 WhatsApp receptionist',
  description:
    'PicAssist puts Pia, an AI receptionist, on your own WhatsApp number. She answers questions, books appointments, collects payments and asks for Google reviews, 24x7.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body>
        {children}
        <PiaWidget />
      </body>
    </html>
  );
}

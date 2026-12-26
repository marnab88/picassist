import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './admin.css';

export const metadata: Metadata = { title: 'Super admin | PicAssist', robots: { index: false, follow: false } };

export default function SuperAdminLayout({ children }: { children: ReactNode }) {
  return <div className="ad-root">{children}</div>;
}

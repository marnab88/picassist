import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '../superadmin/admin.css';
import './biz.css';

export const metadata: Metadata = { title: 'PicAssist', robots: { index: false, follow: false } };

export default function BizLayout({ children }: { children: ReactNode }) {
  return <div className="ad-root">{children}</div>;
}

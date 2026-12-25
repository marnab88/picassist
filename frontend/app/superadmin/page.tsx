import type { Metadata } from 'next';
import SuperAdmin from '@/components/admin/SuperAdmin';

export const metadata: Metadata = { title: 'Super admin | PicAssist', robots: { index: false, follow: false } };

export default function SuperAdminPage() {
  return <SuperAdmin />;
}

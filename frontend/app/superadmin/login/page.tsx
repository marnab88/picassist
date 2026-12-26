import type { Metadata } from 'next';
import AdminLogin from '@/components/admin/AdminLogin';

export const metadata: Metadata = { title: 'Sign in | PicAssist super admin', robots: { index: false, follow: false } };

export default function AdminLoginPage() {
  return <AdminLogin />;
}

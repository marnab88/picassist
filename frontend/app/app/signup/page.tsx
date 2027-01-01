import type { Metadata } from 'next';
import BizSignup from '@/components/biz/BizSignup';

export const metadata: Metadata = { title: 'Create your business account · PicAssist' };

export default function Page() {
  return <BizSignup />;
}

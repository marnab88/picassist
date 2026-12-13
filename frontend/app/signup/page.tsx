import type { Metadata } from 'next';
import SignupWizard from '@/components/signup/SignupWizard';

export const metadata: Metadata = {
  title: 'Start your free trial | PicAssist',
};

export default function SignupPage() {
  return <SignupWizard />;
}

import { redirect } from 'next/navigation';
import { AuthScreen } from '@/components/auth-screen';
import { getMember } from '@/server/http';

export const metadata = { title: 'Create your workspace' };
export default async function Signup() {
  if (await getMember()) redirect('/overview');
  return <AuthScreen mode="signup" />;
}
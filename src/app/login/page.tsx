import { redirect } from 'next/navigation';
import { AuthScreen } from '@/components/auth-screen';
import { getMember } from '@/server/http';

export const metadata = { title: 'Sign in' };
export default async function Login() {
  if (await getMember()) redirect('/overview');
  return <AuthScreen mode="login" />;
}
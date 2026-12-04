import { redirect } from 'next/navigation';
import { AuthScreen } from '@/components/auth-screen';
import { getMember } from '@/server/http';

export default async function Home({ searchParams }: { searchParams: Promise<{ mode?: string | string[] }> }) {
  if (await getMember()) redirect('/overview');
  const { mode } = await searchParams;
  return <AuthScreen mode={mode === 'signup' ? 'signup' : 'login'}/>;
}

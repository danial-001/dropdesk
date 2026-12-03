import { redirect } from 'next/navigation';
import { getMember } from '@/server/http';

export default async function Home() {
  redirect(await getMember() ? '/overview' : '/login');
}
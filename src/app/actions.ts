'use server';

import { cookies, headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { DomainError } from '@/domain/errors';
import type { FormState } from '@/domain/messages';
import { parse } from '@/domain/validation';
import { env } from '@/lib/env';
import { sessionCookie, sessionTtl } from '@/server/crypto/session';
import { errorMessage, ipAddress, requireMember } from '@/server/http';
import { markRead } from '@/server/services/activity';
import { signIn, signUp } from '@/server/services/auth';
import { createLink, extendLink, revokeLink } from '@/server/services/links';
import { saveLogo } from '@/server/services/logos';
import { deleteWorkspace } from '@/server/services/purge';
import { changeRequestStatus, createRequest, editRequest } from '@/server/services/requests';
import { ReviewConflict, reviewFile } from '@/server/services/review';
import { saveTemplate } from '@/server/services/templates';
import { renameWorkspace } from '@/server/services/workspaces';

export async function authenticate(
  mode: 'login' | 'signup',
  _state: FormState,
  form: FormData,
): Promise<FormState> {
  try {
    const name = form.get('name'),
      workspace = form.get('workspace');
    const email = form.get('email'),
      password = form.get('password');
    const token =
      mode === 'signup'
        ? await signUp({ name, workspace, email, password })
        : await signIn({ email, password }, ipAddress(await headers()));
    (await cookies()).set(sessionCookie, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.APP_URL.startsWith('https:'),
      path: '/',
      maxAge: sessionTtl,
    });
  } catch (error) {
    return { message: await errorMessage(error) };
  }
  redirect('/overview');
}

export async function signOut() {
  (await cookies()).delete(sessionCookie);
  redirect('/login');
}

function selectedFile(form: FormData, key: string) {
  const value = form.get(key);
  return value instanceof File && value.size ? value : null;
}

export async function submitRequest(
  id: string | null,
  _state: FormState,
  form: FormData,
): Promise<FormState> {
  const actor = await requireMember();
  let requestId: string;
  let logoFailed = false;
  try {
    const raw = form.get('request');
    if (typeof raw !== 'string' || raw.length > 50_000) throw new DomainError('INVALID_INPUT');
    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      throw new DomainError('INVALID_INPUT');
    }
    const request = id
      ? await editRequest(actor, id, payload)
      : await createRequest(actor, payload);
    requestId = request.id;
  } catch (error) {
    return { message: await errorMessage(error) };
  }
  const logo = selectedFile(form, 'logo');
  if (logo || form.get('removeLogo') === 'on') {
    try {
      await saveLogo(actor, requestId, logo);
    } catch {
      logoFailed = true;
    }
  }
  revalidatePath('/requests');
  redirect(`/requests/${requestId}${logoFailed ? '?logo=retry' : ''}`);
}

export async function updateLink(requestId: string, input: unknown) {
  const actor = await requireMember();
  try {
    const { mode, days } = parse(
      z.object({
        mode: z.enum(['create', 'extend', 'revoke']),
        days: z.number().int().min(1).max(30).default(7),
      }),
      input,
    );
    const result =
      mode === 'create'
        ? await createLink(actor, requestId, days)
        : mode === 'extend'
          ? await extendLink(actor, requestId, days)
          : await revokeLink(actor, requestId);
    revalidatePath(`/requests/${requestId}`);
    return { ok: true as const, token: result && 'token' in result ? result.token : undefined };
  } catch (error) {
    return { ok: false as const, message: await errorMessage(error) };
  }
}

export async function submitReview(input: unknown) {
  const actor = await requireMember();
  try {
    const { requestId } = await reviewFile(actor, input);
    revalidatePath(`/requests/${requestId}`);
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false as const,
      message: await errorMessage(error),
      newest: error instanceof ReviewConflict ? error.number : undefined,
    };
  }
}

export async function changeStatus(id: string, status: string): Promise<FormState> {
  const actor = await requireMember();
  try {
    await changeRequestStatus(actor, id, status);
    revalidatePath(`/requests/${id}`);
    return { ok: true, message: status === 'CLOSED' ? 'Request closed.' : 'Request reopened.' };
  } catch (error) {
    return { message: await errorMessage(error) };
  }
}

export async function submitTemplate(
  id: string,
  _state: FormState,
  form: FormData,
): Promise<FormState> {
  const actor = await requireMember();
  try {
    await saveTemplate(actor, id, form.get('name'));
    revalidatePath('/brand-kits');
    return { ok: true, message: 'Brand kit saved.' };
  } catch (error) {
    return { message: await errorMessage(error) };
  }
}

export async function updateWorkspace(_state: FormState, form: FormData): Promise<FormState> {
  const actor = await requireMember();
  try {
    const name = parse(z.string().trim().min(1).max(80), form.get('workspace'));
    const logo = selectedFile(form, 'logo');
    if (logo || form.get('removeLogo') === 'on') await saveLogo(actor, null, logo);
    await renameWorkspace(actor, name);
    revalidatePath('/', 'layout');
    return { ok: true, message: 'Workspace updated.' };
  } catch (error) {
    return { message: await errorMessage(error) };
  }
}

export async function removeWorkspace(_state: FormState, form: FormData): Promise<FormState> {
  const actor = await requireMember();
  try {
    await deleteWorkspace(actor, form.get('confirmation'));
  } catch (error) {
    return { message: await errorMessage(error) };
  }
  await signOut();
  return {};
}

export async function clearUnread() {
  const actor = await requireMember();
  await markRead(actor);
  revalidatePath('/', 'layout');
}

import { z } from 'zod';
import { DomainError } from './errors';
import { brandColor } from './colour';
import { slotInput } from './slots';

export const idInput = z.uuid();
export const emailInput = z.string().trim().toLowerCase().max(254).pipe(z.email());
const passwordInput = z.string().min(12).max(128);
export const signupInput = z.object({
  name: z.string().trim().min(1).max(80),
  workspace: z.string().trim().min(1).max(80),
  email: emailInput,
  password: passwordInput,
});
export const loginInput = z.object({
  email: emailInput,
  password: z.string().min(1).max(128),
});
export const requestInput = z.object({
  title: z.string().trim().min(1).max(120),
  clientName: z.string().trim().min(1).max(80),
  contactName: z.string().trim().min(1).max(80),
  message: z.string().trim().max(1600),
  brandColor,
  dueDate: z.iso.date().or(z.literal('')),
  slots: z.array(slotInput).min(1).max(30).superRefine((slots, ctx) => {
    const ids = slots.flatMap(({ id }) => id ? [id] : []);
    if (ids.length !== new Set(ids).size) ctx.addIssue({ code: 'custom', message: 'Each slot must be unique' });
  }),
});

export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new DomainError('INVALID_INPUT', result.error.issues[0]?.message);
  return result.data;
}
import { DomainError } from '@/domain/errors';

function object(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' ? value as Record<string, unknown> : undefined;
}

export function databaseErrorInfo(error: unknown) {
  const root = object(error);
  const meta = object(root?.meta);
  const adapter = object(meta?.driverAdapterError);
  const cause = object(adapter?.cause) ?? root;
  const code = typeof cause?.originalCode === 'string' ? cause.originalCode : cause?.code;
  const message = typeof cause?.originalMessage === 'string' ? cause.originalMessage : '';
  const index = object(cause?.constraint)?.index ?? cause?.constraint;
  return { code, index, message };
}

export function mapDatabaseError(error: unknown) {
  if (error instanceof DomainError) return error;
  const { code, index, message } = databaseErrorInfo(error);
  if (code === '23505' && (index === 'ShareLink_one_active' || message.includes('"ShareLink_one_active"'))) {
    return new DomainError('LINK_CONFLICT');
  }
  if (code === 'P0001' && message.includes('dropdesk_slot_locked')) {
    return new DomainError('SLOT_LOCKED');
  }
  if (code === '23514' || code === '23503' || code === 'P0001') {
    return new DomainError('INVALID_INPUT');
  }
  if (object(error)?.code === 'P2025') return new DomainError('NOT_FOUND');
  return error instanceof Error ? error : new Error('Unexpected database failure');
}
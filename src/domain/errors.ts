export type ErrorCode =
  | 'INVALID_INPUT' | 'NOT_FOUND' | 'UNAUTHORIZED' | 'DUPLICATE_EMAIL'
  | 'INVALID_LOGIN' | 'THROTTLED' | 'LINK_CLOSED' | 'LINK_CONFLICT'
  | 'SLOT_LOCKED' | 'STALE_VERSION' | 'ALREADY_REVIEWED'
  | 'QUOTA_EXCEEDED' | 'REQUEST_LIMIT' | 'FILE_SIZE' | 'FILE_TYPE'
  | 'UPLOAD_EXPIRED' | 'UPLOAD_MISSING' | 'WORKSPACE_DELETING';

export class DomainError extends Error {
  constructor(readonly code: ErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'DomainError';
  }
}
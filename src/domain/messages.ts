import type { ErrorCode } from './errors';

export const messages: Record<ErrorCode, string> = {
  INVALID_INPUT: 'Check the highlighted details and try again.',
  NOT_FOUND: 'We couldn’t find that file or request.',
  UNAUTHORIZED: 'Sign in to continue.',
  DUPLICATE_EMAIL: 'An account already uses this email address. Try signing in.',
  INVALID_LOGIN: 'Check your email address and password.',
  THROTTLED: 'There have been too many attempts. Try again in a few minutes.',
  LINK_CLOSED: 'This link is closed. Ask the agency for a new link.',
  LINK_CONFLICT: 'The link changed. Refresh the request and try again.',
  SLOT_LOCKED: 'This slot already has an accepted file.',
  STALE_VERSION: 'A newer file was uploaded. Review it before accepting.',
  ALREADY_REVIEWED: 'This version has already been reviewed. Refresh the request to see its state.',
  QUOTA_EXCEEDED: 'This workspace has reached its storage limit.',
  REQUEST_LIMIT: 'This workspace has reached its open request limit. Close a request to open another.',
  FILE_SIZE: 'That file is outside this slot’s size limit.',
  FILE_TYPE: 'This slot needs a different file type.',
  UPLOAD_EXPIRED: 'That upload timed out. Try uploading the file again.',
  UPLOAD_MISSING: 'The upload hasn’t arrived. Try uploading the file again.',
  WORKSPACE_DELETING: 'This workspace is being deleted.',
};

export type FormState = { message?: string; ok?: boolean };
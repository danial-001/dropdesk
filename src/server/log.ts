type Event = 'request.failed' | 'storage.cleanup_failed' | 'sweep.finished' | 'database.unavailable';

export function log(level: 'info' | 'error', event: Event, requestId?: string) {
  const id = requestId && /^[0-9a-f-]{36}$/i.test(requestId) ? requestId : undefined;
  // Free-form messages, URLs, headers and exception objects are deliberately excluded.
  console[level](JSON.stringify({ level, event, requestId: id, time: new Date().toISOString() }));
}

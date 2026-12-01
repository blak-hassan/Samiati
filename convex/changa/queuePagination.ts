// Cursors bind to the authenticated queue scope; changing filters must start
// a fresh traversal. The nested cursor is still issued and checked by Convex.
export function readQueueCursor(cursor: string | null, scope: string, segments: number) {
  if (cursor === null) return { segment: 0, cursor: null as string | null };
  try {
    const value = JSON.parse(cursor) as {
      v: unknown;
      scope: unknown;
      segment: unknown;
      cursor: unknown;
    };
    if (
      value.v !== 1 ||
      value.scope !== scope ||
      !Number.isSafeInteger(value.segment) ||
      (value.segment as number) < 0 ||
      (value.segment as number) >= segments ||
      (value.cursor !== null && typeof value.cursor !== 'string')
    )
      throw new Error();
    return { segment: value.segment as number, cursor: value.cursor as string | null };
  } catch {
    throw new Error('Queue cursor does not match this account and selection');
  }
}

export function writeQueueCursor(scope: string, segment: number, cursor: string | null) {
  return JSON.stringify({ v: 1, scope, segment, cursor });
}

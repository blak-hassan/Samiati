import { NextRequest, NextResponse } from 'next/server';

/**
 * Wikipedia and Commons enrichment is deferred. Keep the route handler so
 * existing callers receive a controlled response, but do not construct a
 * Convex client, touch a limiter, or contact an external service here.
 */
export function GET(_request: NextRequest) {
  void _request;
  return NextResponse.json(
    { error: 'Related content is unavailable' },
    {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    }
  );
}

import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  // A browser return is not a verified payment. Show help and discard return parameters.
  return NextResponse.redirect(new URL('/checkout', request.url));
}

export async function POST() {
  // Explicitly reject delivery while billing is paused; never falsely acknowledge a processed event.
  return NextResponse.json({ error: 'Payment webhooks are unavailable' }, { status: 503 });
}

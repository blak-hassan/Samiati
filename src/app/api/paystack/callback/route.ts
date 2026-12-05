import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  // A browser return is not a verified payment. Show help and discard return parameters.
  return NextResponse.redirect(new URL('/checkout', request.url));
}

export async function POST(request: NextRequest) {
  try {
    await request.json();

    // Paystack sends webhook events here
    // Verify the webhook signature in production

    return NextResponse.json({ status: 'ok' });
  } catch (error) {
    console.error('Paystack webhook error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

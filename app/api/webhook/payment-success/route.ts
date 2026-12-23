import { NextResponse } from 'next/server'
import { processPaymentWebhook, SIGNATURE_HEADER } from '@/lib/payments'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  // The raw body must be verified byte-for-byte, so read it as text before parsing.
  const rawBody = await request.text()
  if (rawBody.length > 64 * 1024) return NextResponse.json({ error: 'Payload too large' }, { status: 413 })
  try {
    const result = await processPaymentWebhook(rawBody, request.headers.get(SIGNATURE_HEADER))
    return NextResponse.json(result.body, { status: result.httpStatus })
  } catch (error) {
    console.error('Webhook processing failed', error)
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}

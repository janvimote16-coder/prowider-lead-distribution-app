import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createPendingPayment, PaymentError } from '@/lib/payments'

export const dynamic = 'force-dynamic'

const subscribeSchema = z.object({ provider_id: z.number().int().positive() })

export async function POST(request: Request) {
  const parsed = subscribeSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'provider_id (positive integer) is required' }, { status: 400 })
  }
  try {
    const payment = await createPendingPayment(parsed.data.provider_id)
    return NextResponse.json(
      {
        payment_reference: payment.reference,
        provider_id: payment.providerId,
        amount_cents: payment.amountCents,
        currency: payment.currency,
        status: payment.status,
        message: 'Pending payment created. The subscription activates only after a verified payment webhook.',
      },
      { status: 201 },
    )
  } catch (error) {
    if (error instanceof PaymentError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('Subscribe failed', error)
    return NextResponse.json({ error: 'Could not create payment' }, { status: 500 })
  }
}

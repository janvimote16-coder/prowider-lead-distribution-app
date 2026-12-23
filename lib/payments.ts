import 'server-only'
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { db } from './db'
import { ensureDatabase } from './db/bootstrap'
import { paymentEvents, payments, providers } from './db/schema'
import { DEFAULT_MONTHLY_QUOTA, SUBSCRIPTION_CURRENCY, SUBSCRIPTION_PRICE_CENTS } from './rules'
import { paymentWebhookSchema } from './validation'
import { retryPendingAllocations } from './distribution'

export const SIGNATURE_HEADER = 'x-prowider-signature'

export function getWebhookSecret() {
  const secret = process.env.WEBHOOK_SECRET
  return secret && secret.length >= 16 ? secret : null
}

export function signPayload(rawBody: string, secret: string) {
  return `sha256=${createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex')}`
}

export function verifySignature(rawBody: string, header: string | null, secret: string) {
  if (!header) return false
  const expected = Buffer.from(signPayload(rawBody, secret), 'utf8')
  const received = Buffer.from(header.trim(), 'utf8')
  return expected.length === received.length && timingSafeEqual(expected, received)
}

export class PaymentError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}

/** Creates a pending payment. Nothing is activated here; only a signed webhook can do that. */
export async function createPendingPayment(providerId: number) {
  await ensureDatabase()
  const [provider] = await db.select({ id: providers.id }).from(providers).where(eq(providers.id, providerId))
  if (!provider) throw new PaymentError('Provider not found', 404)
  const [payment] = await db
    .insert(payments)
    .values({
      providerId,
      reference: `pay_${randomUUID()}`,
      amountCents: SUBSCRIPTION_PRICE_CENTS,
      currency: SUBSCRIPTION_CURRENCY,
      status: 'pending',
    })
    .returning()
  return payment
}

export type WebhookResult = { httpStatus: number; body: Record<string, unknown> }

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export async function processPaymentWebhook(rawBody: string, signatureHeader: string | null): Promise<WebhookResult> {
  await ensureDatabase()
  const secret = getWebhookSecret()
  if (!secret) {
    return { httpStatus: 503, body: { error: 'Webhook secret is not configured; refusing to process events.' } }
  }

  const parsedJson = safeJson(rawBody)

  if (!verifySignature(rawBody, signatureHeader, secret)) {
    // event_id is intentionally left NULL so an attacker cannot "burn" a real event id.
    await db.insert(paymentEvents).values({
      eventId: null,
      eventType: null,
      signatureValid: false,
      outcome: 'rejected_invalid_signature',
      payload: parsedJson,
    })
    return { httpStatus: 401, body: { error: 'Invalid webhook signature' } }
  }

  const parsed = paymentWebhookSchema.safeParse(parsedJson)
  if (!parsed.success) {
    await db.insert(paymentEvents).values({
      eventId: null,
      signatureValid: true,
      outcome: 'rejected_invalid_payload',
      payload: parsedJson,
    })
    return { httpStatus: 400, body: { error: 'Invalid webhook payload' } }
  }
  const event = parsed.data

  const result = await db.transaction(async (tx) => {
    const [recorded] = await tx
      .insert(paymentEvents)
      .values({
        eventId: event.event_id,
        eventType: event.type,
        paymentReference: event.data.payment_reference,
        providerId: event.data.provider_id,
        signatureValid: true,
        outcome: 'processing',
        payload: event,
      })
      .onConflictDoNothing({ target: paymentEvents.eventId })
      .returning({ id: paymentEvents.id })

    if (!recorded) {
      return { httpStatus: 200, body: { status: 'duplicate_ignored', event_id: event.event_id }, quotaReset: false }
    }

    const finish = async (outcome: string, httpStatus: number, extra: Record<string, unknown> = {}, quotaReset = false) => {
      await tx.update(paymentEvents).set({ outcome }).where(eq(paymentEvents.id, recorded.id))
      return { httpStatus, body: { status: outcome, event_id: event.event_id, ...extra }, quotaReset }
    }

    const [payment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.reference, event.data.payment_reference))
      .for('update')

    if (!payment) return finish('rejected_unknown_payment', 404)
    if (
      payment.providerId !== event.data.provider_id ||
      payment.amountCents !== event.data.amount_cents ||
      payment.currency !== event.data.currency.toUpperCase()
    ) {
      return finish('rejected_payment_mismatch', 400)
    }
    if (payment.status !== 'pending') return finish(`ignored_payment_already_${payment.status}`, 200)

    if (event.type === 'payment.failed') {
      await tx.update(payments).set({ status: 'failed', updatedAt: new Date() }).where(eq(payments.id, payment.id))
      await tx
        .update(providers)
        .set({ subscriptionStatus: 'payment_failed' })
        .where(eq(providers.id, payment.providerId))
      return finish('processed_payment_failed', 200, { provider_id: payment.providerId })
    }

    await tx.update(payments).set({ status: 'success', updatedAt: new Date() }).where(eq(payments.id, payment.id))
    await tx
      .update(providers)
      .set({
        active: true,
        subscriptionStatus: 'active',
        subscriptionActivatedAt: new Date(),
        monthlyQuota: DEFAULT_MONTHLY_QUOTA,
        leadsReceived: 0,
        quotaResetAt: new Date(),
      })
      .where(eq(providers.id, payment.providerId))
    return finish('processed_payment_success', 200, { provider_id: payment.providerId, quota_reset_to: DEFAULT_MONTHLY_QUOTA }, true)
  })

  if (result.quotaReset) {
    try {
      const retry = await retryPendingAllocations()
      ;(result.body as Record<string, unknown>).pending_leads_allocated = retry.allocated
    } catch (error) {
      console.error('Pending allocation retry after payment failed', error)
    }
  }

  return { httpStatus: result.httpStatus, body: result.body }
}

/** Server-side helper used by the protected test tools to emit a correctly signed event. */
export function buildSignedEvent(
  payment: typeof payments.$inferSelect,
  type: 'payment.success' | 'payment.failed',
  options: { eventId?: string; tamperSignature?: boolean } = {},
) {
  const secret = getWebhookSecret()
  if (!secret) throw new PaymentError('WEBHOOK_SECRET is not configured (min 16 characters)', 503)
  const rawBody = JSON.stringify({
    event_id: options.eventId ?? `evt_${randomUUID()}`,
    type,
    data: {
      payment_reference: payment.reference,
      provider_id: payment.providerId,
      amount_cents: payment.amountCents,
      currency: payment.currency,
    },
  })
  const signature = options.tamperSignature
    ? signPayload(rawBody, `${secret}-wrong`)
    : signPayload(rawBody, secret)
  return { rawBody, signature }
}

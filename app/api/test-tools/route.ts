import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { isAdminRequest } from '@/lib/admin'
import { db } from '@/lib/db'
import { ensureDatabase } from '@/lib/db/bootstrap'
import { providers } from '@/lib/db/schema'
import { retryPendingAllocations } from '@/lib/distribution'
import { isNotificationFailureSimulated, retryFailedNotifications, setNotificationFailureSimulated } from '@/lib/notifications'
import { buildSignedEvent, createPendingPayment, getWebhookSecret, PaymentError, processPaymentWebhook } from '@/lib/payments'
import { getFailedNotifications, getPendingLeads, getProvidersOverview, getRecentPaymentActivity } from '@/lib/queries'

export const dynamic = 'force-dynamic'

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('verify') }),
  z.object({ action: z.literal('quotas') }),
  z.object({ action: z.literal('pending') }),
  z.object({ action: z.literal('retry') }),
  z.object({ action: z.literal('payment-activity') }),
  z.object({ action: z.literal('simulate-payment'), providerId: z.number().int().positive(), outcome: z.enum(['success', 'failed']) }),
  z.object({ action: z.literal('duplicate-webhook'), providerId: z.number().int().positive() }),
  z.object({ action: z.literal('invalid-signature'), providerId: z.number().int().positive() }),
  z.object({ action: z.literal('deactivate-provider'), providerId: z.number().int().positive() }),
  z.object({ action: z.literal('notification-failure-mode'), enabled: z.boolean() }),
])

async function providerSnapshot(providerId: number) {
  const [p] = await db
    .select({
      id: providers.id,
      name: providers.name,
      active: providers.active,
      subscriptionStatus: providers.subscriptionStatus,
      leadsReceived: providers.leadsReceived,
      monthlyQuota: providers.monthlyQuota,
    })
    .from(providers)
    .where(eq(providers.id, providerId))
  if (!p) throw new PaymentError('Provider not found', 404)
  return { ...p, remainingQuota: p.monthlyQuota - p.leadsReceived }
}

export async function POST(request: Request) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: 'Invalid admin password' }, { status: 401 })

  const parsed = actionSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  const input = parsed.data

  try {
    await ensureDatabase()
    switch (input.action) {
      case 'verify':
        return NextResponse.json({
          ok: true,
          webhookSecretConfigured: Boolean(getWebhookSecret()),
          notificationFailureSimulated: await isNotificationFailureSimulated(),
        })
      case 'quotas':
        return NextResponse.json({ providers: await getProvidersOverview() })
      case 'pending':
        return NextResponse.json({ pendingLeads: await getPendingLeads(), openNotifications: await getFailedNotifications() })
      case 'payment-activity':
        return NextResponse.json(await getRecentPaymentActivity())
      case 'retry': {
        const allocations = await retryPendingAllocations()
        const notifications = await retryFailedNotifications()
        return NextResponse.json({
          allocations: { attempted: allocations.attempted, allocated: allocations.allocated, stillPending: allocations.stillPending },
          notifications,
        })
      }
      case 'simulate-payment': {
        const before = await providerSnapshot(input.providerId)
        const payment = await createPendingPayment(input.providerId)
        const { rawBody, signature } = buildSignedEvent(payment, input.outcome === 'success' ? 'payment.success' : 'payment.failed')
        const webhook = await processPaymentWebhook(rawBody, signature)
        return NextResponse.json({ paymentReference: payment.reference, webhook, before, after: await providerSnapshot(input.providerId) })
      }
      case 'duplicate-webhook': {
        const before = await providerSnapshot(input.providerId)
        const payment = await createPendingPayment(input.providerId)
        const { rawBody, signature } = buildSignedEvent(payment, 'payment.success')
        const first = await processPaymentWebhook(rawBody, signature)
        const afterFirst = await providerSnapshot(input.providerId)
        const [second, third] = await Promise.all([
          processPaymentWebhook(rawBody, signature),
          processPaymentWebhook(rawBody, signature),
        ])
        return NextResponse.json({
          paymentReference: payment.reference,
          before,
          firstDelivery: first,
          afterFirst,
          duplicateDeliveries: [second, third],
          afterDuplicates: await providerSnapshot(input.providerId),
        })
      }
      case 'invalid-signature': {
        const before = await providerSnapshot(input.providerId)
        const payment = await createPendingPayment(input.providerId)
        const { rawBody, signature } = buildSignedEvent(payment, 'payment.success', { tamperSignature: true })
        const webhook = await processPaymentWebhook(rawBody, signature)
        return NextResponse.json({ paymentReference: payment.reference, paymentStillPending: true, webhook, before, after: await providerSnapshot(input.providerId) })
      }
      case 'deactivate-provider': {
        await db
          .update(providers)
          .set({ active: false, subscriptionStatus: 'expired' })
          .where(eq(providers.id, input.providerId))
        return NextResponse.json({
          provider: await providerSnapshot(input.providerId),
          note: 'Provider deactivated. Only a verified payment webhook can reactivate it.',
        })
      }
      case 'notification-failure-mode':
        await setNotificationFailureSimulated(input.enabled)
        return NextResponse.json({ notificationFailureSimulated: input.enabled })
    }
  } catch (error) {
    if (error instanceof PaymentError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('Test tool action failed', error)
    return NextResponse.json({ error: 'Action failed' }, { status: 500 })
  }
}

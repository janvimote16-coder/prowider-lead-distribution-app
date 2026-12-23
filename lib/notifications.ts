import 'server-only'
import { and, eq, inArray, lt, or, sql } from 'drizzle-orm'
import { db } from './db'
import { ensureDatabase } from './db/bootstrap'
import { appSettings, notifications } from './db/schema'

export const NOTIFICATION_FAILURE_KEY = 'simulate_notification_failure'

export async function isNotificationFailureSimulated() {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, NOTIFICATION_FAILURE_KEY))
  return row?.value === 'true'
}

export async function setNotificationFailureSimulated(enabled: boolean) {
  await ensureDatabase()
  await db
    .insert(appSettings)
    .values({ key: NOTIFICATION_FAILURE_KEY, value: String(enabled) })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: String(enabled), updatedAt: new Date() } })
}

/** Stand-in for an SMS/email provider call. Fails on demand so retry can be exercised. */
async function sendToProvider(failureSimulated: boolean) {
  if (failureSimulated) throw new Error('Simulated notification gateway failure')
}

/**
 * Delivers notifications that already exist for committed assignments. Each row is
 * claimed with a conditional UPDATE so concurrent retries never double-send, and a
 * failure only marks the notification failed — the lead and assignments stay intact.
 */
export async function deliverNotifications(ids: number[]) {
  const summary = { sent: 0, failed: 0, skipped: 0 }
  if (ids.length === 0) return summary

  let failureSimulated = false
  try {
    failureSimulated = await isNotificationFailureSimulated()
  } catch {
    failureSimulated = false
  }

  for (const id of ids) {
    try {
      const [claimed] = await db
        .update(notifications)
        .set({ status: 'sending', attempts: sql`${notifications.attempts} + 1`, updatedAt: new Date() })
        .where(
          and(
            eq(notifications.id, id),
            or(
              inArray(notifications.status, ['pending', 'failed']),
              and(eq(notifications.status, 'sending'), lt(notifications.updatedAt, sql`now() - interval '1 minute'`)),
            ),
          ),
        )
        .returning({ id: notifications.id })
      if (!claimed) {
        summary.skipped++
        continue
      }
      try {
        await sendToProvider(failureSimulated)
        await db
          .update(notifications)
          .set({ status: 'sent', sentAt: new Date(), lastError: null, updatedAt: new Date() })
          .where(eq(notifications.id, id))
        summary.sent++
      } catch (error) {
        await db
          .update(notifications)
          .set({
            status: 'failed',
            lastError: error instanceof Error ? error.message : 'Unknown error',
            updatedAt: new Date(),
          })
          .where(eq(notifications.id, id))
        summary.failed++
      }
    } catch (error) {
      console.error('Notification delivery error', id, error)
      summary.failed++
    }
  }
  return summary
}

export async function retryFailedNotifications() {
  await ensureDatabase()
  const rows = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(
      or(
        inArray(notifications.status, ['pending', 'failed']),
        and(eq(notifications.status, 'sending'), lt(notifications.updatedAt, sql`now() - interval '1 minute'`)),
      ),
    )
  const summary = await deliverNotifications(rows.map((r) => r.id))
  return { attempted: rows.length, ...summary }
}

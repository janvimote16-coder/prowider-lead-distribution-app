import 'server-only'
import { and, asc, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm'
import { db } from './db'
import { ensureDatabase } from './db/bootstrap'
import { leadAssignments, leads, notifications, paymentEvents, payments, providerServices, providers, services } from './db/schema'
import type { ServiceName } from './rules'

export async function getProvidersOverview(service?: ServiceName) {
  await ensureDatabase()
  const rows = await db
    .select({
      id: providers.id,
      name: providers.name,
      monthlyQuota: providers.monthlyQuota,
      leadsReceived: providers.leadsReceived,
      active: providers.active,
      subscriptionStatus: providers.subscriptionStatus,
      quotaResetAt: providers.quotaResetAt,
      services: sql<string[]>`coalesce((
        select array_agg(s.name order by s.name) from ${providerServices} ps
        join ${services} s on s.id = ps.service_id where ps.provider_id = "providers"."id"
      ), '{}')`,
      totalLeads: sql<number>`(select count(*)::int from ${leadAssignments} la where la.provider_id = "providers"."id")`,
    })
    .from(providers)
    .orderBy(asc(providers.id))

  return rows
    .filter((p) => !service || p.services.includes(service))
    .map((p) => ({ ...p, remainingQuota: Math.max(p.monthlyQuota - p.leadsReceived, 0) }))
}

export async function getProviderLeads(
  providerId: number,
  opts: { search?: string; service?: ServiceName; page: number; pageSize: number },
) {
  await ensureDatabase()
  const filters = [eq(leadAssignments.providerId, providerId)]
  if (opts.service) filters.push(eq(leads.serviceType, opts.service))
  if (opts.search) {
    const term = `%${opts.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`
    filters.push(
      or(ilike(leads.customerName, term), ilike(leads.mobileNumber, term), ilike(leads.city, term), ilike(leads.description, term))!,
    )
  }
  const where = and(...filters)

  const [{ total }] = await db
    .select({ total: count() })
    .from(leadAssignments)
    .innerJoin(leads, eq(leads.id, leadAssignments.leadId))
    .where(where)

  const pageCount = Math.max(Math.ceil(total / opts.pageSize), 1)
  const page = Math.min(Math.max(opts.page, 1), pageCount)

  const items = await db
    .select({
      leadId: leads.id,
      customerName: leads.customerName,
      mobileNumber: leads.mobileNumber,
      city: leads.city,
      serviceType: leads.serviceType,
      description: leads.description,
      createdAt: leads.createdAt,
      assignedAt: leadAssignments.createdAt,
      assignmentType: leadAssignments.assignmentType,
      notificationStatus: notifications.status,
    })
    .from(leadAssignments)
    .innerJoin(leads, eq(leads.id, leadAssignments.leadId))
    .leftJoin(
      notifications,
      and(eq(notifications.leadId, leadAssignments.leadId), eq(notifications.providerId, leadAssignments.providerId)),
    )
    .where(where)
    .orderBy(desc(leadAssignments.createdAt), desc(leads.id))
    .limit(opts.pageSize)
    .offset((page - 1) * opts.pageSize)

  return { items, total, page, pageCount, pageSize: opts.pageSize }
}

export async function getSystemStats() {
  await ensureDatabase()
  const [row] = await db
    .select({
      totalLeads: sql<number>`(select count(*)::int from ${leads})`,
      allocatedLeads: sql<number>`(select count(*)::int from ${leads} where status = 'allocated')`,
      pendingLeads: sql<number>`(select count(*)::int from ${leads} where status = 'pending_allocation')`,
      totalAssignments: sql<number>`(select count(*)::int from ${leadAssignments})`,
      failedNotifications: sql<number>`(select count(*)::int from ${notifications} where status = 'failed')`,
      remainingQuota: sql<number>`(select coalesce(sum(greatest(monthly_quota - leads_received, 0)), 0)::int from ${providers} where active)`,
    })
    .from(sql`(select 1) as one`)
  return row
}

export async function getPendingLeads() {
  await ensureDatabase()
  return db
    .select({
      id: leads.id,
      customerName: leads.customerName,
      mobileNumber: leads.mobileNumber,
      serviceType: leads.serviceType,
      pendingReason: leads.pendingReason,
      createdAt: leads.createdAt,
    })
    .from(leads)
    .where(eq(leads.status, 'pending_allocation'))
    .orderBy(asc(leads.createdAt))
    .limit(100)
}

export async function getFailedNotifications() {
  await ensureDatabase()
  return db
    .select({
      id: notifications.id,
      leadId: notifications.leadId,
      providerId: notifications.providerId,
      status: notifications.status,
      attempts: notifications.attempts,
      lastError: notifications.lastError,
    })
    .from(notifications)
    .where(inArray(notifications.status, ['failed', 'pending']))
    .limit(100)
}

export async function getRecentPaymentActivity() {
  await ensureDatabase()
  const [events, recentPayments] = await Promise.all([
    db
      .select({
        id: paymentEvents.id,
        eventId: paymentEvents.eventId,
        eventType: paymentEvents.eventType,
        providerId: paymentEvents.providerId,
        signatureValid: paymentEvents.signatureValid,
        outcome: paymentEvents.outcome,
        receivedAt: paymentEvents.receivedAt,
      })
      .from(paymentEvents)
      .orderBy(desc(paymentEvents.id))
      .limit(10),
    db.select().from(payments).orderBy(desc(payments.id)).limit(10),
  ])
  return { events, payments: recentPayments }
}

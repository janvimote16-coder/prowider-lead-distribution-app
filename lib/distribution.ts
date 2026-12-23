import 'server-only'
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { db, isUniqueViolation, type Tx } from './db'
import { ensureDatabase } from './db/bootstrap'
import { leadAssignments, leads, notifications, providers, rotationState } from './db/schema'
import { DISTRIBUTION_RULES, LEADS_PER_REQUEST, type ServiceName } from './rules'
import { deliverNotifications } from './notifications'
import type { LeadInput } from './validation'

export class DuplicateLeadError extends Error {
  constructor() {
    super('You have already submitted an enquiry for this service.')
    this.name = 'DuplicateLeadError'
  }
}

export type AllocationResult =
  | { status: 'allocated'; leadId: number; providerIds: number[]; notificationIds: number[] }
  | { status: 'pending_allocation'; leadId: number; reason: string }

type LeadRow = typeof leads.$inferSelect

/**
 * Runs inside the caller's transaction. Lock order is always:
 * lead row -> rotation_state row for the service -> provider rows in ascending id.
 * A consistent order across services prevents deadlocks when services share providers.
 */
async function allocateInTx(tx: Tx, lead: LeadRow): Promise<AllocationResult> {
  const service = lead.serviceType as ServiceName
  const rule = DISTRIBUTION_RULES[service]
  if (!rule) throw new Error(`No distribution rule for ${lead.serviceType}`)

  const [rotation] = await tx
    .select()
    .from(rotationState)
    .where(eq(rotationState.serviceType, service))
    .for('update')
  if (!rotation) throw new Error(`Rotation state missing for ${service}`)

  const candidateIds = [...new Set([...rule.mandatory, ...rule.rotationPool])].sort((a, b) => a - b)
  const rows = await tx
    .select({
      id: providers.id,
      name: providers.name,
      active: providers.active,
      leadsReceived: providers.leadsReceived,
      monthlyQuota: providers.monthlyQuota,
    })
    .from(providers)
    .where(inArray(providers.id, candidateIds))
    .orderBy(asc(providers.id))
    .for('update')
  const byId = new Map(rows.map((r) => [r.id, r]))

  const markPending = async (reason: string): Promise<AllocationResult> => {
    await tx
      .update(leads)
      .set({ status: 'pending_allocation', pendingReason: reason })
      .where(eq(leads.id, lead.id))
    return { status: 'pending_allocation', leadId: lead.id, reason }
  }

  const mandatoryProblems: string[] = []
  for (const id of rule.mandatory) {
    const p = byId.get(id)
    if (!p) mandatoryProblems.push(`Mandatory Provider ${id} does not exist`)
    else if (!p.active) mandatoryProblems.push(`Mandatory ${p.name} is inactive`)
    else if (p.leadsReceived >= p.monthlyQuota)
      mandatoryProblems.push(`Mandatory ${p.name} has reached its monthly quota (${p.leadsReceived}/${p.monthlyQuota})`)
  }
  if (mandatoryProblems.length > 0) return markPending(mandatoryProblems.join('; '))

  const needed = LEADS_PER_REQUEST - rule.mandatory.length
  const pool = rule.rotationPool
  const picked: number[] = []
  let lastPickedIndex = -1
  for (let step = 0; step < pool.length && picked.length < needed; step++) {
    const index = (rotation.nextIndex + step) % pool.length
    const p = byId.get(pool[index])
    if (!p || !p.active || p.leadsReceived >= p.monthlyQuota) continue
    if (rule.mandatory.includes(p.id) || picked.includes(p.id)) continue
    picked.push(p.id)
    lastPickedIndex = index
  }
  if (picked.length < needed) {
    return markPending(
      `Only ${picked.length} of ${needed} rotation providers are active with remaining quota (pool: ${pool
        .map((id) => `Provider ${id}`)
        .join(', ')})`,
    )
  }

  const selected = [...rule.mandatory, ...picked]

  // Atomic, guarded increment: the WHERE clause re-checks quota and active status.
  const incremented = await tx
    .update(providers)
    .set({ leadsReceived: sql`${providers.leadsReceived} + 1` })
    .where(
      and(
        inArray(providers.id, selected),
        eq(providers.active, true),
        sql`${providers.leadsReceived} < ${providers.monthlyQuota}`,
      ),
    )
    .returning({ id: providers.id })
  if (incremented.length !== LEADS_PER_REQUEST) {
    throw new Error('Quota guard failed during allocation; transaction rolled back')
  }

  await tx.insert(leadAssignments).values(
    selected.map((providerId) => ({
      leadId: lead.id,
      providerId,
      assignmentType: rule.mandatory.includes(providerId) ? 'mandatory' : 'rotation',
    })),
  )

  const createdNotifications = await tx
    .insert(notifications)
    .values(selected.map((providerId) => ({ leadId: lead.id, providerId, status: 'pending' })))
    .onConflictDoNothing()
    .returning({ id: notifications.id })

  await tx
    .update(rotationState)
    .set({ nextIndex: (lastPickedIndex + 1) % pool.length, updatedAt: new Date() })
    .where(eq(rotationState.serviceType, service))

  await tx
    .update(leads)
    .set({ status: 'allocated', pendingReason: null, allocatedAt: new Date() })
    .where(eq(leads.id, lead.id))

  return {
    status: 'allocated',
    leadId: lead.id,
    providerIds: selected,
    notificationIds: createdNotifications.map((n) => n.id),
  }
}

export async function createLead(input: LeadInput) {
  await ensureDatabase()
  let result: AllocationResult
  let lead: LeadRow
  try {
    ;({ lead, result } = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(leads)
        .values({
          customerName: input.customerName,
          mobileNumber: input.mobileNumber,
          city: input.city,
          serviceType: input.serviceType,
          description: input.description,
          status: 'pending_allocation',
        })
        .returning()
      const allocation = await allocateInTx(tx, inserted)
      return { lead: inserted, result: allocation }
    }))
  } catch (error) {
    if (isUniqueViolation(error, 'leads_mobile_service_unique')) throw new DuplicateLeadError()
    throw error
  }

  if (result.status === 'allocated') await deliverNotifications(result.notificationIds)
  return { lead, allocation: result }
}

export async function retryPendingAllocations() {
  await ensureDatabase()
  const pending = await db
    .select({ id: leads.id })
    .from(leads)
    .where(eq(leads.status, 'pending_allocation'))
    .orderBy(asc(leads.createdAt), asc(leads.id))

  const results: AllocationResult[] = []
  for (const { id } of pending) {
    const result = await db.transaction(async (tx) => {
      const [lead] = await tx.select().from(leads).where(eq(leads.id, id)).for('update')
      if (!lead || lead.status !== 'pending_allocation') return null
      return allocateInTx(tx, lead)
    })
    if (!result) continue
    if (result.status === 'allocated') await deliverNotifications(result.notificationIds)
    results.push(result)
  }

  return {
    attempted: results.length,
    allocated: results.filter((r) => r.status === 'allocated').length,
    stillPending: results.filter((r) => r.status === 'pending_allocation').length,
    results,
  }
}

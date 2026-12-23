import {
  boolean,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
  varchar,
} from 'drizzle-orm/pg-core'

export const services = pgTable('services', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const providers = pgTable('providers', {
  id: integer('id').primaryKey(),
  name: text('name').notNull().unique(),
  monthlyQuota: integer('monthly_quota').notNull().default(10),
  leadsReceived: integer('leads_received').notNull().default(0),
  active: boolean('active').notNull().default(true),
  subscriptionStatus: text('subscription_status').notNull().default('none'),
  subscriptionActivatedAt: timestamp('subscription_activated_at', { withTimezone: true }),
  quotaResetAt: timestamp('quota_reset_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const providerServices = pgTable(
  'provider_services',
  {
    providerId: integer('provider_id').notNull(),
    serviceId: integer('service_id').notNull(),
  },
  (t) => [primaryKey({ columns: [t.providerId, t.serviceId] })],
)

export const leads = pgTable(
  'leads',
  {
    id: serial('id').primaryKey(),
    customerName: text('customer_name').notNull(),
    mobileNumber: varchar('mobile_number', { length: 10 }).notNull(),
    city: text('city').notNull(),
    serviceType: text('service_type').notNull(),
    description: text('description').notNull(),
    status: text('status').notNull().default('pending_allocation'),
    pendingReason: text('pending_reason'),
    allocatedAt: timestamp('allocated_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique('leads_mobile_service_unique').on(t.mobileNumber, t.serviceType)],
)

export const leadAssignments = pgTable(
  'lead_assignments',
  {
    id: serial('id').primaryKey(),
    leadId: integer('lead_id').notNull(),
    providerId: integer('provider_id').notNull(),
    assignmentType: text('assignment_type').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique('lead_assignments_unique').on(t.leadId, t.providerId)],
)

export const rotationState = pgTable('rotation_state', {
  serviceType: text('service_type').primaryKey(),
  nextIndex: integer('next_index').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    leadId: integer('lead_id').notNull(),
    providerId: integer('provider_id').notNull(),
    channel: text('channel').notNull().default('sms'),
    status: text('status').notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique('notifications_lead_provider_unique').on(t.leadId, t.providerId)],
)

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  providerId: integer('provider_id').notNull(),
  reference: text('reference').notNull().unique(),
  amountCents: integer('amount_cents').notNull(),
  currency: text('currency').notNull().default('INR'),
  status: text('status').notNull().default('pending'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const paymentEvents = pgTable('payment_events', {
  id: serial('id').primaryKey(),
  eventId: text('event_id').unique(),
  eventType: text('event_type'),
  paymentReference: text('payment_reference'),
  providerId: integer('provider_id'),
  signatureValid: boolean('signature_valid').notNull(),
  outcome: text('outcome').notNull(),
  payload: jsonb('payload'),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
})

export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

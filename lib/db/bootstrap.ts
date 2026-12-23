import { pool } from './index'
import { PROVIDER_SEED, SERVICE_NAMES } from '../rules'

export const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS services (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS providers (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    monthly_quota INTEGER NOT NULL DEFAULT 10,
    leads_received INTEGER NOT NULL DEFAULT 0,
    active BOOLEAN NOT NULL DEFAULT true,
    subscription_status TEXT NOT NULL DEFAULT 'none',
    subscription_activated_at TIMESTAMPTZ,
    quota_reset_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT providers_quota_check CHECK (leads_received >= 0 AND leads_received <= monthly_quota)
  )`,
  `CREATE TABLE IF NOT EXISTS provider_services (
    provider_id INTEGER NOT NULL REFERENCES providers(id),
    service_id INTEGER NOT NULL REFERENCES services(id),
    PRIMARY KEY (provider_id, service_id)
  )`,
  `CREATE TABLE IF NOT EXISTS leads (
    id SERIAL PRIMARY KEY,
    customer_name TEXT NOT NULL,
    mobile_number VARCHAR(10) NOT NULL CHECK (mobile_number ~ '^[0-9]{10}$'),
    city TEXT NOT NULL,
    service_type TEXT NOT NULL REFERENCES services(name),
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_allocation' CHECK (status IN ('allocated', 'pending_allocation')),
    pending_reason TEXT,
    allocated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT leads_mobile_service_unique UNIQUE (mobile_number, service_type)
  )`,
  `CREATE INDEX IF NOT EXISTS leads_status_idx ON leads (status, created_at)`,
  `CREATE TABLE IF NOT EXISTS lead_assignments (
    id SERIAL PRIMARY KEY,
    lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    provider_id INTEGER NOT NULL REFERENCES providers(id),
    assignment_type TEXT NOT NULL CHECK (assignment_type IN ('mandatory', 'rotation')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT lead_assignments_unique UNIQUE (lead_id, provider_id)
  )`,
  `CREATE INDEX IF NOT EXISTS lead_assignments_provider_idx ON lead_assignments (provider_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS rotation_state (
    service_type TEXT PRIMARY KEY REFERENCES services(name),
    next_index INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    provider_id INTEGER NOT NULL REFERENCES providers(id),
    channel TEXT NOT NULL DEFAULT 'sms',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'failed')),
    attempts INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT notifications_lead_provider_unique UNIQUE (lead_id, provider_id)
  )`,
  `CREATE TABLE IF NOT EXISTS payments (
    id SERIAL PRIMARY KEY,
    provider_id INTEGER NOT NULL REFERENCES providers(id),
    reference TEXT NOT NULL UNIQUE,
    amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
    currency TEXT NOT NULL DEFAULT 'INR',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'success', 'failed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS payment_events (
    id SERIAL PRIMARY KEY,
    event_id TEXT UNIQUE,
    event_type TEXT,
    payment_reference TEXT,
    provider_id INTEGER,
    signature_valid BOOLEAN NOT NULL,
    outcome TEXT NOT NULL,
    payload JSONB,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
]

async function runBootstrap() {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    // Serializes schema creation + seeding across concurrent cold starts.
    await client.query('SELECT pg_advisory_xact_lock(724001)')
    for (const statement of SCHEMA_STATEMENTS) await client.query(statement)

    for (const name of SERVICE_NAMES) {
      await client.query('INSERT INTO services (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [name])
      await client.query(
        'INSERT INTO rotation_state (service_type, next_index) VALUES ($1, 0) ON CONFLICT (service_type) DO NOTHING',
        [name],
      )
    }

    for (const p of PROVIDER_SEED) {
      await client.query(
        `INSERT INTO providers (id, name, monthly_quota, leads_received, active)
         VALUES ($1, $2, 10, 0, true) ON CONFLICT (id) DO NOTHING`,
        [p.id, p.name],
      )
      for (const service of p.services) {
        await client.query(
          `INSERT INTO provider_services (provider_id, service_id)
           SELECT $1, id FROM services WHERE name = $2
           ON CONFLICT DO NOTHING`,
          [p.id, service],
        )
      }
    }

    await client.query(
      `INSERT INTO app_settings (key, value) VALUES ('simulate_notification_failure', 'false')
       ON CONFLICT (key) DO NOTHING`,
    )
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

const globalForBootstrap = globalThis as unknown as { prowiderBootstrap?: Promise<void> }

export function ensureDatabase(): Promise<void> {
  if (!globalForBootstrap.prowiderBootstrap) {
    globalForBootstrap.prowiderBootstrap = runBootstrap().catch((error) => {
      globalForBootstrap.prowiderBootstrap = undefined
      throw error
    })
  }
  return globalForBootstrap.prowiderBootstrap
}

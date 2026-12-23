import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

const globalForDb = globalThis as unknown as { prowiderPool?: Pool }

export const pool =
  globalForDb.prowiderPool ??
  new Pool({ connectionString: process.env.DATABASE_URL, max: 10 })

if (process.env.NODE_ENV !== 'production') globalForDb.prowiderPool = pool

export const db = drizzle(pool, { schema })

export type Db = typeof db
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  let current: unknown = error
  while (current && typeof current === 'object') {
    const e = current as { code?: string; constraint?: string; cause?: unknown }
    if (e.code === '23505') return constraint ? e.constraint === constraint : true
    current = e.cause
  }
  return false
}

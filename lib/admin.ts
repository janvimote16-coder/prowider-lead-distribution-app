import 'server-only'
import { createHash, timingSafeEqual } from 'node:crypto'

export const ADMIN_HEADER = 'x-admin-password'

function digest(value: string) {
  return createHash('sha256').update(value, 'utf8').digest()
}

export function isAdminRequest(request: Request) {
  const expected = process.env.ADMIN_PASSWORD
  if (!expected) return false
  const provided = request.headers.get(ADMIN_HEADER) ?? ''
  if (!provided) return false
  return timingSafeEqual(digest(provided), digest(expected))
}

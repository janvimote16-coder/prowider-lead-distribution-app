export const SERVICE_NAMES = ['Service 1', 'Service 2', 'Service 3'] as const
export type ServiceName = (typeof SERVICE_NAMES)[number]

export const LEADS_PER_REQUEST = 3
export const DEFAULT_MONTHLY_QUOTA = 10
export const SUBSCRIPTION_PRICE_CENTS = 99900
export const SUBSCRIPTION_CURRENCY = 'INR'

export const PROVIDER_SEED: { id: number; name: string; services: ServiceName[] }[] = [
  { id: 1, name: 'Provider 1', services: ['Service 1', 'Service 3'] },
  { id: 2, name: 'Provider 2', services: ['Service 1', 'Service 3'] },
  { id: 3, name: 'Provider 3', services: ['Service 1', 'Service 3'] },
  { id: 4, name: 'Provider 4', services: ['Service 1', 'Service 3'] },
  { id: 5, name: 'Provider 5', services: ['Service 2', 'Service 3'] },
  { id: 6, name: 'Provider 6', services: ['Service 2', 'Service 3'] },
  { id: 7, name: 'Provider 7', services: ['Service 2', 'Service 3'] },
  { id: 8, name: 'Provider 8', services: ['Service 2', 'Service 3'] },
]

/**
 * Each lead goes to `mandatory` providers plus enough rotation picks from
 * `rotationPool` to reach LEADS_PER_REQUEST. The pool order is the rotation order;
 * the current position is persisted per service in `rotation_state.next_index`.
 */
export const DISTRIBUTION_RULES: Record<ServiceName, { mandatory: number[]; rotationPool: number[] }> = {
  'Service 1': { mandatory: [1], rotationPool: [2, 3, 4] },
  'Service 2': { mandatory: [5], rotationPool: [6, 7, 8] },
  'Service 3': { mandatory: [1, 4], rotationPool: [2, 3, 5, 6, 7, 8] },
}

export function isServiceName(value: string): value is ServiceName {
  return (SERVICE_NAMES as readonly string[]).includes(value)
}

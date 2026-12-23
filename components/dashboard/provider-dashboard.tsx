'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { SERVICE_NAMES } from '@/lib/rules'
import { cn } from '@/lib/utils'
import { ProviderLeads } from './provider-leads'

export type ProviderOverview = {
  id: number
  name: string
  monthlyQuota: number
  leadsReceived: number
  remainingQuota: number
  active: boolean
  subscriptionStatus: string
  services: string[]
  totalLeads: number
}

type Stats = {
  totalLeads: number
  allocatedLeads: number
  pendingLeads: number
  totalAssignments: number
  failedNotifications: number
  remainingQuota: number
}

export const fetcher = async (url: string) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Request failed')
  return res.json()
}

export function ProviderDashboard() {
  const [service, setService] = useState('')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const { data, error, isLoading } = useSWR<{ providers: ProviderOverview[]; stats: Stats }>(
    `/api/providers${service ? `?service=${encodeURIComponent(service)}` : ''}`,
    fetcher,
    { refreshInterval: 4000, keepPreviousData: true },
  )

  const providers = data?.providers ?? []
  const selected = providers.find((p) => p.id === selectedId) ?? providers[0]

  return (
    <div className="flex flex-col gap-8">
      {data?.stats && (
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border md:grid-cols-5">
          <Stat label="Total leads" value={data.stats.totalLeads} />
          <Stat label="Allocated" value={data.stats.allocatedLeads} />
          <Stat label="Pending allocation" value={data.stats.pendingLeads} highlight={data.stats.pendingLeads > 0} />
          <Stat label="Failed notifications" value={data.stats.failedNotifications} highlight={data.stats.failedNotifications > 0} />
          <Stat label="Remaining quota (active)" value={data.stats.remainingQuota} />
        </dl>
      )}

      <section aria-labelledby="providers-heading" className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 id="providers-heading" className="text-lg font-semibold">
            Providers
          </h2>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Service</span>
            <select
              value={service}
              onChange={(e) => setService(e.target.value)}
              className="rounded-md border border-input bg-card px-2 py-1.5 text-sm"
            >
              <option value="">All services</option>
              {SERVICE_NAMES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
        {isLoading && !data && <p className="text-sm text-muted-foreground">Loading providers…</p>}

        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {providers.map((p) => {
            const used = Math.min(p.leadsReceived / Math.max(p.monthlyQuota, 1), 1)
            const isSelected = selected?.id === p.id
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  aria-pressed={isSelected}
                  className={cn(
                    'flex w-full flex-col gap-3 rounded-lg border bg-card p-4 text-left transition-colors',
                    isSelected ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-primary/50',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{p.name}</span>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-xs',
                        p.active ? 'bg-primary/10 text-primary' : 'bg-destructive/10 text-destructive',
                      )}
                    >
                      {p.active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between font-mono text-sm">
                    <span>
                      {p.leadsReceived}/{p.monthlyQuota} used
                    </span>
                    <span className={cn(p.remainingQuota === 0 ? 'text-destructive' : 'text-muted-foreground')}>
                      {p.remainingQuota} left
                    </span>
                  </div>
                  <div
                    className="h-1.5 overflow-hidden rounded-full bg-secondary"
                    role="progressbar"
                    aria-label={`${p.name} quota used`}
                    aria-valuemin={0}
                    aria-valuemax={p.monthlyQuota}
                    aria-valuenow={p.leadsReceived}
                  >
                    <div
                      className={cn('h-full rounded-full', used >= 1 ? 'bg-destructive' : 'bg-primary')}
                      style={{ width: `${used * 100}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{p.services.join(' · ')}</span>
                    <span>{p.totalLeads} total</span>
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      {selected && <ProviderLeads provider={selected} />}
    </div>
  )
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className="flex flex-col gap-1 bg-card p-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn('font-mono text-2xl font-semibold', highlight && 'text-accent-foreground')}>{value}</dd>
    </div>
  )
}

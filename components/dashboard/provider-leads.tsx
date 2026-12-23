'use client'

import { useDeferredValue, useState } from 'react'
import useSWR from 'swr'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { SERVICE_NAMES } from '@/lib/rules'
import { cn } from '@/lib/utils'
import { fetcher, type ProviderOverview } from './provider-dashboard'

type LeadItem = {
  leadId: number
  customerName: string
  mobileNumber: string
  city: string
  serviceType: string
  description: string
  assignedAt: string
  assignmentType: string
  notificationStatus: string | null
}

type LeadsResponse = { items: LeadItem[]; total: number; page: number; pageCount: number }

export function ProviderLeads({ provider }: { provider: ProviderOverview }) {
  const [search, setSearch] = useState('')
  const [service, setService] = useState('')
  const [page, setPage] = useState(1)
  const deferredSearch = useDeferredValue(search)

  const params = new URLSearchParams({ page: String(page), pageSize: '5' })
  if (deferredSearch.trim()) params.set('search', deferredSearch.trim())
  if (service) params.set('service', service)

  const { data, error } = useSWR<LeadsResponse>(`/api/providers/${provider.id}/leads?${params}`, fetcher, {
    refreshInterval: 4000,
    keepPreviousData: true,
  })

  return (
    <section aria-labelledby="leads-heading" className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-0.5">
          <h2 id="leads-heading" className="text-lg font-semibold">
            Leads for {provider.name}
          </h2>
          <p className="text-sm text-muted-foreground">
            {data ? `${data.total} matching lead${data.total === 1 ? '' : 's'}` : 'Loading…'}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="relative flex items-center">
            <span className="sr-only">Search leads</span>
            <Search className="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Name, mobile, city…"
              className="w-full rounded-md border border-input bg-background py-1.5 pl-8 pr-3 text-sm sm:w-56"
            />
          </label>
          <label className="flex items-center">
            <span className="sr-only">Filter by service</span>
            <select
              value={service}
              onChange={(e) => {
                setService(e.target.value)
                setPage(1)
              }}
              className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm"
            >
              <option value="">All services</option>
              {SERVICE_NAMES.filter((s) => provider.services.includes(s)).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th scope="col" className="py-2 pr-3 font-medium">Lead</th>
              <th scope="col" className="py-2 pr-3 font-medium">Customer</th>
              <th scope="col" className="py-2 pr-3 font-medium">Service</th>
              <th scope="col" className="py-2 pr-3 font-medium">Slot</th>
              <th scope="col" className="py-2 pr-3 font-medium">Notified</th>
              <th scope="col" className="py-2 font-medium">Assigned</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((lead) => (
              <tr key={lead.leadId} className="border-b border-border/60 align-top last:border-0">
                <td className="py-3 pr-3 font-mono text-muted-foreground">#{lead.leadId}</td>
                <td className="py-3 pr-3">
                  <div className="font-medium">{lead.customerName}</div>
                  <div className="font-mono text-xs text-muted-foreground">
                    {lead.mobileNumber} · {lead.city}
                  </div>
                  <p className="mt-1 line-clamp-2 max-w-sm text-xs leading-relaxed text-muted-foreground">{lead.description}</p>
                </td>
                <td className="py-3 pr-3">{lead.serviceType}</td>
                <td className="py-3 pr-3 capitalize">{lead.assignmentType}</td>
                <td className="py-3 pr-3">
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-xs',
                      lead.notificationStatus === 'sent' && 'bg-primary/10 text-primary',
                      lead.notificationStatus === 'failed' && 'bg-destructive/10 text-destructive',
                      lead.notificationStatus !== 'sent' && lead.notificationStatus !== 'failed' && 'bg-accent text-accent-foreground',
                    )}
                  >
                    {lead.notificationStatus ?? 'n/a'}
                  </span>
                </td>
                <td className="py-3 font-mono text-xs text-muted-foreground">
                  {new Date(lead.assignedAt).toLocaleString()}
                </td>
              </tr>
            ))}
            {data && data.items.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-muted-foreground">
                  No leads match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {data && data.pageCount > 1 && (
        <nav aria-label="Pagination" className="flex items-center justify-end gap-2 text-sm">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(p - 1, 1))}
            disabled={data.page <= 1}
            className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 disabled:opacity-50"
          >
            <ChevronLeft className="size-4" aria-hidden /> Prev
          </button>
          <span className="font-mono text-muted-foreground">
            {data.page} / {data.pageCount}
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(p + 1, data.pageCount))}
            disabled={data.page >= data.pageCount}
            className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 disabled:opacity-50"
          >
            Next <ChevronRight className="size-4" aria-hidden />
          </button>
        </nav>
      )}
    </section>
  )
}

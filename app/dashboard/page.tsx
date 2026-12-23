import type { Metadata } from 'next'
import { ProviderDashboard } from '@/components/dashboard/provider-dashboard'

export const metadata: Metadata = { title: 'Provider Dashboard – Prowider' }

export default function DashboardPage() {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10">
      <div className="flex flex-col gap-2">
        <h1 className="text-balance text-3xl font-semibold tracking-tight">Provider dashboard</h1>
        <p className="leading-relaxed text-muted-foreground">
          Live quotas and assigned leads. Updates automatically every few seconds.
        </p>
      </div>
      <ProviderDashboard />
    </main>
  )
}

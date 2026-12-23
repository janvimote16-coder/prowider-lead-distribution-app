import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { DistributionRules } from '@/components/distribution-rules'

export default function HomePage() {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-12 px-4 py-12 md:py-16">
      <section className="flex flex-col gap-6">
        <p className="font-mono text-xs uppercase tracking-widest text-primary">Lead dispatch</p>
        <h1 className="max-w-3xl text-balance text-4xl font-semibold tracking-tight md:text-5xl">
          Every enquiry reaches exactly three providers — fairly, instantly, within quota.
        </h1>
        <p className="max-w-2xl text-pretty leading-relaxed text-muted-foreground">
          Customers describe what they need. Prowider assigns the lead to mandatory partners, rotates the remaining slots
          across eligible providers, enforces monthly quotas in a single database transaction, and only renews a
          subscription after a verified payment webhook.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/request-service"
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            Request a service
            <ArrowRight className="size-4" aria-hidden />
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-4 py-2.5 text-sm font-medium transition-colors hover:bg-secondary"
          >
            Open provider dashboard
          </Link>
        </div>
      </section>

      <DistributionRules />
    </main>
  )
}

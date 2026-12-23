import type { Metadata } from 'next'
import { LeadForm } from '@/components/lead-form'

export const metadata: Metadata = { title: 'Request a Service – Prowider' }

export default function RequestServicePage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-8 px-4 py-12">
      <div className="flex flex-col gap-2">
        <h1 className="text-balance text-3xl font-semibold tracking-tight">Request a service</h1>
        <p className="leading-relaxed text-muted-foreground">
          Tell us what you need. Your enquiry is shared with three verified providers who will contact you.
        </p>
      </div>
      <LeadForm />
    </main>
  )
}

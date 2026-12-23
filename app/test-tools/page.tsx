import type { Metadata } from 'next'
import { TestTools } from '@/components/test-tools/test-tools'

export const metadata: Metadata = { title: 'Test Tools – Prowider', robots: { index: false } }

export default function TestToolsPage() {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10">
      <div className="flex flex-col gap-2">
        <h1 className="text-balance text-3xl font-semibold tracking-tight">Test tools</h1>
        <p className="leading-relaxed text-muted-foreground">
          Password-protected utilities to exercise distribution, quotas, notifications and payment webhooks. Every action
          is authorized on the server.
        </p>
      </div>
      <TestTools />
    </main>
  )
}

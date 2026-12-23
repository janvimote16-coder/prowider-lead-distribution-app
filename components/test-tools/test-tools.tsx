'use client'

import { useState } from 'react'
import { Loader2, Lock } from 'lucide-react'
import { SERVICE_NAMES, type ServiceName } from '@/lib/rules'
import { cn } from '@/lib/utils'

type ToolResult = { title: string; ok: boolean; data: unknown }

const PROVIDER_IDS = [1, 2, 3, 4, 5, 6, 7, 8]
const FIRST_NAMES = ['Asha', 'Ravi', 'Meera', 'Kabir', 'Isha', 'Arjun', 'Neha', 'Vikram']
const CITIES = ['Pune', 'Mumbai', 'Bengaluru', 'Delhi', 'Chennai']

function randomMobile() {
  return `9${Math.floor(Math.random() * 1e9).toString().padStart(9, '0')}`
}

export function TestTools() {
  const [password, setPassword] = useState('')
  const [unlocked, setUnlocked] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [results, setResults] = useState<ToolResult[]>([])
  const [providerId, setProviderId] = useState(1)
  const [service, setService] = useState<ServiceName>('Service 1')
  const [leadCount, setLeadCount] = useState(5)
  const [failureMode, setFailureMode] = useState(false)
  const [secretConfigured, setSecretConfigured] = useState(true)

  async function callTool(body: Record<string, unknown>) {
    const res = await fetch('/api/test-tools', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-password': password },
      body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({ error: 'Invalid response' }))
    return { ok: res.ok, status: res.status, data }
  }

  async function run(title: string, fn: () => Promise<{ ok: boolean; data: unknown }>) {
    setBusy(title)
    try {
      const { ok, data } = await fn()
      setResults((r) => [{ title, ok, data }, ...r].slice(0, 12))
    } catch (error) {
      setResults((r) => [{ title, ok: false, data: { error: String(error) } }, ...r].slice(0, 12))
    } finally {
      setBusy(null)
    }
  }

  async function unlock(event: React.FormEvent) {
    event.preventDefault()
    setAuthError(null)
    const res = await callTool({ action: 'verify' })
    if (!res.ok) {
      setAuthError(res.data.error ?? 'Invalid password')
      return
    }
    setFailureMode(Boolean(res.data.notificationFailureSimulated))
    setSecretConfigured(Boolean(res.data.webhookSecretConfigured))
    setUnlocked(true)
  }

  async function generateLeads() {
    const outcomes: unknown[] = []
    for (let i = 0; i < leadCount; i++) {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: `${FIRST_NAMES[i % FIRST_NAMES.length]} Test`,
          mobileNumber: randomMobile(),
          city: CITIES[i % CITIES.length],
          serviceType: service,
          description: `Generated test lead ${i + 1} for ${service}`,
        }),
      })
      const data = await res.json()
      outcomes.push({ leadId: data.leadId, status: data.status, providers: data.providerIds, pendingReason: data.pendingReason, error: data.error })
    }
    return { ok: true, data: outcomes }
  }

  async function generateConcurrentLeads() {
    const requests = Array.from({ length: leadCount }, (_, i) =>
      fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: `Burst ${i + 1}`,
          mobileNumber: randomMobile(),
          city: 'Pune',
          serviceType: service,
          description: `Concurrent burst lead ${i + 1}`,
        }),
      }).then((r) => r.json()),
    )
    const all = await Promise.all(requests)
    const quotas = await callTool({ action: 'quotas' })
    return {
      ok: true,
      data: {
        allocated: all.filter((r) => r.status === 'allocated').length,
        pending: all.filter((r) => r.status === 'pending_allocation').length,
        providersAfter: (quotas.data.providers ?? []).map((p: { name: string; leadsReceived: number; monthlyQuota: number }) => `${p.name}: ${p.leadsReceived}/${p.monthlyQuota}`),
      },
    }
  }

  async function duplicateLeadTest() {
    const body = JSON.stringify({
      customerName: 'Duplicate Check',
      mobileNumber: randomMobile(),
      city: 'Mumbai',
      serviceType: service,
      description: 'Sent twice at the same time',
    })
    const send = () => fetch('/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).then(async (r) => ({ status: r.status, body: await r.json() }))
    const [a, b] = await Promise.all([send(), send()])
    return { ok: true, data: { first: a, second: b } }
  }

  if (!unlocked) {
    return (
      <form onSubmit={unlock} className="flex max-w-sm flex-col gap-3 rounded-lg border border-border bg-card p-6">
        <div className="flex items-center gap-2 font-medium">
          <Lock className="size-4" aria-hidden /> Admin access
        </div>
        <label htmlFor="admin-password" className="text-sm text-muted-foreground">
          Password
        </label>
        <input
          id="admin-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
          required
        />
        {authError && <p role="alert" className="text-sm text-destructive">{authError}</p>}
        <button type="submit" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
          Unlock
        </button>
      </form>
    )
  }

  const action = (label: string, fn: () => Promise<{ ok: boolean; data: unknown }>, variant: 'primary' | 'outline' | 'danger' = 'outline') => (
    <button
      type="button"
      disabled={busy !== null}
      onClick={() => run(label, fn)}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors disabled:opacity-50',
        variant === 'primary' && 'bg-primary text-primary-foreground hover:opacity-90',
        variant === 'outline' && 'border border-border bg-card hover:bg-secondary',
        variant === 'danger' && 'border border-destructive/40 bg-card text-destructive hover:bg-destructive/10',
      )}
    >
      {busy === label && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {label}
    </button>
  )

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col gap-6">
        {!secretConfigured && (
          <p role="alert" className="rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground">
            WEBHOOK_SECRET is not set (min 16 chars). Payment tools will be rejected until it is configured.
          </p>
        )}

        <Panel title="Leads">
          <div className="flex flex-wrap gap-3">
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Service
              <select value={service} onChange={(e) => setService(e.target.value as ServiceName)} className="rounded-md border border-input bg-background px-2 py-1.5 text-sm text-foreground">
                {SERVICE_NAMES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Count
              <input type="number" min={1} max={30} value={leadCount} onChange={(e) => setLeadCount(Math.min(Math.max(Number(e.target.value) || 1, 1), 30))} className="w-20 rounded-md border border-input bg-background px-2 py-1.5 font-mono text-sm text-foreground" />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {action('Generate test leads', generateLeads, 'primary')}
            {action('Concurrent burst', generateConcurrentLeads)}
            {action('Duplicate submit test', duplicateLeadTest)}
          </div>
        </Panel>

        <Panel title="Quotas & allocation">
          <div className="flex flex-wrap gap-2">
            {action('View quotas', () => callTool({ action: 'quotas' }))}
            {action('View pending', () => callTool({ action: 'pending' }))}
            {action('Retry pending & notifications', () => callTool({ action: 'retry' }), 'primary')}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={failureMode}
              onChange={(e) => {
                const enabled = e.target.checked
                setFailureMode(enabled)
                run(`Notification failure ${enabled ? 'on' : 'off'}`, () => callTool({ action: 'notification-failure-mode', enabled }))
              }}
              className="size-4 accent-primary"
            />
            Simulate notification gateway failure
          </label>
        </Panel>

        <Panel title="Subscriptions & webhooks">
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Provider
            <select value={providerId} onChange={(e) => setProviderId(Number(e.target.value))} className="w-40 rounded-md border border-input bg-background px-2 py-1.5 text-sm text-foreground">
              {PROVIDER_IDS.map((id) => (
                <option key={id} value={id}>
                  Provider {id}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            {action('Simulate payment success', () => callTool({ action: 'simulate-payment', providerId, outcome: 'success' }), 'primary')}
            {action('Simulate payment failed', () => callTool({ action: 'simulate-payment', providerId, outcome: 'failed' }))}
            {action('Duplicate webhook test', () => callTool({ action: 'duplicate-webhook', providerId }))}
            {action('Invalid signature test', () => callTool({ action: 'invalid-signature', providerId }), 'danger')}
            {action('Deactivate provider', () => callTool({ action: 'deactivate-provider', providerId }), 'danger')}
            {action('Payment event log', () => callTool({ action: 'payment-activity' }))}
          </div>
        </Panel>
      </div>

      <section aria-labelledby="results-heading" aria-live="polite" className="flex flex-col gap-3">
        <h2 id="results-heading" className="text-lg font-semibold">
          Results
        </h2>
        {results.length === 0 && <p className="text-sm text-muted-foreground">Run an action to see its output.</p>}
        {results.map((r, i) => (
          <article key={`${r.title}-${results.length - i}`} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium">{r.title}</h3>
              <span className={cn('rounded-full px-2 py-0.5 text-xs', r.ok ? 'bg-primary/10 text-primary' : 'bg-destructive/10 text-destructive')}>
                {r.ok ? 'ok' : 'error'}
              </span>
            </div>
            <pre className="max-h-80 overflow-auto rounded-md bg-secondary p-3 font-mono text-xs leading-relaxed">
              {JSON.stringify(r.data, null, 2)}
            </pre>
          </article>
        ))}
      </section>
    </div>
  )
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  )
}

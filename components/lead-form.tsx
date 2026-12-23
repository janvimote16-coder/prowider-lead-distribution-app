'use client'

import { useState } from 'react'
import { CheckCircle2, Clock, Loader2 } from 'lucide-react'
import { SERVICE_NAMES } from '@/lib/rules'

type Field = 'customerName' | 'mobileNumber' | 'city' | 'serviceType' | 'description'
type FieldErrors = Partial<Record<Field, string[]>>
type Result =
  | { kind: 'allocated'; leadId: number; providerIds: number[] }
  | { kind: 'pending'; leadId: number; reason: string }

const inputClass =
  'w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-destructive'

export function LeadForm() {
  const [submitting, setSubmitting] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [result, setResult] = useState<Result | null>(null)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form)) as Record<Field, string>
    setSubmitting(true)
    setFieldErrors({})
    setFormError(null)
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      const body = await res.json()
      if (!res.ok) {
        setFieldErrors(body.fieldErrors ?? {})
        setFormError(body.error ?? 'Something went wrong.')
        return
      }
      setResult(
        body.status === 'allocated'
          ? { kind: 'allocated', leadId: body.leadId, providerIds: body.providerIds }
          : { kind: 'pending', leadId: body.leadId, reason: body.pendingReason },
      )
      form.reset()
    } catch {
      setFormError('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const err = (field: Field) => fieldErrors[field]?.[0]

  if (result) {
    return (
      <div role="status" className="flex flex-col gap-4 rounded-lg border border-border bg-card p-6">
        {result.kind === 'allocated' ? (
          <>
            <div className="flex items-center gap-2 font-medium text-primary">
              <CheckCircle2 className="size-5" aria-hidden />
              Enquiry #{result.leadId} received
            </div>
            <p className="leading-relaxed text-muted-foreground">
              Shared with {result.providerIds.map((id) => `Provider ${id}`).join(', ')}. Expect a call shortly.
            </p>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 font-medium text-accent-foreground">
              <Clock className="size-5" aria-hidden />
              Enquiry #{result.leadId} saved — awaiting allocation
            </div>
            <p className="leading-relaxed text-muted-foreground">{result.reason}</p>
          </>
        )}
        <button
          type="button"
          onClick={() => setResult(null)}
          className="self-start rounded-md border border-border px-3 py-2 text-sm transition-colors hover:bg-secondary"
        >
          Submit another enquiry
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5 rounded-lg border border-border bg-card p-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <FieldShell id="customerName" label="Customer name" error={err('customerName')}>
          <input id="customerName" name="customerName" autoComplete="name" required maxLength={100} aria-invalid={!!err('customerName')} aria-describedby={err('customerName') ? 'customerName-error' : undefined} className={inputClass} />
        </FieldShell>
        <FieldShell id="mobileNumber" label="Mobile number" error={err('mobileNumber')}>
          <input id="mobileNumber" name="mobileNumber" type="tel" inputMode="numeric" autoComplete="tel-national" required pattern="[0-9]{10}" maxLength={10} placeholder="10 digits" aria-invalid={!!err('mobileNumber')} aria-describedby={err('mobileNumber') ? 'mobileNumber-error' : undefined} className={`${inputClass} font-mono`} />
        </FieldShell>
        <FieldShell id="city" label="City" error={err('city')}>
          <input id="city" name="city" autoComplete="address-level2" required maxLength={80} aria-invalid={!!err('city')} aria-describedby={err('city') ? 'city-error' : undefined} className={inputClass} />
        </FieldShell>
        <FieldShell id="serviceType" label="Service type" error={err('serviceType')}>
          <select id="serviceType" name="serviceType" required defaultValue="" aria-invalid={!!err('serviceType')} aria-describedby={err('serviceType') ? 'serviceType-error' : undefined} className={inputClass}>
            <option value="" disabled>
              Choose a service
            </option>
            {SERVICE_NAMES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </FieldShell>
      </div>
      <FieldShell id="description" label="Description" error={err('description')}>
        <textarea id="description" name="description" required rows={4} maxLength={1000} aria-invalid={!!err('description')} aria-describedby={err('description') ? 'description-error' : undefined} className={`${inputClass} resize-y`} />
      </FieldShell>

      {formError && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {formError}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex items-center justify-center gap-2 self-start rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {submitting ? 'Submitting…' : 'Submit enquiry'}
      </button>
    </form>
  )
}

function FieldShell({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

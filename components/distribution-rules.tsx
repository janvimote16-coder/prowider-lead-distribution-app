import { DISTRIBUTION_RULES, SERVICE_NAMES } from '@/lib/rules'

export function DistributionRules() {
  return (
    <section aria-labelledby="rules-heading" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="rules-heading" className="text-xl font-semibold tracking-tight">
          Distribution rules
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Mandatory providers always receive the lead. Rotation slots cycle through the pool, skipping anyone inactive or
          out of quota.
        </p>
      </div>
      <ul className="grid gap-4 md:grid-cols-3">
        {SERVICE_NAMES.map((service) => {
          const rule = DISTRIBUTION_RULES[service]
          return (
            <li key={service} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5">
              <h3 className="font-medium">{service}</h3>
              <div className="flex flex-col gap-2">
                <span className="text-xs uppercase tracking-wide text-muted-foreground">Always</span>
                <div className="flex flex-wrap gap-2">
                  {rule.mandatory.map((id) => (
                    <span key={id} className="rounded-md bg-primary px-2 py-1 font-mono text-xs text-primary-foreground">
                      P{id}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-xs uppercase tracking-wide text-muted-foreground">
                  Rotation · {3 - rule.mandatory.length} slot{3 - rule.mandatory.length === 1 ? '' : 's'}
                </span>
                <div className="flex flex-wrap gap-2">
                  {rule.rotationPool.map((id) => (
                    <span key={id} className="rounded-md border border-border bg-secondary px-2 py-1 font-mono text-xs">
                      P{id}
                    </span>
                  ))}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

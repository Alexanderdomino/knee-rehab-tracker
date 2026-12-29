import { useState } from 'react'
import { STREAM_LABEL, type Guidance } from '../domain'
import { Icon } from './Icon'

const STYLE = {
  GREEN: { badge: 'bg-zone-green text-white', icon: 'check' },
  AMBER: { badge: 'bg-zone-amber text-black', icon: 'pause' },
  RED: { badge: 'bg-zone-red text-white', icon: 'down' },
} as const

const STATE_LABEL = { fired: 'Triggered', ok: 'OK', insufficient: 'Not enough data yet' }

/** Knee guidance: verdict, why, and the load to aim for. The rules behind it fold out. */
export function StatusCard({ guidance }: { guidance: Guidance }) {
  const [open, setOpen] = useState(false)
  const st = STYLE[guidance.status]
  return (
    <section className="card" data-testid="status-card" data-status={guidance.status} aria-live="polite">
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${st.badge}`}>
          <Icon name={st.icon} strokeWidth={2.75} />
        </span>
        <h3 className="text-lg leading-tight font-semibold" data-testid="status-headline">
          {guidance.headline}
        </h3>
        <span className="sr-only">Status {guidance.status}</span>
      </div>

      <ul className="mt-3 space-y-1 text-[15px] leading-snug text-muted" data-testid="status-reasons">
        {guidance.reasons.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>

      {guidance.targets.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <p className="text-sm text-muted">Suggested load, next 7 days</p>
          <ul className="mt-1 space-y-1" data-testid="status-target">
            {guidance.targets.map((t) => (
              <li key={t.stream}>
                <p className="flex items-baseline justify-between gap-3">
                  <span className="text-[15px]">{STREAM_LABEL[t.stream]}</span>
                  <span className="text-lg font-semibold tabular-nums">{t.label}</span>
                </p>
                {open && <p className="text-sm text-muted">{t.explanation}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="mt-1 -mb-2 min-h-11 text-[15px] font-medium text-accent"
        aria-expanded={open}
      >
        {open ? 'Hide details' : 'How this is worked out'}
      </button>
      {open && (
        <>
          <ul className="mt-1 divide-y divide-line text-sm">
            {guidance.checks.map((c) => (
              <li key={c.id} className="py-2.5">
                <span
                  className={`mr-2 rounded-md px-1.5 py-0.5 text-xs font-semibold ${
                    c.state === 'fired' ? (c.level === 'RED' ? 'bg-zone-red text-white' : 'bg-zone-amber text-black') : 'bg-fill text-muted'
                  }`}
                >
                  {c.state === 'fired' && (c.id === 'green-streak' || c.id === 'acwr-in-range') ? 'Not met' : STATE_LABEL[c.state]}
                </span>
                {c.message}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">Based on your own thresholds. Check them with your physio.</p>
        </>
      )}
    </section>
  )
}

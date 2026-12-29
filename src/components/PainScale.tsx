import { painZone, type Settings } from '../domain'
import { ZONE_FILL, ZONE_SOFT } from './zone'

interface Props {
  value: number | null
  onChange: (v: number | null) => void
  settings: Settings
  /** Accessible group label. */
  label: string
  /** Tap the selected value again to clear it. */
  allowClear?: boolean
  min?: number
  size?: 'lg' | 'md'
  testId?: string
}

/** Large 0–10 tap buttons coloured by pain zone. */
export function PainScale({ value, onChange, settings, label, allowClear, min = 0, size = 'lg', testId }: Props) {
  const values = Array.from({ length: 11 - min }, (_, i) => i + min)
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-6 gap-2" data-testid={testId}>
      {values.map((v) => {
        const zone = painZone(v, settings)
        const selected = value === v
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={`${label} ${v}`}
            onClick={() => onChange(selected && allowClear ? null : v)}
            className={`${size === 'lg' ? 'h-14 text-xl' : 'h-12 text-lg'} rounded-2xl font-semibold tabular-nums transition active:scale-95 ${
              selected ? `${ZONE_FILL[zone]} ring-2 ring-ink ring-offset-2 ring-offset-surface` : ZONE_SOFT[zone]
            }`}
          >
            {v}
          </button>
        )
      })}
    </div>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-xl bg-fill p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 flex-1 rounded-[10px] px-2 text-sm font-semibold transition ${
            value === o.value
              ? 'bg-surface text-ink shadow-sm dark:bg-white/20'
              : 'text-muted'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

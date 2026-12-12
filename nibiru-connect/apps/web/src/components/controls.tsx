import type { ReactNode } from 'react'
import { useId } from 'react'
import { RIGHTS_ORDER } from '../engine/pricing'
import type { RightsTier } from '../engine/types'

const SHORT: Record<RightsTier, string> = {
  organic: 'Organic',
  paid30: 'Paid 30 z',
  paid90: 'Paid 90 z',
  perpetual: 'Perpetuu',
}

export function RightsControl({
  value,
  onChange,
  label = 'Drepturi de utilizare',
}: {
  value: RightsTier
  onChange: (v: RightsTier) => void
  label?: string
}) {
  const id = useId()
  return (
    <div className="field">
      <span className="label" id={id}>
        {label}
      </span>
      <div className="segmented" role="radiogroup" aria-labelledby={id}>
        {RIGHTS_ORDER.map((tier) => (
          <button key={tier} type="button" role="radio" aria-checked={value === tier} onClick={() => onChange(tier)}>
            {SHORT[tier]}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Toggle({
  checked,
  onChange,
  children,
  hint,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  children: ReactNode
  hint?: string
}) {
  return (
    <label className="toggle">
      <span>
        <span className="toggle__label">{children}</span>
        {hint && <span className="toggle__hint">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle__track" aria-hidden />
    </label>
  )
}

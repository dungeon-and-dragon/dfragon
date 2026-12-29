import { numberFormatter } from '@dfragon/lib/number-format'
import { MISSING_VALUE } from '#shared/lib/missing-value'

const signed = numberFormatter({ signDisplay: 'exceptZero' })

export type Comparison = {
  baseline: number | null
  simulated: number | null
}

export function valueDelta({ baseline, simulated }: Comparison) {
  if (baseline === null || simulated === null) {
    return { value: null, text: MISSING_VALUE, tone: 'text-fg-subtle' }
  }

  const value = simulated - baseline
  const text = signed.format(value)
  const direction = value > 0 ? 'text-fg-success' : 'text-fg-danger'
  const tone = value === 0 ? 'text-fg-muted' : direction

  return { value, text, tone }
}

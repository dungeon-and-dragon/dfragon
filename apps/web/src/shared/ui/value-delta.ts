import { MISSING_VALUE } from '#shared/lib/missing-value'

const signed = new Intl.NumberFormat('ko-KR', { signDisplay: 'exceptZero' })

export type Comparison = {
  baseline: number | null
  simulated: number | null
  approximateDelta?: boolean
}

export function valueDelta({ baseline, simulated, approximateDelta }: Comparison) {
  if (baseline === null || simulated === null) {
    return { value: null, text: MISSING_VALUE, tone: 'text-fg-subtle' }
  }

  const value = simulated - baseline
  const prefix = approximateDelta ? '≈' : ''
  const text = prefix + signed.format(value)
  const direction = value > 0 ? 'text-fg-success' : 'text-fg-danger'
  const tone = value === 0 ? 'text-fg-muted' : direction

  return { value, text, tone }
}

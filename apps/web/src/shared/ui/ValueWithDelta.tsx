import { MISSING_VALUE } from '#shared/lib/missing-value'
import { type Comparison, valueDelta } from './value-delta'

const integer = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 })

export function ValueWithDelta({
  display,
  variant = 'stat',
  approximate,
  description,
  ...comparison
}: Comparison & {
  display: 'baseline' | 'simulated'
  variant?: 'stat' | 'table'
  approximate?: boolean
  description?: string
}) {
  const value = comparison[display]
  const delta = valueDelta(comparison)
  const layout = variant === 'stat' ? 'stat-value' : ''
  const deltaLayout = variant === 'table' ? 'w-[7ch] text-right font-semibold' : 'text-sm'
  const underline = approximate ? 'border-0 border-b border-dotted border-fg-subtle' : ''
  const prefix = approximate ? '≈' : ''

  return (
    <span className="inline-flex items-baseline gap-2 whitespace-nowrap tabular-nums">
      {value !== null ? (
        <span className={`${layout} ${underline}`} title={description}>
          {prefix}
          {integer.format(value)}
        </span>
      ) : (
        <span className={`${layout} text-fg-subtle`} title={description}>
          {MISSING_VALUE}
        </span>
      )}
      {delta.value !== null && delta.value !== 0 && (
        <span className={`${deltaLayout} ${delta.tone}`}>{delta.text}</span>
      )}
    </span>
  )
}

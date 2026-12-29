import { numberFormatter } from '@dfragon/lib/number-format'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { type Comparison, valueDelta } from './value-delta'

const integer = numberFormatter({ maximumFractionDigits: 0 })
const APPROXIMATE_CLASS = 'border-0 border-b border-dotted border-fg-subtle'

export function ValueWithDelta({
  display,
  variant = 'stat',
  approximate,
  approximateDelta,
  description,
  ...comparison
}: Comparison & {
  display: 'baseline' | 'simulated'
  variant?: 'stat' | 'table'
  approximate?: boolean
  approximateDelta?: boolean
  description?: string
}) {
  const value = comparison[display]
  const delta = valueDelta(comparison)
  const layout = variant === 'stat' ? 'stat-value' : ''
  const deltaLayout = variant === 'table' ? 'w-[7ch] text-right font-semibold' : 'text-sm'
  const underline = approximate ? APPROXIMATE_CLASS : ''

  return (
    <span className="inline-flex items-baseline gap-2 whitespace-nowrap tabular-nums">
      {value !== null ? (
        <span
          className={`${layout} ${underline}`}
          title={description ?? (approximate ? '근사값' : undefined)}
        >
          {integer.format(value)}
        </span>
      ) : (
        <span className={`${layout} text-fg-subtle`} title={description}>
          {MISSING_VALUE}
        </span>
      )}
      {delta.value !== null && delta.value !== 0 && (
        <span className={`${deltaLayout} ${delta.tone}`}>
          <span
            className={approximateDelta ? APPROXIMATE_CLASS : undefined}
            title={approximateDelta ? '근사값' : undefined}
          >
            {delta.text}
          </span>
        </span>
      )}
    </span>
  )
}

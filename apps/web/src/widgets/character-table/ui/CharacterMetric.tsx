import { numberFormatter } from '@dfragon/lib/number-format'
import { SCORE_TONES } from '#entities/character'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { ValueWithDelta } from '#shared/ui/ValueWithDelta'

const integer = numberFormatter()
const TONES = {
  fame: 'text-game-fame',
  equipment: SCORE_TONES.dealer,
  buff: SCORE_TONES.buffer
} as const

export function CharacterMetric({
  kind,
  value,
  simulated,
  approximateNote,
  approximateDelta = approximateNote !== undefined,
  compact = false
}: {
  kind: keyof typeof TONES
  value: number | null
  simulated?: number | null
  approximateNote?: string | undefined
  approximateDelta?: boolean
  compact?: boolean
}): React.JSX.Element {
  const layout = compact ? 'num text-xs leading-4' : 'num font-semibold'
  const tone = value === null && kind !== 'fame' ? 'text-fg-subtle' : TONES[kind]
  const description = approximateNote !== undefined ? `근사값. ${approximateNote}` : undefined
  if (simulated !== undefined) {
    return (
      <span className={`inline-flex items-baseline ${layout} ${tone}`}>
        <ValueWithDelta
          baseline={value}
          simulated={simulated}
          display="baseline"
          variant="table"
          approximate={approximateNote !== undefined}
          approximateDelta={approximateDelta}
          description={description}
        />
        {(value === null || simulated === null || simulated === value) && (
          <span aria-hidden="true" className="ml-2 w-[7ch]" />
        )}
      </span>
    )
  }

  if (value === null) {
    return <span className={`${layout} ${tone}`}>{MISSING_VALUE}</span>
  }

  const underline =
    approximateNote === undefined ? '' : ' border-0 border-b border-dotted border-fg-subtle'

  return (
    <span className={`${layout} ${tone}${underline}`} title={description}>
      {integer.format(value)}
    </span>
  )
}

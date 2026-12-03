import { PageNote } from '#shared/ui/PageNote'
import { formatShare } from './set-stats-bars'
import { TREND_TEXT } from './patch-change'
import type { UpgradeRateChange } from './skill-patch-board'

export const PATCH_HEADING = 'section-title'
export const PATCH_COLUMNS =
  'grid grid-cols-[minmax(0,1fr)_420px] divide-x divide-line text-sm @max-[56rem]:grid-cols-1 @max-[56rem]:divide-x-0 @max-[56rem]:divide-y'
const RAIL =
  "relative block h-[6px] before:absolute before:inset-x-0 before:top-1/2 before:-mt-[0.5px] before:h-px before:bg-inset before:content-['']"
const integer = new Intl.NumberFormat('ko-KR')

export type PatchSample = Readonly<{ date: string; sampleSize: number }>

export function ShareBar({ share, fill }: { share: number; fill: string }): React.JSX.Element {
  return (
    <span className={RAIL}>
      <span
        data-chart-mark=""
        className="absolute top-0 left-0 block h-full w-(--bar-width) min-w-[2px]"
        style={{ '--bar-width': `${share}%` }}
      >
        <span className={`absolute inset-0 rounded-[3px] ${fill}`} />
      </span>
    </span>
  )
}

export function RateValues({ rate }: { rate: UpgradeRateChange }): React.JSX.Element {
  return (
    <span className="flex items-center gap-[6px]">
      <span className="num text-fg-muted">{formatShare(rate.before)}</span>
      <span className="text-fg-subtle">→</span>
      <span className={`num ${TREND_TEXT[rate.trend]}`}>{formatShare(rate.after)}</span>
    </span>
  )
}

export function SampleNote({ samples }: { samples: readonly PatchSample[] }): React.JSX.Element {
  const text = samples
    .map(({ date, sampleSize }) => `${date.slice(5)} 캐릭터 ${integer.format(sampleSize)}`)
    .join(', ')

  return <PageNote>{text}</PageNote>
}

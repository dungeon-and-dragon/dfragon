import type { ReactNode } from 'react'
import { PageNote } from '#shared/ui/PageNote'
import { formatShare } from './set-stats-bars'
import { formatChange, TREND_TEXT } from './patch-change'
import type { PatchSample } from './patch-samples'
import type { PatchRate } from './skill-patch-board'

export const PATCH_HEADING = 'section-title'
export const PATCH_COLUMNS =
  'grid grid-cols-[minmax(0,1fr)_420px] divide-x divide-line text-sm @max-[56rem]:grid-cols-1 @max-[56rem]:divide-x-0 @max-[56rem]:divide-y'
// 제목 줄의 열 이름과 값 줄이 같은 폭을 써서 세로로 맞는다.
const RATE_HEADINGS =
  'ml-auto grid grid-cols-[56px_56px_68px] gap-x-3 text-right text-xs font-normal text-fg-subtle'
const RATE_ROW = 'grid grid-cols-[minmax(0,1fr)_56px_56px_68px] items-center gap-x-3'
const RAIL =
  "relative block h-[6px] before:absolute before:inset-x-0 before:top-1/2 before:-mt-[0.5px] before:h-px before:bg-inset before:content-['']"
const integer = new Intl.NumberFormat('ko-KR')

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

export function RateHeading({ heading }: { heading: string }): React.JSX.Element {
  return (
    <div className={PATCH_HEADING}>
      <h2>{heading}</h2>
      <span className={RATE_HEADINGS}>
        <span>패치 전</span>
        <span>패치 후</span>
        <span>증감</span>
      </span>
    </div>
  )
}

export function RateRow({
  label,
  rate,
  className = ''
}: {
  label: ReactNode
  rate: PatchRate
  className?: string
}): React.JSX.Element {
  return (
    <span className={`${RATE_ROW} ${className}`}>
      <span className="flex min-w-0 items-center gap-2">{label}</span>
      <span className="num text-right text-fg-muted">{formatShare(rate.before)}</span>
      <span className="num text-right">{formatShare(rate.after)}</span>
      <span className={`num text-right ${TREND_TEXT[rate.change.trend]}`}>
        {formatChange(rate.change)}
      </span>
    </span>
  )
}

export function SampleNote({ samples }: { samples: readonly PatchSample[] }): React.JSX.Element {
  const text = samples
    .map(({ label, sampleSize }) => `${label} 캐릭터 ${integer.format(sampleSize)}`)
    .join(', ')

  return <PageNote>{text}</PageNote>
}

import { WarningIcon } from '@dfragon/ui'

export const SCORE_NOTICE = '자체적으로 계산한 장비 점수이므로, 오차가 있을 수 있습니다'

export function ScoreNoticeLine(): React.JSX.Element {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-normal text-fg-warning">
      <WarningIcon className="size-icon-sm" />
      {SCORE_NOTICE}
    </span>
  )
}

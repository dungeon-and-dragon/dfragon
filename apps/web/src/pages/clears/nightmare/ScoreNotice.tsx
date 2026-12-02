import { WarningIcon } from '@dfragon/ui'
import type { ReactNode } from 'react'

export const SCORE_NOTICE = 'DFragon이 계산한 장비 점수라 게임과 다를 수 있습니다'
export function NoticeLine({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-normal text-fg-warning">
      <WarningIcon className="size-icon-sm shrink-0" />
      {children}
    </span>
  )
}

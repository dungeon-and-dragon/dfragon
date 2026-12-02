import { WarningIcon } from '@dfragon/ui'
import type { ReactNode } from 'react'

export const SCORE_NOTICE = 'DFragon이 계산한 장비 점수라 게임과 다를 수 있습니다'
export const CLEAR_NOTICE =
  '칭호 "황혼의 악연을 끊은 자"를 받은 기록이 있거나 시련을 하나라도 고른 캐릭터를 클리어로 봅니다'

export function NoticeLine({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-normal text-fg-warning">
      <WarningIcon className="size-icon-sm shrink-0" />
      {children}
    </span>
  )
}

export function ScoreNoticeLine(): React.JSX.Element {
  return <NoticeLine>{SCORE_NOTICE}</NoticeLine>
}

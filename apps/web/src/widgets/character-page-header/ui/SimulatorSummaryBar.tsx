import type { ReactNode } from 'react'
import { type CharacterDetailView, ServerBadge } from '#entities/character'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import type { EquipmentSimulationResult } from '#entities/character-detail'
import { ScorePanel } from './ScorePanel'

/**
 * 캐릭터 띠가 화면 위로 나가면 창 위에 붙어 서버, 캐릭터명, 점수를 한 줄로 보인다. 높이는 화면이 정한 `--summary-height`다.
 * 모바일 사이트 메뉴의 아래에 붙고, 데스크톱에서는 사이드바를 제외한 본문 폭에 맞춘다.
 */
type Props = {
  shown: boolean
  detail: CharacterDetailView
  simulation: EquipmentSimulationResult
} & ({ skillRates: boolean; compact?: never } | { skillRates?: never; compact: ReactNode })

export function SimulatorSummaryBar({
  skillRates,
  shown,
  detail,
  simulation,
  compact
}: Props): React.JSX.Element | null {
  const { character } = detail

  if (!shown) {
    return null
  }

  if (compact !== undefined) {
    return (
      <div className="site-simulator-summary fixed inset-x-0 top-(--site-sticky-top,0px) z-sticky">
        <div className="site-panel flex items-center gap-4 border-b border-line px-4 py-2 whitespace-nowrap">
          <ServerBadge serverId={character.serverId} />
          <strong className="me-auto min-w-0 truncate">
            {character.characterName ?? MISSING_VALUE}
          </strong>
          {compact}
        </div>
      </div>
    )
  }

  return (
    <div className="site-simulator-summary fixed inset-x-0 top-(--site-sticky-top,0px) z-sticky px-(--site-content-gutter,0px)">
      <div className="site-panel box-border flex min-h-(--summary-height) flex-wrap items-center gap-x-6 gap-y-1 border-b border-line px-4 max-md:py-2 md:px-3">
        <div className="flex min-w-0 items-center gap-2">
          <ServerBadge serverId={character.serverId} />
          <span className="min-w-0 truncate font-semibold">
            {character.characterName ?? MISSING_VALUE}
          </span>
        </div>
        <ScorePanel
          skillRates={skillRates ?? false}
          role={detail.card?.role ?? null}
          result={simulation}
          inline
        />
      </div>
    </div>
  )
}

import { type CharacterDetailView, ServerBadge } from '#entities/character'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import type { EquipmentSimulationResult } from '#pages/character-simulator/api/useEquipmentSimulation'
import { ScorePanel } from './ScorePanel'

/**
 * 캐릭터 띠가 화면 위로 나가면 창 위에 붙어 서버, 캐릭터명, 점수를 한 줄로 보인다. 높이는 화면이 정한 `--summary-height`다.
 * 모바일 사이트 메뉴의 아래에 붙고, 데스크톱에서는 사이드바를 제외한 본문 폭에 맞춘다.
 */
export function SimulatorSummaryBar({
  skillRates,
  shown,
  detail,
  simulation
}: {
  skillRates: boolean
  shown: boolean
  detail: CharacterDetailView
  simulation: EquipmentSimulationResult
}): React.JSX.Element | null {
  const { character } = detail

  if (!shown) {
    return null
  }

  return (
    <div className="fixed start-(--site-sidebar-width,0px) end-0 top-(--site-sticky-top,0px) z-sticky">
      <div className="page box-border flex h-[var(--summary-height)] max-w-[min(100%,var(--site-content-max-width,100%))] flex-wrap items-center gap-x-6 gap-y-1 border-x border-b border-line bg-canvas px-4">
        <div className="flex min-w-0 items-center gap-2">
          <ServerBadge serverId={character.serverId} />
          <span className="min-w-0 truncate font-semibold">
            {character.characterName ?? MISSING_VALUE}
          </span>
        </div>
        <ScorePanel
          skillRates={skillRates}
          role={detail.card?.role ?? null}
          result={simulation}
          inline
        />
      </div>
    </div>
  )
}

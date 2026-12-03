import { Button } from '@dfragon/ui'
import type { CharacterDetailView } from '#entities/character'
import { CharacterPageHeader } from '#widgets/character-page-header'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import type { EquipmentSimulationResult } from '#pages/character-simulator/api/useEquipmentSimulation'
import { ScorePanel } from './ScorePanel'

const integer = new Intl.NumberFormat('ko-KR')

export function SimulatorHeader({
  title,
  detail,
  simulation,
  changed,
  onReset
}: {
  title: string
  detail: CharacterDetailView
  simulation: EquipmentSimulationResult
  changed: boolean
  onReset: () => void
}): React.JSX.Element {
  return (
    <CharacterPageHeader title={title} detail={detail}>
      <ScorePanel role={detail.card?.role ?? null} result={simulation} />
      <FameStat fame={detail.character.fame} />
      <Button size="sm" disabled={!changed} onClick={onReset}>
        초기화
      </Button>
    </CharacterPageHeader>
  )
}

// 시뮬레이션은 명성을 다시 계산하지 않으므로 캐릭터의 지금 명성만 보인다.
function FameStat({ fame }: { fame: number | null }): React.JSX.Element {
  return (
    <div className="stat min-w-0 max-sm:[&_.stat-value]:text-sm">
      <span className="stat-label">명성</span>
      {fame != null ? (
        <span className="stat-value text-game-fame">{integer.format(fame)}</span>
      ) : (
        <span className="stat-value text-fg-subtle">{MISSING_VALUE}</span>
      )}
    </div>
  )
}

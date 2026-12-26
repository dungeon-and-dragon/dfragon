import { Button } from '@dfragon/ui'
import type { CharacterDetailView } from '#entities/character'
import { CharacterPageHeader } from '#widgets/character-page-header'
import { ValueWithDelta } from '#shared/ui/ValueWithDelta'
import type { EquipmentSimulationResult } from '#pages/character-simulator/api/useEquipmentSimulation'
import { ScorePanel } from './ScorePanel'

export function SimulatorHeader({
  title,
  detail,
  simulation,
  skillRates,
  changed,
  onReset
}: {
  title: string
  detail: CharacterDetailView
  simulation: EquipmentSimulationResult
  skillRates: boolean
  changed: boolean
  onReset: () => void
}): React.JSX.Element {
  const stats = (
    <>
      <ScorePanel skillRates={skillRates} role={detail.card?.role ?? null} result={simulation} />
      <FameStat fame={detail.character.fame} simulation={simulation} />
      <Button size="sm" disabled={!changed} onClick={onReset}>
        초기화
      </Button>
    </>
  )

  if (skillRates) {
    return (
      <CharacterPageHeader title={title} detail={detail}>
        {stats}
      </CharacterPageHeader>
    )
  }

  return (
    <div className="flex flex-wrap items-end gap-x-12 gap-y-4 p-4 max-sm:gap-x-6 md:p-3">
      {stats}
    </div>
  )
}

function FameStat({
  fame,
  simulation
}: {
  fame: number | null
  simulation: EquipmentSimulationResult
}): React.JSX.Element {
  const values = simulation.status === 'success' ? simulation.simulation.fame : undefined

  return (
    <div className="stat min-w-0 max-sm:[&_.stat-value]:text-sm">
      <span className="stat-label">명성</span>
      <span className="text-game-fame">
        <ValueWithDelta
          display="simulated"
          baseline={values?.baseline ?? null}
          simulated={values ? values.simulated : fame}
        />
      </span>
    </div>
  )
}

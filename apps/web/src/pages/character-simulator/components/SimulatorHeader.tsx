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
  return (
    <CharacterPageHeader title={title} detail={detail}>
      <ScorePanel skillRates={skillRates} role={detail.card?.role ?? null} result={simulation} />
      <FameStat fame={detail.character.fame} simulation={simulation} />
      <Button size="sm" disabled={!changed} onClick={onReset}>
        초기화
      </Button>
    </CharacterPageHeader>
  )
}

const signedInteger = new Intl.NumberFormat('ko-KR', { signDisplay: 'exceptZero' })

function differenceTone(difference: number): string {
  if (difference > 0) {
    return 'text-fg-success'
  }

  return 'text-fg-danger'
}

function FameStat({
  fame,
  simulation
}: {
  fame: number | null
  simulation: EquipmentSimulationResult
}): React.JSX.Element {
  if (simulation.status !== 'success' || simulation.simulation.fame === undefined) {
    return <FameValue fame={fame} difference={null} />
  }

  const { baseline, simulated } = simulation.simulation.fame

  if (simulated === null) {
    return <FameValue fame={null} difference={null} />
  }

  const difference = baseline !== null ? simulated - baseline : null

  return <FameValue fame={simulated} difference={difference} />
}

function FameValue({
  fame,
  difference
}: {
  fame: number | null
  difference: number | null
}): React.JSX.Element {
  return (
    <div className="stat min-w-0 max-sm:[&_.stat-value]:text-sm">
      <span className="stat-label">명성</span>
      {fame != null ? (
        <span className="flex items-baseline gap-2">
          <span className="stat-value text-game-fame">{integer.format(fame)}</span>
          {difference !== null && difference !== 0 && (
            <span className={`text-sm tabular-nums ${differenceTone(difference)}`}>
              {signedInteger.format(difference)}
            </span>
          )}
        </span>
      ) : (
        <span className="stat-value text-fg-subtle">{MISSING_VALUE}</span>
      )}
    </div>
  )
}

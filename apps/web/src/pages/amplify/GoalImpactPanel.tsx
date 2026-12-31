import { ArrowRightIcon } from '@dfragon/ui'
import type { UpgradeKind } from '#entities/amplify'
import {
  type CharacterDetailView,
  formatCount,
  SCORE_TONES,
  toScoreView
} from '#entities/character'
import {
  EQUIPMENT_SIMULATION_PATH,
  equipmentSimulationSchema,
  useSimulationQuery
} from '#entities/character-detail'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { useTopLoading } from '#shared/ui/use-top-loading'
import { valueDelta } from '#shared/ui/value-delta'
import { type Equipment, targetKind } from './settings'

const APPROXIMATE_CLASS = 'border-b border-dotted border-fg-subtle'

type ImpactValue = { value: number | null; approximate?: boolean; description?: string }

function ImpactStat({
  label,
  tone,
  before,
  after,
  error
}: {
  label: string
  tone: string
  before: ImpactValue
  after: ImpactValue
  error: boolean
}) {
  const delta = valueDelta({ baseline: before.value, simulated: after.value })
  const changedBackground =
    delta.value !== null && delta.value > 0 ? 'bg-success-weak' : 'bg-danger-weak'
  const deltaBackground = delta.value === 0 ? '' : changedBackground
  const approximateDelta = before.approximate || after.approximate
  const updated = after.value !== null ? formatCount(after.value) : MISSING_VALUE

  return (
    <div className="grid gap-1 rounded-control border border-line bg-surface px-3 py-2">
      <dt className="stat-label">{label}</dt>
      <dd className="m-0 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        {error ? (
          <span className="text-sm text-fg-danger">계산 오류</span>
        ) : (
          <strong
            className={`stat-value ${after.value === null ? 'text-fg-subtle' : tone} ${after.approximate ? APPROXIMATE_CLASS : ''}`}
            title={after.description}
          >
            {updated}
          </strong>
        )}
        {delta.value !== null && (
          <span className={`badge num font-semibold ${deltaBackground} ${delta.tone}`}>
            <span
              className={approximateDelta ? APPROXIMATE_CLASS : undefined}
              title={approximateDelta ? '근사값' : undefined}
            >
              {delta.text}
            </span>
          </span>
        )}
      </dd>
      <dd className="m-0 num text-xs text-fg-subtle">
        <span
          className={before.approximate ? APPROXIMATE_CLASS : undefined}
          title={before.description}
        >
          {before.value !== null ? formatCount(before.value) : MISSING_VALUE}
        </span>
        <span role="img" aria-label="에서" className="mx-1 inline-flex align-middle">
          <ArrowRightIcon className="size-icon-sm" />
        </span>
        <span
          className={after.approximate ? APPROXIMATE_CLASS : undefined}
          title={after.description}
        >
          {updated}
        </span>
      </dd>
    </div>
  )
}

export function GoalImpactPanel({
  detail,
  equipment,
  kind
}: {
  detail: CharacterDetailView
  equipment: Equipment
  kind: UpgradeKind
}) {
  const changes = equipment.flatMap((item) => {
    const target = targetKind(item, kind)
    const reinforce = item[target]

    if (reinforce <= item.current) {
      return []
    }

    return [{ slotId: item.id, reinforce, amplified: target === 'amplify', enchantId: null }]
  })
  const hasChanges = changes.length > 0
  const result = useSimulationQuery(
    detail.character,
    hasChanges ? { equipment: changes } : null,
    EQUIPMENT_SIMULATION_PATH,
    equipmentSimulationSchema,
    { debounceInitial: true, context: kind }
  )
  const loading =
    hasChanges &&
    (result.status === 'loading' || (result.status === 'success' && result.calculating))
  useTopLoading(loading)
  const error = result.status === 'error'
  const simulation = result.status === 'success' ? result.data : undefined
  const showCurrent = !simulation && !error
  const role = detail.card?.role ?? null
  const beforeScore = toScoreView({
    role,
    score: simulation ? simulation.baseline : (detail.card?.score ?? null)
  })
  const afterScore = showCurrent
    ? beforeScore
    : toScoreView({ role, score: simulation?.simulated ?? null })
  const beforeFame = simulation?.fame ? simulation.fame.baseline : detail.character.fame
  const afterFame = showCurrent ? beforeFame : (simulation?.fame?.simulated ?? null)

  return (
    <section className="site-panel p-4" aria-busy={loading} aria-live="polite">
      <dl className="m-0 grid grid-cols-2 gap-3 max-[360px]:grid-cols-1">
        <ImpactStat
          label="명성"
          tone="text-game-fame"
          before={{ value: beforeFame }}
          after={{ value: afterFame }}
          error={error}
        />
        <ImpactStat
          label={afterScore.label}
          tone={afterScore.tone !== null ? SCORE_TONES[afterScore.tone] : ''}
          before={beforeScore}
          after={afterScore}
          error={error}
        />
      </dl>
    </section>
  )
}

import { ArrowRightIcon } from '@dfragon/ui'
import { hashKey, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { UpgradeKind } from '#entities/amplify'
import {
  type CharacterDetailView,
  formatCount,
  SCORE_TONES,
  toScoreView
} from '#entities/character'
import {
  characterSimulationQuery,
  EQUIPMENT_SIMULATION_PATH,
  equipmentSimulationSchema,
  SIMULATION_DELAY_MS
} from '#entities/character-detail'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { valueDelta } from '#shared/ui/value-delta'
import { type Equipment, targetKind } from './settings'

const APPROXIMATE_CLASS = 'border-b border-dotted border-fg-subtle'

type ImpactValue = { value: number | null; approximate?: boolean; description?: string }

function ImpactStat({
  label,
  tone,
  before,
  after,
  status
}: {
  label: string
  tone: string
  before: ImpactValue
  after: ImpactValue
  status: 'loading' | 'error' | 'ready'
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
        {status === 'ready' ? (
          <strong
            className={`stat-value ${after.value === null ? 'text-fg-subtle' : tone} ${after.approximate ? APPROXIMATE_CLASS : ''}`}
            title={after.description}
          >
            {updated}
          </strong>
        ) : (
          <span className={status === 'error' ? 'text-sm text-fg-danger' : 'text-sm text-fg-muted'}>
            {status === 'error' ? '계산 오류' : '계산 중'}
          </span>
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
  const query = characterSimulationQuery(
    detail.character,
    hasChanges ? { equipment: changes } : null,
    EQUIPMENT_SIMULATION_PATH,
    equipmentSimulationSchema
  )
  const requestKey = hasChanges ? hashKey(query.queryKey) : null
  const [settledKey, setSettledKey] = useState<string | null>(null)

  useEffect(() => {
    if (requestKey === settledKey) {
      return
    }

    const timer = setTimeout(() => setSettledKey(requestKey), SIMULATION_DELAY_MS)

    return () => clearTimeout(timer)
  }, [requestKey, settledKey])

  const settled = requestKey === settledKey
  const result = useQuery({ ...query, enabled: hasChanges && settled })
  const loading = hasChanges && (!settled || result.isPending)
  const error = hasChanges && settled && result.isError
  const simulation = hasChanges && settled && result.isSuccess ? result.data : undefined
  const readyStatus = error ? 'error' : 'ready'
  const status = loading ? 'loading' : readyStatus
  const role = detail.card?.role ?? null
  const beforeScore = toScoreView({
    role,
    score: simulation ? simulation.baseline : (detail.card?.score ?? null)
  })
  const afterScore = hasChanges
    ? toScoreView({ role, score: simulation?.simulated ?? null })
    : beforeScore
  const beforeFame = simulation?.fame ? simulation.fame.baseline : detail.character.fame
  const afterFame = hasChanges ? (simulation?.fame?.simulated ?? null) : beforeFame

  return (
    <section className="site-panel p-4" aria-busy={loading} aria-live="polite">
      <dl className="m-0 grid grid-cols-2 gap-3 max-[360px]:grid-cols-1">
        <ImpactStat
          label="명성"
          tone="text-game-fame"
          before={{ value: beforeFame }}
          after={{ value: afterFame }}
          status={status}
        />
        <ImpactStat
          label={afterScore.label}
          tone={afterScore.tone !== null ? SCORE_TONES[afterScore.tone] : ''}
          before={beforeScore}
          after={afterScore}
          status={status}
        />
      </dl>
    </section>
  )
}

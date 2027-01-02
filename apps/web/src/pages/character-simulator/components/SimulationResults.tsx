import { type CharacterDetailView, SCORE_TONES, toScoreView } from '#entities/character'
import type { EquipmentSimulationResult } from '#entities/character-detail'
import { BuffStrip, buffViewOf } from '#widgets/character-page-header'
import { valueDelta } from '#shared/ui/value-delta'
import { ValueWithDelta } from '#shared/ui/ValueWithDelta'

export type ResultsProps = {
  detail: CharacterDetailView
  simulation: EquipmentSimulationResult
  buffLevel: number | null
  wornLevel: number | null
  compact?: boolean
}

export function SimulationResults({
  detail,
  simulation,
  buffLevel,
  wornLevel,
  compact = false
}: ResultsProps) {
  const role = detail.card?.role ?? null
  const data = simulation.status === 'success' ? simulation.simulation : null
  const before = toScoreView({ role, score: data?.baseline ?? null })
  const after = toScoreView({ role, score: data?.simulated ?? null })
  const busy =
    simulation.status === 'loading' || (simulation.status === 'success' && simulation.calculating)
  const unavailable = data !== null && data.baseline === null && data.simulated === null
  const failed = simulation.status === 'error'
  const fame = data?.fame
  const level = buffLevel ?? wornLevel
  const view = compact ? null : buffViewOf(detail)
  const delta = valueDelta({ baseline: wornLevel, simulated: level })

  return (
    <div className="contents" aria-live="polite" aria-busy={busy}>
      <div className="stat">
        <span className="stat-label">명성</span>
        <span className="text-game-fame">
          <ValueWithDelta
            display="simulated"
            baseline={fame?.baseline ?? null}
            simulated={fame ? fame.simulated : detail.character.fame}
          />
        </span>
      </div>
      <section className="stat" aria-label={after.label} aria-busy={busy}>
        <span className="stat-label">{after.label}</span>
        {failed && (
          <strong role="alert" className="text-fg-danger">
            계산 실패
          </strong>
        )}
        {simulation.status === 'loading' && (
          <strong role="status" className="text-fg-muted">
            계산 중
          </strong>
        )}
        {unavailable && <strong className="text-fg-muted">계산 불가</strong>}
        {!unavailable && data && (
          <span className={after.tone !== null ? SCORE_TONES[after.tone] : undefined}>
            <ValueWithDelta
              display="simulated"
              baseline={before.value}
              simulated={after.value}
              approximate={after.approximate}
              approximateDelta={before.approximate || after.approximate}
              description={after.description}
            />
          </span>
        )}
      </section>
      {level !== null &&
        (view ? (
          <div className="flex items-start gap-2">
            <BuffStrip simulated view={{ ...view, level }} character={detail.character} />
            {delta.value !== null && delta.value !== 0 && (
              <span className={`num pt-4 text-xs font-medium ${delta.tone}`}>{delta.text}</span>
            )}
          </div>
        ) : (
          <div className="stat">
            <span className="stat-label">버프 강화</span>
            <ValueWithDelta display="simulated" baseline={wornLevel} simulated={level} />
          </div>
        ))}
    </div>
  )
}

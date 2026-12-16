import { approximateScoreNote, type ListScore } from '#entities/character'
import { CharacterMetric } from './CharacterMetric'

const SCORE_NOTE_LABELS = { equipment: '장비 점수', buff: '버프 점수' } as const

function ScoreNumber({
  score,
  compact
}: {
  score: ListScore | undefined
  compact: boolean
}): React.JSX.Element {
  const approximateNote = score?.approximate
    ? approximateScoreNote(score.approximate.source, SCORE_NOTE_LABELS[score.calculator])
    : undefined

  return (
    <CharacterMetric
      kind={score?.calculator ?? 'equipment'}
      value={score?.value ?? null}
      approximateNote={approximateNote}
      compact={compact}
    />
  )
}

export function ScoreValue({ score }: { score: ListScore | undefined }): React.JSX.Element {
  return <ScoreNumber score={score} compact={false} />
}

export function ScoreLine({ score }: { score: ListScore | undefined }): React.JSX.Element {
  return <ScoreNumber score={score} compact />
}

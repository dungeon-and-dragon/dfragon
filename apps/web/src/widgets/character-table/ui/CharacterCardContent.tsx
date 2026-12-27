import { useState } from 'react'
import {
  characterImageUrl,
  CHARACTER_SERVER_NAMES,
  type SearchedCharacter
} from '#entities/character'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { CharacterMetric } from './CharacterMetric'
import { ScoreValue } from './ScoreValue'
import './character-card.css'

type CardCharacter = Pick<
  SearchedCharacter,
  'characterId' | 'serverId' | 'characterName' | 'fame' | 'score'
>

export function CharacterCardContent({
  character,
  job,
  scoreLabel
}: {
  character: CardCharacter
  job: string | null
  scoreLabel: '장비 점수' | '버프 점수' | '점수'
}): React.JSX.Element {
  const { characterName, score, serverId, fame } = character
  const [imageFailed, setImageFailed] = useState(false)

  function showMissingImage(): void {
    setImageFailed(true)
  }

  return (
    <>
      <span className="character-card-art">
        {imageFailed ? (
          <span role="img" aria-label="캐릭터 이미지 없음" className="text-fg-subtle">
            {MISSING_VALUE}
          </span>
        ) : (
          <img
            src={characterImageUrl(character)}
            alt=""
            draggable={false}
            onError={showMissingImage}
          />
        )}
      </span>
      <span className="character-card-identity">
        <span className="character-card-name" title={characterName}>
          {characterName}
        </span>
        <span className="character-card-meta">
          <span className="badge bg-inset text-fg-muted">{CHARACTER_SERVER_NAMES[serverId]}</span>
          {job && <span className="character-card-job">{job}</span>}
        </span>
      </span>
      <span className="character-card-metrics">
        <span className="character-card-metric">
          <span>명성</span>
          <CharacterMetric kind="fame" value={fame} />
        </span>
        <span className="character-card-metric">
          <span>{scoreLabel}</span>
          <ScoreValue score={score ?? undefined} />
        </span>
      </span>
    </>
  )
}

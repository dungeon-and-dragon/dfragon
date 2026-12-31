import { formatNumber, numberFormatter } from '@dfragon/lib/number-format'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { isMaxLevel } from '#entities/character/lib/character-level'
import { displayJobName } from '#entities/character/lib/job-display'
import { characterImageUrl } from '#entities/character/model/character-summary'
import type { CharacterDisplay } from '#entities/character/model/stored-character'
import { CardImage } from './CardImage'
import { ServerBadge } from './ServerBadge'

const integer = numberFormatter()

export function CharacterSummary({
  character,
  showLevel = false
}: {
  character: CharacterDisplay
  showLevel?: boolean
}): React.JSX.Element {
  const job = displayJobName(character, character.role)
  const { level } = character

  return (
    <>
      <span className="portrait portrait-sm">
        <CardImage src={characterImageUrl(character)} />
      </span>
      <span className="flex min-w-0 grow flex-col">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-semibold">{character.characterName}</span>
          {job != null && <span className="truncate text-xs text-fg-muted">{job}</span>}
          {showLevel && level != null && !isMaxLevel(level) && (
            <span className="shrink-0 num text-xs text-fg-subtle">{`Lv ${formatNumber(level)}`}</span>
          )}
        </span>
        <span className="flex min-w-0 items-center gap-2">
          <ServerBadge serverId={character.serverId} surface="control" />
          <span
            className={`num text-xs font-semibold ${character.fame == null ? 'text-fg-subtle' : 'text-game-fame'}`}
          >
            {character.fame != null ? integer.format(character.fame) : MISSING_VALUE}
          </span>
        </span>
      </span>
    </>
  )
}

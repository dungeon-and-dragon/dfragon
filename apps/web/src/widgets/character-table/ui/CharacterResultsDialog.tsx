import type { CharacterIdentity, SearchedCharacter } from '#entities/character'
import { AdventureRosterDialog, type RosterCharacter } from './AdventureRosterDialog'

function rosterCharacterOf(row: SearchedCharacter): RosterCharacter {
  const role = row.score?.calculator === 'buff' ? 'buffer' : null

  return { ...row, role, level: null, jobId: null, jobGrowId: null }
}

export function CharacterResultsDialog({
  name,
  current,
  characters,
  select,
  close
}: {
  name: string
  current: CharacterIdentity | undefined
  characters: readonly SearchedCharacter[]
  select: (character: RosterCharacter) => void
  close: () => void
}): React.JSX.Element {
  return (
    <AdventureRosterDialog
      name={name}
      current={current}
      roster={{ status: 'ready', characters: characters.map(rosterCharacterOf) }}
      compactPair
      select={select}
      close={close}
      retry={close}
    />
  )
}

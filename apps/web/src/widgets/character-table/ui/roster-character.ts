import type { SearchedCharacter } from '#entities/character'
import type { RosterCharacter } from './AdventureRosterDialog'

export function rosterCharacterOf(row: SearchedCharacter): RosterCharacter {
  const role = row.score?.calculator === 'buff' ? 'buffer' : null

  return { ...row, role, level: null, jobId: null, jobGrowId: null }
}

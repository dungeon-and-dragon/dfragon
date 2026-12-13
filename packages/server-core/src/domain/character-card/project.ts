import { characterFromDetails } from '#domain/character-from-details.js'
import type { CharacterCard } from './types.js'

export interface CharacterCardSource {
  character: Record<string, unknown>
  skillStyle: unknown
}

export function projectCharacterCard({
  character,
  skillStyle
}: CharacterCardSource): CharacterCard {
  const role = characterFromDetails(character, skillStyle)?.role() ?? null

  return { role, score: null, equipmentScore: null }
}

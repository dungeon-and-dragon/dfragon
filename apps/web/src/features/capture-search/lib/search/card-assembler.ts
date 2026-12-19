import {
  apiCharacterCardSchema,
  type CharacterCard,
  type CharacterJsonValue
} from '#entities/character'

export function buildCharacterCard(card: CharacterJsonValue | undefined): CharacterCard | null {
  const parsed = apiCharacterCardSchema.safeParse(card)
  if (!parsed.success) {
    return null
  }

  return parsed.data
}

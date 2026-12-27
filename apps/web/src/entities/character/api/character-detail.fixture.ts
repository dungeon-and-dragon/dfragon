import {
  type CharacterDetailView,
  characterDetailViewSchema
} from '#entities/character/model/character-detail-view'
import { characterDetailResponse } from '#scripts/character-response'

export {
  type CharacterDetailBody,
  characterDetailResponse
} from '#scripts/character-response'

export function characterDetailFixture(role: 'dealer' | 'buffer'): CharacterDetailView {
  return characterDetailViewSchema.parse(characterDetailResponse(role))
}

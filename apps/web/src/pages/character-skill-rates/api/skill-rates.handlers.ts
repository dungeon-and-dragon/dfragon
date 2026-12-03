import { HttpResponse, http } from 'msw'
import type { CharacterDetailView } from '#entities/character'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import {
  apiFailure,
  characterUrl,
  loadingResponse
} from '#entities/character-detail/api/character-detail.handlers'
import { skillRatesCatalogFixture, skillRatesFixture } from './skill-rates.fixture'
import { SKILL_RATES_PATH, type SkillRates } from './useSkillRates'

type Respond = () => Response | Promise<Response> | Promise<void>

export function skillRatesUrl({ character }: CharacterDetailView): string {
  return characterUrl(
    { serverId: character.serverId, characterId: character.characterId },
    SKILL_RATES_PATH
  )
}

function skillRatesStoryHandlers(detail: CharacterDetailView, respond: Respond) {
  const identity = {
    serverId: detail.character.serverId,
    characterId: detail.character.characterId
  }

  return [
    ...skillWindowHandlers([skillRatesCatalogFixture]),
    http.get(characterUrl(identity), () => HttpResponse.json(detail)),
    http.get(skillRatesUrl(detail), respond)
  ]
}

export function skillRatesResponse(skillRates: SkillRates | null): Respond {
  return () => HttpResponse.json({ skillRates })
}

export const skillRatesHandlers = {
  table: (detail: CharacterDetailView) =>
    skillRatesStoryHandlers(detail, skillRatesResponse(skillRatesFixture)),
  unsupported: (detail: CharacterDetailView) =>
    skillRatesStoryHandlers(detail, skillRatesResponse(null)),
  failed: (detail: CharacterDetailView) =>
    skillRatesStoryHandlers(detail, () => apiFailure(500, 'INTERNAL_SERVER_ERROR', '서버 오류')),
  loading: (detail: CharacterDetailView) => skillRatesStoryHandlers(detail, loadingResponse)
}

import { HttpResponse, http } from 'msw'
import type { CharacterDetailView } from '#entities/character'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import {
  apiFailure,
  characterUrl,
  loadingResponse
} from '#entities/character-detail/api/character-detail.handlers'
import type { SimulationBody } from '#pages/character-simulator/model/simulator-draft'
import { simulatorStoryHandlers } from './simulation.handlers'
import {
  skillRatesCatalogFixture,
  skillRatesFixture,
  skillRatesSimulatedFixture
} from './skill-rates.fixture'
import { SKILL_RATES_PATH, type SkillRatesSimulation } from './useSkillRatesSimulation'

type Respond = (body: SimulationBody) => Response | Promise<Response> | Promise<void>

export function skillRatesUrl({ character }: CharacterDetailView): string {
  return characterUrl(
    { serverId: character.serverId, characterId: character.characterId },
    SKILL_RATES_PATH
  )
}

function hasSimulationChanges(body: SimulationBody): boolean {
  return Object.values(body).some((value) => {
    if (Array.isArray(value)) {
      return value.length > 0
    }

    return value !== null
  })
}

export function skillRatesResponse(
  simulated: SkillRatesSimulation['simulated'] = skillRatesSimulatedFixture
): Respond {
  return (body) => {
    const changed = hasSimulationChanges(body)
    const rates = changed ? simulated : skillRatesFixture

    return HttpResponse.json({ skillRates: { baseline: skillRatesFixture, simulated: rates } })
  }
}

export const unsupportedSkillRates: Respond = () => HttpResponse.json({ skillRates: null })

export function skillRatesRoute(detail: CharacterDetailView, respond: Respond) {
  return http.post(skillRatesUrl(detail), async ({ request }) =>
    respond((await request.json()) as SimulationBody)
  )
}

function skillRatesStoryHandlers(detail: CharacterDetailView, respond: Respond) {
  return [
    ...skillWindowHandlers([skillRatesCatalogFixture]),
    skillRatesRoute(detail, respond),
    ...simulatorStoryHandlers.calculated(detail)
  ]
}

export const skillRatesHandlers = {
  table: (detail: CharacterDetailView) => skillRatesStoryHandlers(detail, skillRatesResponse()),
  unsupported: (detail: CharacterDetailView) =>
    skillRatesStoryHandlers(detail, unsupportedSkillRates),
  failed: (detail: CharacterDetailView) =>
    skillRatesStoryHandlers(detail, () => apiFailure(500, 'INTERNAL_SERVER_ERROR', '서버 오류')),
  loading: (detail: CharacterDetailView) => skillRatesStoryHandlers(detail, loadingResponse)
}

import { HttpResponse, http } from 'msw'
import type { CharacterDetailView } from '#entities/character'
import {
  SKILL_WINDOW_INDEX_URL,
  skillWindowHandlers
} from '#entities/catalog/api/skill-window.handlers'
import {
  apiFailure,
  characterUrl,
  loadingResponse
} from '#entities/character-detail/api/character-detail.handlers'
import type { SimulationBody } from '#pages/character-simulator/model/simulator-draft'
import { simulatorStoryHandlers } from './simulation.handlers'
import {
  skillDescriptionsFixture,
  skillLevelingCatalogFixture,
  skillLevelingJobSkillsFixture,
  skillLevelingRatesFixture,
  skillLevelingUnlearnedRowFixture,
  skillRatesCatalogFixture,
  skillRatesFixture,
  skillRatesSimulatedFixture,
  withBossDamage
} from './skill-rates.fixture'
import { SKILL_DESCRIPTIONS_PATH } from './useSkillDescriptions'
import {
  type JobSkill,
  SKILL_RATES_PATH,
  type SkillRatesSimulation
} from './useSkillRatesSimulation'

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

// 보낸 스킬 레벨을 그 행의 찍은 레벨로 두고, 장비로 오른 레벨과 레벨당 퍼쿨은 지금 표와 같게 둔 합성 응답이다. 배우지 않은
// 스킬은 레벨을 보냈을 때만 행이 생긴다. jobSkills가 없으면 전직 스킬 목록이 없던 옛 API 응답이다.
export function skillLevelingResponseWith(jobSkills: readonly JobSkill[] | undefined): Respond {
  return (body) => {
    const levels = new Map((body.skillLevels ?? []).map(({ skillId, level }) => [skillId, level]))
    const candidates = [...skillLevelingRatesFixture.rows, skillLevelingUnlearnedRowFixture]
    const rows = candidates.flatMap((row) => {
      const learnedLevel = levels.get(row.skillId) ?? row.learnedLevel

      if (learnedLevel === 0) {
        return []
      }

      const level = learnedLevel + row.level - row.learnedLevel
      const perCooldown =
        row.perCooldown !== null ? Math.round((row.perCooldown * level) / row.level) : null

      return [{ ...row, learnedLevel, level, perCooldown }]
    })

    const simulated = { ...skillLevelingRatesFixture, rows }
    const baseline = skillLevelingRatesFixture

    return HttpResponse.json({ skillRates: { baseline, simulated, skills: jobSkills } })
  }
}

export const skillLevelingResponse = skillLevelingResponseWith(skillLevelingJobSkillsFixture)
export const skillLevelingResponseWithoutJobSkills = skillLevelingResponseWith(undefined)

export function skillRatesRoute(detail: CharacterDetailView, respond: Respond) {
  return http.post(skillRatesUrl(detail), async ({ request }) =>
    respond((await request.json()) as SimulationBody)
  )
}

export function skillDescriptionsRoute({ character, skillStyle }: CharacterDetailView) {
  const { serverId, characterId } = character
  const { style } = skillStyle ?? {}
  const skills = [
    ...(style?.active ?? []),
    ...(style?.passive ?? []),
    ...skillLevelingJobSkillsFixture
  ]
  const url = characterUrl({ serverId, characterId }, SKILL_DESCRIPTIONS_PATH)

  return http.get(`${url}/:skillId`, ({ params }) => {
    const name = skills.find(({ skillId }) => skillId === params.skillId)?.name

    return HttpResponse.json({
      skills: skillDescriptionsFixture.filter((skill) => skill.name === name)
    })
  })
}

function skillRatesStoryHandlers(detail: CharacterDetailView, respond: Respond) {
  return [
    ...skillWindowHandlers([skillRatesCatalogFixture]),
    skillRatesRoute(detail, respond),
    skillDescriptionsRoute(detail),
    ...simulatorStoryHandlers.calculated(detail)
  ]
}

function skillLevelingStoryHandlers(
  detail: CharacterDetailView,
  catalogHandlers: ReturnType<typeof skillWindowHandlers>
) {
  return [
    ...catalogHandlers,
    skillRatesRoute(detail, skillLevelingResponse),
    skillDescriptionsRoute(detail),
    ...simulatorStoryHandlers.calculated(detail)
  ]
}

function bossResponse(body: SimulationBody) {
  const baseline = withBossDamage(skillRatesFixture)
  const simulated = hasSimulationChanges(body)
    ? withBossDamage(skillRatesSimulatedFixture)
    : baseline

  return HttpResponse.json({ skillRates: { baseline, simulated } })
}

export const skillRatesHandlers = {
  boss: (detail: CharacterDetailView) => skillRatesStoryHandlers(detail, bossResponse),
  table: (detail: CharacterDetailView) => skillRatesStoryHandlers(detail, skillRatesResponse()),
  unsupported: (detail: CharacterDetailView) =>
    skillRatesStoryHandlers(detail, unsupportedSkillRates),
  failed: (detail: CharacterDetailView) =>
    skillRatesStoryHandlers(detail, () => apiFailure(500, 'INTERNAL_SERVER_ERROR', '서버 오류')),
  loading: (detail: CharacterDetailView) => skillRatesStoryHandlers(detail, loadingResponse),
  leveling: (detail: CharacterDetailView) =>
    skillLevelingStoryHandlers(detail, skillWindowHandlers([skillLevelingCatalogFixture])),
  levelingCatalogLoading: (detail: CharacterDetailView) =>
    skillLevelingStoryHandlers(detail, [http.get(SKILL_WINDOW_INDEX_URL, loadingResponse)]),
  levelingCatalogFailed: (detail: CharacterDetailView) =>
    skillLevelingStoryHandlers(detail, [
      http.get(SKILL_WINDOW_INDEX_URL, () => new HttpResponse(null, { status: 500 }))
    ])
}

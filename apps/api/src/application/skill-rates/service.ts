import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import type { CharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import {
  type ScoreEngineInput,
  toScoreEngineInput
} from '@dfragon/server-core/domain/score/index.js'
import type { CharacterScoreSource } from '#application/character-detail/index.js'
import type {
  EquipmentSimulationInput,
  EquipmentSimulationRequest
} from '#application/equipment-simulation/index.js'
import {
  jobSkillsOf,
  learnedSkillIdsOf,
  leveledCharacter,
  type PlatinumLevels,
  platinumItemsOf,
  type SkillChanges,
  type SkillDescription,
  skillDescriptionOf,
  type SkillRates,
  type SkillRatesSimulation,
  simulatedCharacter,
  skillRatesJobOf,
  upgradedCharacter,
  withListedTitle,
  withPlatinumItems
} from '#domain/skill-rates/index.js'
import type {
  BuildSimulationInput,
  LoadCharacterScoreSource,
  LoadItemDetails,
  SkillDetail,
  SkillRatesModule
} from './ports.js'
import type { SkillDetailCache } from './skill-details.js'

export const unsupportedSkillRatesModule: SkillRatesModule = {
  requirements: async () => null,
  calculate: async () => null
}

export type SkillRatesGearChanges = Readonly<{
  oathSetOption: string | null
  platinumLevels: PlatinumLevels
}>

type WornRates = Readonly<{
  source: CharacterScoreSource
  jobId: string
  worn: ScoreEngineInput
  skills: Readonly<Record<string, SkillDetail>>
  baseline: SkillRates | null
}>

// API에는 전직의 전체 스킬 목록이 없어, 모듈이 받는 스킬 목록에 없는 변경은 거절하지 않고 버린다. 모듈도 그 스킬을 계산에 쓰지 않는다.
function usedChangesOf(changes: SkillChanges, skills: WornRates['skills']): SkillChanges {
  const isUsed = ({ skillId }: Readonly<{ skillId: string }>) => Object.hasOwn(skills, skillId)
  const levels = changes.levels.filter(isUsed)
  const evolutions = changes.evolutions.filter(isUsed)
  const enhancements = changes.enhancements.filter(isUsed)

  return { levels, evolutions, enhancements }
}

function skilledCharacter(
  character: ScoreEngineInput,
  { levels, evolutions, enhancements }: SkillChanges,
  skills: WornRates['skills']
): ScoreEngineInput | null {
  const leveled = leveledCharacter(character, levels, skills)

  if (leveled === null || (evolutions.length === 0 && enhancements.length === 0)) {
    return leveled
  }

  return upgradedCharacter(leveled, evolutions, enhancements)
}

export class SkillRatesService {
  constructor(
    private readonly loadScoreSource: LoadCharacterScoreSource,
    private readonly buildSimulationInput: BuildSimulationInput,
    private readonly loadItemDetails: LoadItemDetails,
    private readonly skillDetails: SkillDetailCache,
    private readonly module: SkillRatesModule
  ) {}

  async rates(identity: CharacterIdentity, signal: AbortSignal): Promise<SkillRates | null> {
    const wornRates = await this.wornRates(identity, signal)

    if (wornRates === null) {
      return null
    }

    return wornRates.baseline
  }

  /**
   * 기준 표와 바꾼 뒤 표를 한 번 읽은 캐릭터 원문으로 계산한다. 착용 무기가 없어 기준 표가 없어도 바꾼 장비로 계산하고, 둘 다
   * 없으면 null이다. 바꾼 캐릭터를 만들거나 계산할 수 없으면 simulated만 null이다.
   */
  async simulate(
    identity: CharacterIdentity,
    request: EquipmentSimulationRequest,
    skillChanges: SkillChanges,
    gearChanges: SkillRatesGearChanges,
    signal: AbortSignal
  ): Promise<SkillRatesSimulation | null> {
    const wornRates = await this.wornRates(identity, signal)

    if (wornRates === null) {
      return null
    }

    const { source, skills, baseline } = wornRates
    const usedChanges = usedChangesOf(skillChanges, skills)
    const built = await this.buildSimulationInput(source, request, signal)
    const simulated = await this.simulatedRates(built, usedChanges, gearChanges, wornRates, signal)

    if (baseline === null && simulated === null) {
      return null
    }

    const jobSkills = jobSkillsOf(skills)

    return { baseline, simulated, skills: jobSkills }
  }

  async descriptions(
    identity: CharacterIdentity,
    signal: AbortSignal
  ): Promise<SkillDescription[]> {
    const { payloads, items } = await this.loadScoreSource(identity, signal)
    const job = skillRatesJobOf(payloads.basic)

    if (job === null) {
      return []
    }

    const requirements = await this.module.requirements(job)
    const learned = learnedSkillIdsOf(toScoreEngineInput(payloads, items))
    const skillIds = new Set([...(requirements?.skillIds ?? []), ...learned])
    const loaded = await Promise.all(
      [...skillIds].map((skillId) => this.skillDetails.load(job.jobId, [skillId]))
    )
    const details = loaded.flatMap((skills) => Object.values(skills ?? {}))
    const descriptions = details.map((detail) => skillDescriptionOf(detail))

    return descriptions.filter((description) => description !== null)
  }

  private async simulatedRates(
    built: EquipmentSimulationInput | null,
    skillChanges: SkillChanges,
    { oathSetOption, platinumLevels }: SkillRatesGearChanges,
    { jobId, worn, skills, baseline }: WornRates,
    signal: AbortSignal
  ): Promise<SkillRates | null> {
    if (built === null) {
      return null
    }

    const { input } = built
    const changesPlatinum = Object.values(platinumLevels).some((level) => level !== null)
    const changesGear = input.simulation !== undefined || oathSetOption !== null || changesPlatinum
    const changesSkills = Object.values(skillChanges).some((changes) => changes.length > 0)

    if (!changesGear && !changesSkills) {
      return baseline
    }

    const equipped = simulatedCharacter(input, oathSetOption)

    if (equipped === null) {
      return null
    }

    const listed = withListedTitle(equipped)
    const leveledGear = await this.platinumCharacter(listed, jobId, platinumLevels, signal)

    if (leveledGear === null) {
      return null
    }

    const character = skilledCharacter(leveledGear, skillChanges, skills)

    if (character === null) {
      return null
    }

    // status는 착용 장비로 잰 값이라, 장비나 서약 세트 선택지, 플래티넘 레벨을 바꿨을 때만 착용 캐릭터를 넘겨 그 몫을 바꾸게 한다.
    const wornField = changesGear ? { worn } : {}

    return await this.module.calculate({ character, skills, ...wornField })
  }

  private async platinumCharacter(
    character: ScoreEngineInput,
    jobId: string,
    levels: PlatinumLevels,
    signal: AbortSignal
  ): Promise<ScoreEngineInput | null> {
    const platinumItems = platinumItemsOf(character, jobId, levels)
    const itemIds = Object.values(platinumItems).flatMap((item) => item?.itemId ?? [])

    if (itemIds.length === 0) {
      return character
    }

    const loaded = await this.loadItemDetails(itemIds, signal)
    const details: Record<string, CharacterPayload> = {}

    for (const itemId of itemIds) {
      const data = loaded.get(itemId)?.data

      if (data == null) {
        return null
      }

      details[itemId] = data
    }

    return withPlatinumItems(character, platinumItems, details)
  }

  private async wornRates(
    identity: CharacterIdentity,
    signal: AbortSignal
  ): Promise<WornRates | null> {
    const source = await this.loadScoreSource(identity, signal)
    const { payloads, items } = source
    const job = skillRatesJobOf(payloads.basic)

    if (job === null) {
      return null
    }

    const requirements = await this.module.requirements(job)

    if (requirements === null) {
      return null
    }

    const skills = await this.skillDetails.load(requirements.jobId, requirements.skillIds)

    if (skills === null) {
      return null
    }

    const worn = withListedTitle(toScoreEngineInput(payloads, items))
    const baseline = await this.module.calculate({ character: worn, skills })

    return { source, jobId: job.jobId, worn, skills, baseline }
  }
}

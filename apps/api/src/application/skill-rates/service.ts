import type { CharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import {
  type ScoreEngineInput,
  toScoreEngineInput
} from '@dfragon/server-core/domain/score/index.js'
import type { CharacterScoreSource } from '#application/character-detail/index.js'
import type { EquipmentSimulationRequest } from '#application/equipment-simulation/index.js'
import {
  type SkillRates,
  type SkillRatesSimulation,
  simulatedCharacter,
  skillRatesJobOf
} from '#domain/skill-rates/index.js'
import type {
  BuildSimulationInput,
  LoadCharacterScoreSource,
  SkillDetail,
  SkillRatesModule
} from './ports.js'
import type { SkillDetailCache } from './skill-details.js'

export const unsupportedSkillRatesModule: SkillRatesModule = {
  requirements: async () => null,
  calculate: async () => null
}

type WornRates = Readonly<{
  source: CharacterScoreSource
  worn: ScoreEngineInput
  skills: Readonly<Record<string, SkillDetail>>
  baseline: SkillRates | null
}>

export class SkillRatesService {
  constructor(
    private readonly loadScoreSource: LoadCharacterScoreSource,
    private readonly buildSimulationInput: BuildSimulationInput,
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
    signal: AbortSignal
  ): Promise<SkillRatesSimulation | null> {
    const wornRates = await this.wornRates(identity, signal)

    if (wornRates === null) {
      return null
    }

    const { source, worn, skills, baseline } = wornRates
    const built = await this.buildSimulationInput(source, request, signal)
    let simulated: SkillRates | null = null

    if (built !== null && built.input.simulation === undefined) {
      simulated = baseline
    } else if (built !== null) {
      const character = simulatedCharacter(built.input)

      if (character !== null) {
        simulated = await this.module.calculate({ character, skills, worn })
      }
    }

    if (baseline === null && simulated === null) {
      return null
    }

    return { baseline, simulated }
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

    const worn = toScoreEngineInput(payloads, items)
    const baseline = await this.module.calculate({ character: worn, skills })

    return { source, worn, skills, baseline }
  }
}

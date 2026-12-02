import type { CharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import { toScoreEngineInput } from '@dfragon/server-core/domain/score/index.js'
import { type SkillRates, skillRatesJobOf } from '#domain/skill-rates/index.js'
import type { LoadCharacterScoreSource, SkillRatesModule } from './ports.js'
import type { SkillDetailCache } from './skill-details.js'

export const unsupportedSkillRatesModule: SkillRatesModule = {
  requirements: async () => null,
  calculate: async () => null
}

export class SkillRatesService {
  constructor(
    private readonly loadScoreSource: LoadCharacterScoreSource,
    private readonly skillDetails: SkillDetailCache,
    private readonly module: SkillRatesModule
  ) {}

  async rates(identity: CharacterIdentity, signal: AbortSignal): Promise<SkillRates | null> {
    const { payloads, items } = await this.loadScoreSource(identity, signal)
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

    const character = toScoreEngineInput(payloads, items)

    return this.module.calculate({ character, skills })
  }
}

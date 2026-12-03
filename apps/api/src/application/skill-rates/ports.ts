import type { CharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import type { ScoreEngineInput } from '@dfragon/server-core/domain/score/index.js'
import type { CharacterScoreSource } from '#application/character-detail/index.js'
import type { SkillRates, SkillRatesJob } from '#domain/skill-rates/index.js'

export type SkillDetail = Readonly<Record<string, unknown>>

export type FetchSkillDetail = (jobId: string, skillId: string) => Promise<SkillDetail>

export type LoadCharacterScoreSource = (
  identity: CharacterIdentity,
  signal: AbortSignal
) => Promise<CharacterScoreSource>

export interface SkillRequirements {
  readonly jobId: string
  readonly skillIds: readonly string[]
}

export interface SkillRatesInput {
  readonly character: ScoreEngineInput
  readonly skills: Readonly<Record<string, SkillDetail>>
}

export interface SkillRatesModule {
  /** 지원하지 않는 전직이면 null이다. */
  requirements(job: SkillRatesJob): Promise<SkillRequirements | null>
  /** 계산을 건너뛰면 null이다. */
  calculate(input: SkillRatesInput): Promise<SkillRates | null>
}

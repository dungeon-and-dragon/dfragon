import type { CatalogDetail } from '@dfragon/server-core/domain/character-catalog/index.js'
import type { CharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import type { ScoreEngineInput, ScoreExplanation } from '@dfragon/server-core/domain/score/index.js'
import type { CharacterScoreSource } from '#application/character-detail/index.js'
import type {
  EquipmentBossStats,
  EquipmentSimulationInput,
  EquipmentSimulationRequest,
  UnavailableSimulation
} from '#application/equipment-simulation/index.js'
import type { SkillRates, SkillRatesJob } from '#domain/skill-rates/index.js'

export type SkillDetail = Readonly<Record<string, unknown>>

export type FetchSkillDetail = (jobId: string, skillId: string) => Promise<SkillDetail>

export type LoadCharacterScoreSource = (
  identity: CharacterIdentity,
  signal: AbortSignal
) => Promise<CharacterScoreSource>

export type LoadItemDetails = (
  itemIds: string[],
  signal: AbortSignal
) => Promise<ReadonlyMap<string, CatalogDetail>>

/** 새 아이템 상세나 주 스탯을 얻지 못해 바꾼 캐릭터를 만들 수 없으면 `input`이 null이다. */
export type BuildSimulationInput = (
  source: CharacterScoreSource,
  request: EquipmentSimulationRequest,
  signal: AbortSignal
) => Promise<EquipmentSimulationInput | UnavailableSimulation>

export type CalculateBossStats = (
  worn: ScoreEngineInput,
  built: EquipmentSimulationInput | null,
  signal: AbortSignal
) => Promise<EquipmentBossStats>

export interface SkillRequirements {
  readonly jobId: string
  readonly skillIds: readonly string[]
}

export interface SkillRatesInput {
  readonly character: ScoreEngineInput
  readonly skills: Readonly<Record<string, SkillDetail>>
  /** 장비를 바꾼 캐릭터면 게임이 status를 잰 실제 착용 캐릭터다. */
  readonly worn?: ScoreEngineInput
  readonly bossStats?: ScoreExplanation
}

export interface SkillRatesModule {
  readonly bossDamageVersion?: '1'
  /** 지원하지 않는 전직이면 null이다. */
  requirements(job: SkillRatesJob): Promise<SkillRequirements | null>
  /** 계산을 건너뛰면 null이다. */
  calculate(input: SkillRatesInput): Promise<SkillRates | null>
}

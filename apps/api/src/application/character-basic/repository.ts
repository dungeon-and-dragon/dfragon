import type {
  CharacterBasicInput,
  CharacterHistoryInput,
  CharacterScoreInput,
  CharacterSetsInput,
  CharacterSetupWarningsInput,
  CharacterSkillStyleInput
} from '@dfragon/database'

export interface CharacterBasicRepository {
  recordBasic(basic: CharacterBasicInput, observedAt: Date): Promise<void>
  recordSkillStyle(style: CharacterSkillStyleInput): Promise<void>
  recordScore(score: CharacterScoreInput): Promise<void>
  recordSetupWarnings(input: CharacterSetupWarningsInput): Promise<void>
  recordHistory(history: CharacterHistoryInput): Promise<void>
  recordSets(sets: CharacterSetsInput): Promise<void>
}

import type {
  CharacterBasicInput,
  CharacterHistoryInput,
  CharacterScoreInput,
  CharacterSetsInput,
  CharacterSetupWarningsInput,
  ClearPopulationCharacter,
  FinishedJobRun,
  SkillStyleSampleCharacter
} from '@dfragon/database'

export interface ScoreCalculationRepository {
  readTargets(minFame: number): Promise<ClearPopulationCharacter[]>
  readLastFinishedRun(): Promise<FinishedJobRun | undefined>
  recordScore(score: CharacterScoreInput): Promise<void>
  recordSetupWarnings(input: CharacterSetupWarningsInput): Promise<void>
  recordBasic(basic: CharacterBasicInput): Promise<void>
  recordHistory(history: CharacterHistoryInput): Promise<void>
  recordSets(sets: CharacterSetsInput): Promise<void>
}

export interface EquipmentRefetchRepository {
  readTargets(options: { topCount: number }): Promise<SkillStyleSampleCharacter[]>
  recordBasic(basic: CharacterBasicInput): Promise<void>
  recordHistory(history: CharacterHistoryInput): Promise<void>
  recordSets(sets: CharacterSetsInput): Promise<void>
}

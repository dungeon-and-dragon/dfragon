import type {
  CharacterBasicInput,
  CharacterHistoryInput,
  CharacterSetsInput,
  SkillStyleSampleCharacter
} from '@dfragon/database'

export interface EquipmentRefetchRepository {
  readTargets(options: { topCount: number }): Promise<SkillStyleSampleCharacter[]>
  recordBasic(basic: CharacterBasicInput): Promise<void>
  recordHistory(history: CharacterHistoryInput): Promise<void>
  recordSets(sets: CharacterSetsInput): Promise<void>
}

import {
  type CharacterBasicInput,
  type CharacterHistoryInput,
  type CharacterScoreInput,
  type CharacterSetsInput,
  type CharacterSetupWarningsInput,
  type CharacterSkillStyleInput,
  type DatabaseClient,
  recordCharacterBasic,
  recordCharacterHistory,
  recordCharacterScore,
  recordCharacterSetupWarnings,
  recordCharacterSets,
  recordCharacterSkillStyle
} from '@dfragon/database'
import type { CharacterBasicRepository } from '#application/character-basic/repository.js'

export class DatabaseCharacterBasicRepository implements CharacterBasicRepository {
  constructor(private readonly client: DatabaseClient) {}

  recordBasic(basic: CharacterBasicInput, observedAt: Date): Promise<void> {
    return recordCharacterBasic(this.client, basic, observedAt)
  }

  recordSkillStyle(style: CharacterSkillStyleInput): Promise<void> {
    return recordCharacterSkillStyle(this.client, style)
  }

  recordScore(score: CharacterScoreInput): Promise<void> {
    return recordCharacterScore(this.client, score)
  }

  recordSetupWarnings(input: CharacterSetupWarningsInput): Promise<void> {
    return recordCharacterSetupWarnings(this.client, input)
  }

  recordHistory(history: CharacterHistoryInput): Promise<void> {
    return recordCharacterHistory(this.client, history)
  }

  recordSets(sets: CharacterSetsInput): Promise<void> {
    return recordCharacterSets(this.client, sets)
  }
}

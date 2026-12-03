import {
  type CharacterSkillStyleInput,
  type DatabaseClient,
  type SkillStyleSampleCharacter,
  readSampleCharactersWithoutSkillStyle,
  readSkillStyleRefetchTargets,
  recordCharacterSkillStyle
} from '@dfragon/database'
import { MALE_CRUSADER_JOB } from '@dfragon/server-core/domain/male-crusader.js'
import type { SkillStyleCollectionRepository } from '#application/ranking-stats/repository.js'

export class DatabaseSkillStyleCollectionRepository implements SkillStyleCollectionRepository {
  constructor(private readonly client: DatabaseClient) {}

  readTargets(options: { refetchBefore?: Date }): Promise<SkillStyleSampleCharacter[]> {
    return readSampleCharactersWithoutSkillStyle(this.client, MALE_CRUSADER_JOB, options)
  }

  readRefetchTargets(options: {
    refetchBefore: Date
    limit: number
  }): Promise<SkillStyleSampleCharacter[]> {
    return readSkillStyleRefetchTargets(this.client, MALE_CRUSADER_JOB, options)
  }

  recordSkillStyle(style: CharacterSkillStyleInput): Promise<void> {
    return recordCharacterSkillStyle(this.client, style)
  }
}

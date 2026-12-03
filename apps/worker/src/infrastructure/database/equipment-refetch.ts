import {
  type CharacterBasicInput,
  type CharacterHistoryInput,
  type CharacterSetsInput,
  type DatabaseClient,
  type SkillStyleSampleCharacter,
  readEquipmentRefetchTargets
} from '@dfragon/database'
import { MALE_CRUSADER_JOB } from '@dfragon/server-core/domain/male-crusader.js'
import type {
  EquipmentRefetchRepository,
  ScoreCalculationRepository
} from '#application/character-score/repository.js'

type CharacterWrites = Pick<
  ScoreCalculationRepository,
  'recordBasic' | 'recordHistory' | 'recordSets'
>

// 저장은 점수 계산 repository에 맡겨, 두 job이 함께 돌아도 전용 pool 크기만큼만 쿼리를 함께 보낸다.
export class DatabaseEquipmentRefetchRepository implements EquipmentRefetchRepository {
  constructor(
    private readonly client: DatabaseClient,
    private readonly writes: CharacterWrites
  ) {}

  readTargets(options: { topCount: number }): Promise<SkillStyleSampleCharacter[]> {
    return readEquipmentRefetchTargets(this.client, MALE_CRUSADER_JOB, options)
  }

  recordBasic(basic: CharacterBasicInput): Promise<void> {
    return this.writes.recordBasic(basic)
  }

  recordHistory(history: CharacterHistoryInput): Promise<void> {
    return this.writes.recordHistory(history)
  }

  recordSets(sets: CharacterSetsInput): Promise<void> {
    return this.writes.recordSets(sets)
  }
}

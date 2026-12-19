import {
  type CharacterBasicInput,
  type CharacterHistoryInput,
  type CharacterSetsInput,
  type DatabaseClient,
  type SkillStyleSampleCharacter,
  readEquipmentRefetchTargets,
  recordCharacterBasic,
  recordCharacterHistory,
  recordCharacterSets
} from '@dfragon/database'
import { MALE_CRUSADER_JOB } from '@dfragon/server-core/domain/male-crusader.js'
import PQueue from 'p-queue'
import type { EquipmentRefetchRepository } from '#application/equipment-refetch/repository.js'

// 저장을 전용 pool 크기만큼만 함께 보내 Prisma transaction이 연결을 기다리다 P2028로 끝나지 않게 한다.
export const EQUIPMENT_REFETCH_POOL = { maxConnections: 8 }

export class DatabaseEquipmentRefetchRepository implements EquipmentRefetchRepository {
  private readonly writes = new PQueue({ concurrency: EQUIPMENT_REFETCH_POOL.maxConnections })

  constructor(private readonly client: DatabaseClient) {}

  readTargets(options: { topCount: number }): Promise<SkillStyleSampleCharacter[]> {
    return readEquipmentRefetchTargets(this.client, MALE_CRUSADER_JOB, options)
  }

  recordBasic(basic: CharacterBasicInput): Promise<void> {
    return this.writes.add(() => recordCharacterBasic(this.client, basic))
  }

  recordHistory(history: CharacterHistoryInput): Promise<void> {
    return this.writes.add(() => recordCharacterHistory(this.client, history))
  }

  recordSets(sets: CharacterSetsInput): Promise<void> {
    return this.writes.add(() => recordCharacterSets(this.client, sets))
  }
}

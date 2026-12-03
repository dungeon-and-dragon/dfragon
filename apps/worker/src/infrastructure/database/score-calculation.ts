import {
  type CharacterBasicInput,
  type CharacterHistoryInput,
  type CharacterScoreInput,
  type CharacterSetsInput,
  type ClearPopulationCharacter,
  type DatabaseClient,
  type FinishedJobRun,
  type SkillStyleSampleCharacter,
  readClearPopulation,
  readEquipmentRefetchTargets,
  readLastFinishedJobRun,
  recordCharacterBasic,
  recordCharacterHistory,
  recordCharacterScore,
  recordCharacterSets
} from '@dfragon/database'
import { MALE_CRUSADER_JOB } from '@dfragon/server-core/domain/male-crusader.js'
import PQueue from 'p-queue'
import type { ScoreCalculationRepository } from '#application/character-score/repository.js'

// 점수 계산은 Neople 동시 요청 수만큼(2026-12-03 운영 608명) 캐릭터를 함께 저장한다. 저장을 전용 pool 크기만큼만 함께 보내
// 공용 pool을 쓰는 다른 job과 이 job의 transaction이 연결을 기다리다 Prisma의 시작 대기 2초를 넘겨 P2028로 끝나지 않게 한다.
export const SCORE_CALCULATION_POOL = { maxConnections: 8 }

export class DatabaseScoreCalculationRepository implements ScoreCalculationRepository {
  private readonly writes = new PQueue({ concurrency: SCORE_CALCULATION_POOL.maxConnections })

  constructor(
    private readonly client: DatabaseClient,
    private readonly jobName: string
  ) {}

  // 비활성 캐릭터는 30일 동안 접속하지 않아 장비가 지난 계산과 같으므로 상세를 다시 받지 않는다.
  readTargets(minFame: number): Promise<ClearPopulationCharacter[]> {
    return readClearPopulation(this.client, minFame, 'active-only')
  }

  readLastFinishedRun(): Promise<FinishedJobRun | undefined> {
    return readLastFinishedJobRun(this.client, this.jobName)
  }

  readRefetchTargets(options: {
    refetchBefore: Date
    topCount: number
    limit: number
  }): Promise<SkillStyleSampleCharacter[]> {
    return readEquipmentRefetchTargets(this.client, MALE_CRUSADER_JOB, options)
  }

  recordScore(score: CharacterScoreInput): Promise<void> {
    return this.writes.add(() => recordCharacterScore(this.client, score))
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

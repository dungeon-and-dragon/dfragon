import type {
  JobSkillAdoptionSnapshot,
  MaleCrusaderRole,
  SkillAdoptionSampleFilter,
  SkillStyleSampleJob
} from '@dfragon/database'
import { SKILL_STYLE_SAMPLE_TOP_COUNT } from '@dfragon/lib'
import { z } from 'zod'
import { MALE_CRUSADER_JOB, isMaleCrusaderJob } from '@dfragon/server-core/domain/male-crusader.js'
import { roundAverageFame } from '#domain/ranking-stats/index.js'
import { defineJob, LAST_PATCH_DATE, LAST_PATCH_STARTED_AT } from '#application/jobs/index.js'
import type { StatsJobRepository } from './repository.js'

const DAILY_AT_MIDNIGHT = '0 0 * * *'
// 매시 정각의 다시 받기 job이 끝난 뒤에 돈다.
export const HOURLY_AT_HALF_PAST = '30 * * * *'
// 운영 크기 합성 데이터(캐릭터 55.8만, 스킬 스타일 40.4만 행, PostgreSQL 18.6)에서 통계는 0.3초, 스킬 채택률은
// 82 전직에 22.5초 걸렸다. 운영 장비와 설정 차이를 감안해 열 배 넘게 둔다.
const CHARACTER_STATS_DELAY_MINUTES = 5
const SKILL_ADOPTION_DELAY_MINUTES = 10
// 세트를 받은 캐릭터 70만 명의 합성 데이터(PostgreSQL 18.7)에서 표본별로 약 8초 걸렸다. 위와 같이 넉넉히 둔다.
const SET_ADOPTION_DELAY_MINUTES = 5
// 같은 합성 데이터에 아이템 149만 행을 더해 약 15초 걸렸다. 위와 같이 넉넉히 둔다.
const ITEM_ADOPTION_DELAY_MINUTES = 10

export function rolesOf(job: SkillStyleSampleJob): (MaleCrusaderRole | undefined)[] {
  if (isMaleCrusaderJob(job)) {
    return [undefined, 'dealer', 'buffer']
  }

  return [undefined]
}

export type SkillAdoptionSnapshotArgs = {
  snapshotDate: string
  fetchedFrom?: Date
  fetchedBefore?: Date
}

function skillAdoptionFilter(fetchedFrom?: Date, fetchedBefore?: Date): SkillAdoptionSampleFilter {
  return { activeOnly: true, topCount: SKILL_STYLE_SAMPLE_TOP_COUNT, fetchedFrom, fetchedBefore }
}

export class StatsJobService {
  constructor(
    private readonly repository: StatsJobRepository,
    private readonly now: () => Date = () => new Date()
  ) {}

  async computeCharacterStats(): Promise<{ total: number }> {
    const computedAt = this.now()
    const stats = roundAverageFame(await this.repository.readCharacterStats())
    await this.repository.saveCharacterStats({ ...stats, computedAt })

    return { total: stats.total }
  }

  async computeSkillAdoption(
    reportProgress: (done: number, total: number) => void
  ): Promise<{ jobGrows: number; deleted: number }> {
    const startedAt = this.now()
    const filter = skillAdoptionFilter(new Date(LAST_PATCH_STARTED_AT))
    const jobGrows = await this.repository.readFamedJobGrows()
    reportProgress(0, jobGrows.length)
    for (const [index, jobGrow] of jobGrows.entries()) {
      for (const role of rolesOf(jobGrow)) {
        const computedAt = this.now()
        const adoption = await this.repository.readJobSkillAdoption({ ...jobGrow, role }, filter)
        await this.repository.saveJobSkillAdoption({ ...jobGrow, role, computedAt, adoption })
      }
      reportProgress(index + 1, jobGrows.length)
    }
    // 이번 실행이 저장한 행은 시작 시각 이후에 계산했으므로, 남은 것은 명성 있는 캐릭터가 없어진 전직의 행이다.
    const deleted = await this.repository.deleteJobSkillAdoptionComputedBefore(startedAt)

    return { jobGrows: jobGrows.length, deleted }
  }

  async computeSkillAdoptionSnapshot(
    { snapshotDate, fetchedFrom, fetchedBefore }: SkillAdoptionSnapshotArgs,
    reportProgress: (done: number, total: number) => void
  ): Promise<{ jobGrows: number; rows: number }> {
    const jobGrows = await this.repository.readFamedJobGrows()
    const snapshots: JobSkillAdoptionSnapshot[] = []
    const filter = skillAdoptionFilter(fetchedFrom, fetchedBefore)

    reportProgress(0, jobGrows.length)

    for (const [index, jobGrow] of jobGrows.entries()) {
      for (const role of rolesOf(jobGrow)) {
        const computedAt = this.now()
        const adoption = await this.repository.readJobSkillAdoption({ ...jobGrow, role }, filter)

        snapshots.push({ ...jobGrow, role, computedAt, adoption })
      }

      reportProgress(index + 1, jobGrows.length)
    }

    await this.repository.replaceSkillAdoptionDateSnapshots({ snapshotDate, snapshots })

    return { jobGrows: jobGrows.length, rows: snapshots.length }
  }

  async computeSetAdoption(): Promise<{ combinations: number }> {
    const computedAt = this.now()
    const combinations = await this.repository.replaceSetAdoption({
      computedAt,
      maleCrusader: MALE_CRUSADER_JOB
    })

    return { combinations }
  }

  async computeItemAdoption(): Promise<{ items: number }> {
    const computedAt = this.now()
    const items = await this.repository.replaceItemAdoption({
      computedAt,
      maleCrusader: MALE_CRUSADER_JOB
    })

    return { items }
  }
}

export function createCharacterStatsJob(service: StatsJobService) {
  return defineJob({
    name: 'character-stats',
    displayName: '통계',
    description: '통계 화면에 쓰는 집계를 계산해 저장합니다.',
    schedule: DAILY_AT_MIDNIGHT,
    argsSchema: z.object({}),
    delayMinutes: CHARACTER_STATS_DELAY_MINUTES,
    neopleApi: null,
    run: () => service.computeCharacterStats()
  })
}

export function createSkillAdoptionJob(service: StatsJobService) {
  return defineJob({
    name: 'skill-adoption',
    displayName: '스킬 채택률',
    description: `전직별 명성 상위 ${SKILL_STYLE_SAMPLE_TOP_COUNT}명 안의 활성 캐릭터를 대상으로 마지막 패치(${LAST_PATCH_STARTED_AT}) 이후에 수집한 스킬 스타일로 채택률을 계산합니다.`,
    schedule: DAILY_AT_MIDNIGHT,
    argsSchema: z.object({}),
    delayMinutes: SKILL_ADOPTION_DELAY_MINUTES,
    neopleApi: null,
    run: (_args, { reportProgress }) => service.computeSkillAdoption(reportProgress)
  })
}

// 같은 날짜의 값을 덮어쓰므로, 이름을 잘못 쓴 인자나 아무 행도 들 수 없는 범위는 저장 전에 거절한다.
const skillAdoptionSnapshotArgs = z
  .strictObject({
    snapshotDate: z.iso.date(),
    fetchedFrom: z.iso.datetime({ offset: true }).optional(),
    fetchedBefore: z.iso.datetime({ offset: true }).optional()
  })
  .refine(
    ({ fetchedFrom, fetchedBefore }) =>
      fetchedFrom === undefined ||
      fetchedBefore === undefined ||
      Date.parse(fetchedFrom) < Date.parse(fetchedBefore)
  )

export function createSkillAdoptionSnapshotJob(service: StatsJobService) {
  return defineJob({
    name: 'skill-adoption-snapshot',
    displayName: '스킬 채택률 날짜 저장',
    description: `전직별 명성 상위 ${SKILL_STYLE_SAMPLE_TOP_COUNT}명 안의 활성 캐릭터의 스킬 채택률을 계산해 snapshotDate 날짜로 저장합니다. fetchedFrom, fetchedBefore를 주면 그 범위에 받은 스킬 스타일만 셉니다. 같은 날짜로 다시 실행하면 그 날짜의 값을 바꿉니다.`,
    argsSchema: skillAdoptionSnapshotArgs,
    delayMinutes: SKILL_ADOPTION_DELAY_MINUTES,
    neopleApi: null,
    run: ({ snapshotDate, fetchedFrom, fetchedBefore }, { reportProgress }) => {
      const fromDate = fetchedFrom !== undefined ? new Date(fetchedFrom) : undefined
      const beforeDate = fetchedBefore !== undefined ? new Date(fetchedBefore) : undefined

      return service.computeSkillAdoptionSnapshot(
        { snapshotDate, fetchedFrom: fromDate, fetchedBefore: beforeDate },
        reportProgress
      )
    }
  })
}

// 운영의 패치 전 날짜 저장(2026-12-02)은 22초 걸렸다. 패치 뒤 받은 스킬 스타일만 세므로 그보다 길지 않다.
export function createSkillAdoptionPatchRefreshJob(service: StatsJobService) {
  return defineJob({
    name: 'skill-adoption-patch-refresh',
    displayName: '패치 뒤 스킬 채택률 갱신',
    description: `1시간마다 전직별 명성 상위 ${SKILL_STYLE_SAMPLE_TOP_COUNT}명 안의 활성 캐릭터의 스킬 채택률을 마지막 패치(${LAST_PATCH_STARTED_AT}) 뒤에 받은 스킬 스타일로 계산해 패치 날짜(${LAST_PATCH_DATE})의 값을 바꿉니다.`,
    schedule: HOURLY_AT_HALF_PAST,
    argsSchema: z.strictObject({}),
    delayMinutes: SKILL_ADOPTION_DELAY_MINUTES,
    neopleApi: null,
    run: (_args, { reportProgress }) => {
      const fetchedFrom = new Date(LAST_PATCH_STARTED_AT)

      return service.computeSkillAdoptionSnapshot(
        { snapshotDate: LAST_PATCH_DATE, fetchedFrom },
        reportProgress
      )
    }
  })
}

export function createSetAdoptionJob(service: StatsJobService) {
  return defineJob({
    name: 'set-adoption',
    displayName: '세트 선택 비율',
    description:
      '세트 값을 받은 캐릭터의 장비 세트, 서약 세트 선택 수를 표본, 전직별로 계산해 저장합니다.',
    schedule: DAILY_AT_MIDNIGHT,
    argsSchema: z.object({}),
    delayMinutes: SET_ADOPTION_DELAY_MINUTES,
    neopleApi: null,
    run: () => service.computeSetAdoption()
  })
}

export function createItemAdoptionJob(service: StatsJobService) {
  return defineJob({
    name: 'item-adoption',
    displayName: '무기, 유일 장비 선택 비율',
    description:
      '세트 값을 받은 캐릭터가 낀 무기와 유일 장비의 선택 수를 표본, 전직별로 계산해 저장합니다.',
    schedule: DAILY_AT_MIDNIGHT,
    argsSchema: z.object({}),
    delayMinutes: ITEM_ADOPTION_DELAY_MINUTES,
    neopleApi: null,
    run: () => service.computeItemAdoption()
  })
}

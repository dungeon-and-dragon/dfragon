import type { MaleCrusaderRole, SkillStyleSampleJob } from '@dfragon/database'
import { SKILL_STYLE_SAMPLE_TOP_COUNT } from '@dfragon/lib'
import { z } from 'zod'
import { MALE_CRUSADER_JOB, isMaleCrusaderJob } from '@dfragon/server-core/domain/male-crusader.js'
import { roundAverageFame } from '#domain/ranking-stats/index.js'
import { defineJob, LAST_PATCH_STARTED_AT } from '#application/jobs/index.js'
import type { StatsJobRepository } from './repository.js'

const DAILY_AT_MIDNIGHT = '0 0 * * *'
// 운영 크기 합성 데이터(캐릭터 55.8만, 스킬 스타일 40.4만 행, PostgreSQL 18.6)에서 통계는 0.3초, 스킬 채택률은
// 82 전직에 22.5초 걸렸다. 운영 장비와 설정 차이를 감안해 열 배 넘게 둔다.
const CHARACTER_STATS_DELAY_MINUTES = 5
const SKILL_ADOPTION_DELAY_MINUTES = 10
// 세트를 받은 캐릭터 70만 명의 합성 데이터(PostgreSQL 18.7)에서 표본별로 약 8초 걸렸다. 위와 같이 넉넉히 둔다.
const SET_ADOPTION_DELAY_MINUTES = 5
// 같은 합성 데이터에 아이템 149만 행을 더해 약 15초 걸렸다. 위와 같이 넉넉히 둔다.
const ITEM_ADOPTION_DELAY_MINUTES = 10

function rolesOf(job: SkillStyleSampleJob): (MaleCrusaderRole | undefined)[] {
  if (isMaleCrusaderJob(job)) {
    return [undefined, 'dealer', 'buffer']
  }

  return [undefined]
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
    const fetchedFrom = new Date(LAST_PATCH_STARTED_AT)
    const filter = {
      activeOnly: true,
      topCount: SKILL_STYLE_SAMPLE_TOP_COUNT,
      fetchedFrom
    }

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

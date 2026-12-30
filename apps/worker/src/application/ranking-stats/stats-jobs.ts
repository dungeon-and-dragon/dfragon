import type { MaleCrusaderRole, SkillStyleSampleJob } from '@dfragon/database'
import { z } from 'zod'
import { MALE_CRUSADER_JOB, isMaleCrusaderJob } from '@dfragon/server-core/domain/male-crusader.js'
import { defineJob } from '#application/jobs/index.js'
import type { StatsJobRepository } from './repository.js'

const DAILY_AT_MIDNIGHT = '0 0 * * *'
// 운영 크기 합성 데이터(캐릭터 55.8만, 스킬 스타일 40.4만 행, PostgreSQL 18.6)에서 스킬 채택률은
// 82 전직에 22.5초 걸렸다. 운영 장비와 설정 차이를 감안해 열 배 넘게 둔다.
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

  async computeSkillAdoption(
    reportProgress: (done: number, total: number) => void
  ): Promise<{ jobGrows: number; deleted: number }> {
    const startedAt = this.now()
    const settings = await this.repository.readStatsSetting()
    const filter = {
      activeOnly: true,
      topCount: settings.skillTopCount,
      minFame: settings.minFame,
      chainTopCount: settings.skillChainTopCount,
      fetchedFrom: settings.lastPatchStartedAt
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
    const { setTopCount, minFame } = await this.repository.readStatsSetting()
    const combinations = await this.repository.replaceSetAdoption({
      computedAt,
      topCount: setTopCount,
      minFame,
      maleCrusader: MALE_CRUSADER_JOB
    })

    return { combinations }
  }

  async computeItemAdoption(): Promise<{ items: number }> {
    const computedAt = this.now()
    const { setTopCount, minFame } = await this.repository.readStatsSetting()
    const items = await this.repository.replaceItemAdoption({
      computedAt,
      topCount: setTopCount,
      minFame,
      maleCrusader: MALE_CRUSADER_JOB
    })

    return { items }
  }
}

export function createSkillAdoptionJob(service: StatsJobService) {
  return defineJob({
    name: 'skill-adoption',
    displayName: '스킬 채택률',
    description:
      '통계 설정의 명성 하한과 전직별 상위 인원을 적용합니다. 설정한 패치 시작 시각 이후에 수집한 활성 캐릭터의 스킬로 채택률과 상위 체인을 계산합니다.',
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
      '통계 설정의 명성 하한과 장비 상위 인원을 각 표본에 적용해 전직별 장비 세트, 서약 세트 선택 수를 계산합니다.',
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
      '통계 설정의 명성 하한과 장비 상위 인원을 각 표본에 적용해 전직별 무기와 유일 장비 선택 수를 계산합니다.',
    schedule: DAILY_AT_MIDNIGHT,
    argsSchema: z.object({}),
    delayMinutes: ITEM_ADOPTION_DELAY_MINUTES,
    neopleApi: null,
    run: () => service.computeItemAdoption()
  })
}

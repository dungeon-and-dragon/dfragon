import type { SkillStyleSampleCharacter } from '@dfragon/database'
import { z } from 'zod'
import { defineJob, fetchGroupWithRetry, NEOPLE_APIS } from '#application/jobs/index.js'
import type { SkillStyleCollectionPorts } from './ports.js'
import type { SkillStyleCollectionRepository } from './repository.js'

export { UNAVAILABLE_PAUSE_MS } from '#application/jobs/index.js'

// 운영 표본 35.5만 명(2026-11-10)을 초당 40건으로 처음부터 채우면 2시간 반이 걸린다.
// 다른 수집과 Neople 요청을 나눠 보내므로 두 배 넘게 둔다.
const DELAY_MINUTES = 6 * 60

export type SkillStyleCollectionSummary = {
  characters: number
  saved: number
  skipped: number
}

export class SkillStyleCollectionService {
  constructor(
    private readonly repository: SkillStyleCollectionRepository,
    private readonly ports: SkillStyleCollectionPorts
  ) {}

  /** 저장한 캐릭터는 다음 실행의 대상에서 빠지므로, 도중에 끝난 수집은 같은 인자로 다시 실행하면 남은 캐릭터부터 받는다. */
  async collect(
    { refetchBefore }: { refetchBefore?: Date },
    reportProgress: (done: number, total: number) => void
  ): Promise<SkillStyleCollectionSummary> {
    const targets = await this.repository.readTargets({ refetchBefore })

    return this.fetchAndRecord(targets, reportProgress)
  }

  /** 받은 캐릭터는 refetchBefore 뒤에 받은 행이 되어 다음 실행의 대상에서 빠진다. */
  async refetch(
    options: { refetchBefore: Date; limit: number },
    reportProgress: (done: number, total: number) => void
  ): Promise<SkillStyleCollectionSummary> {
    const targets = await this.repository.readRefetchTargets(options)

    return this.fetchAndRecord(targets, reportProgress)
  }

  private async fetchAndRecord(
    targets: readonly SkillStyleSampleCharacter[],
    reportProgress: (done: number, total: number) => void
  ): Promise<SkillStyleCollectionSummary> {
    const { fetchSkillStyle, readConcurrency, now, pause, report } = this.ports
    const counts = { saved: 0, skipped: 0 }
    reportProgress(0, targets.length)

    let done = 0
    while (done < targets.length) {
      const group = targets.slice(done, done + readConcurrency())
      const results = await fetchGroupWithRetry(
        group,
        (characters) => Promise.all(characters.map((character) => fetchSkillStyle(character, now))),
        {
          isUnavailable: (result) => result.status === 'unavailable',
          pause,
          onUnavailable: ({ attempted, unavailable, paused }) => {
            report('SKILL_STYLE_NEOPLE_UNAVAILABLE', {
              done,
              characters: attempted,
              unavailable: unavailable.length,
              paused: paused ? 1 : 0
            })
          }
        }
      )

      for (const [index, result] of results.entries()) {
        if (result.status === 'unavailable') {
          report('SKILL_STYLE_CHARACTER_SKIPPED', { position: done + index })
        }
      }

      for (const result of results) {
        if (result.status === 'fetched') {
          await this.repository.recordSkillStyle(result.style)
          counts.saved++
        } else {
          counts.skipped++
        }
      }

      done += group.length
      reportProgress(done, targets.length)
    }

    return { characters: targets.length, ...counts }
  }
}

export function createSkillStyleCollectionJob(service: SkillStyleCollectionService) {
  return defineJob({
    name: 'skill-style-collection',
    displayName: '스킬 스타일 수집',
    description:
      '매주 금요일 스킬 채택률 표본 가운데 스킬 스타일이 없는 활성 캐릭터의 스킬 스타일을 Neople에서 받아 저장합니다. refetchBefore(시간대가 있는 시각)를 주면 그보다 이르게 받은 활성 캐릭터도 다시 받습니다. 같은 인자로 다시 실행하면 남은 캐릭터부터 받습니다.',
    schedule: '0 0 * * 5',
    // 정기 실행은 인자 없이 돌고, 이름을 잘못 쓴 인자는 버리지 않고 거절해 의도와 다른 대상을 받지 않는다.
    argsSchema: z.strictObject({ refetchBefore: z.iso.datetime({ offset: true }).optional() }),
    delayMinutes: DELAY_MINUTES,
    neopleApi: NEOPLE_APIS.skillStyle,
    run: ({ refetchBefore }, { reportProgress }) => {
      const before = refetchBefore !== undefined ? new Date(refetchBefore) : undefined

      return service.collect({ refetchBefore: before }, reportProgress)
    }
  })
}

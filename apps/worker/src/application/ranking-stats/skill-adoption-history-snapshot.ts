import type {
  CharacterSkillStyleHistorySource,
  JobSkillAdoptionQuery,
  JobSkillAdoptionSnapshot,
  SkillAdoptionStyle,
  SkillStyleSampleCharacter
} from '@dfragon/database'
import { SKILL_STYLE_SAMPLE_TOP_COUNT } from '@dfragon/lib'
import type { ParseCharacterSkillStyle } from '@dfragon/server-core/application/character-basic/ports.js'
import { z } from 'zod'
import { defineJob } from '#application/jobs/index.js'
import type { SkillAdoptionHistorySnapshotRepository } from './repository.js'
import { rolesOf } from './stats-jobs.js'

// 스킬 스타일 원문은 캐릭터당 수십 KB라, 전직 하나의 표본 원문을 한꺼번에 메모리에 올리지 않게 묶어 읽는다.
const SOURCE_READ_BATCH_SIZE = 500
// 장비 채택률 날짜 저장과 같은 표본을 같은 이력 테이블에서 읽으므로 같은 여유를 둔다.
const SKILL_ADOPTION_HISTORY_SNAPSHOT_DELAY_MINUTES = 30

export type SkillAdoptionHistorySnapshotArgs = {
  snapshotDate: string
  observedBefore: Date
}

export type SkillAdoptionHistorySnapshotPorts = {
  parseSkillStyle: ParseCharacterSkillStyle
  now: () => Date
}

function batchesOf<Item>(items: readonly Item[], size: number): Item[][] {
  const batches: Item[][] = []

  for (let start = 0; start < items.length; start += size) {
    batches.push(items.slice(start, start + size))
  }

  return batches
}

export class SkillAdoptionHistorySnapshotService {
  constructor(
    private readonly repository: SkillAdoptionHistorySnapshotRepository,
    private readonly ports: SkillAdoptionHistorySnapshotPorts
  ) {}

  // 원문을 받을 때의 전직이 지금 전직과 다르면 예전 전직의 스킬이라 세지 않는다.
  private parse(
    { jobId, jobGrowId, body }: CharacterSkillStyleHistorySource,
    job: JobSkillAdoptionQuery
  ): SkillAdoptionStyle | undefined {
    if (jobId !== job.jobId || jobGrowId !== job.jobGrowId) {
      return undefined
    }

    return this.ports.parseSkillStyle({ ...body, jobId, jobGrowId })
  }

  private async readStyles(
    characters: readonly SkillStyleSampleCharacter[],
    job: JobSkillAdoptionQuery,
    observedBefore: Date
  ): Promise<SkillAdoptionStyle[]> {
    const styles: SkillAdoptionStyle[] = []

    for (const batch of batchesOf(characters, SOURCE_READ_BATCH_SIZE)) {
      const sources = await this.repository.readSources(batch, { observedBefore })

      for (const source of sources) {
        const style = this.parse(source, job)

        if (style !== undefined) {
          styles.push(style)
        }
      }
    }

    return styles
  }

  async compute(
    { snapshotDate, observedBefore }: SkillAdoptionHistorySnapshotArgs,
    reportProgress: (done: number, total: number) => void
  ): Promise<{ jobGrows: number; rows: number }> {
    const jobGrows = await this.repository.readFamedJobGrows()
    const snapshots: JobSkillAdoptionSnapshot[] = []

    reportProgress(0, jobGrows.length)

    for (const [index, jobGrow] of jobGrows.entries()) {
      for (const role of rolesOf(jobGrow)) {
        const job = { ...jobGrow, role }
        const computedAt = this.ports.now()
        const sample = await this.repository.readSample(job, {
          topCount: SKILL_STYLE_SAMPLE_TOP_COUNT
        })
        const styles = await this.readStyles(sample.characters, job, observedBefore)
        const counts = await this.repository.readAdoptionOfStyles(styles)
        const adoption = { minFame: sample.minFame, ...counts }

        snapshots.push({ ...job, computedAt, adoption })
      }

      reportProgress(index + 1, jobGrows.length)
    }

    await this.repository.replaceSnapshots({ snapshotDate, snapshots })

    return { jobGrows: jobGrows.length, rows: snapshots.length }
  }
}

// 같은 날짜의 값을 덮어쓰므로, 이름을 잘못 쓴 인자는 저장 전에 거절한다.
const skillAdoptionHistorySnapshotArgs = z.strictObject({
  snapshotDate: z.iso.date(),
  observedBefore: z.iso.datetime({ offset: true })
})

export function createSkillAdoptionHistorySnapshotJob(
  service: SkillAdoptionHistorySnapshotService
) {
  return defineJob({
    name: 'skill-adoption-history-snapshot',
    displayName: '스킬 채택률 이력 날짜 저장',
    description: `전직별 명성 상위 ${SKILL_STYLE_SAMPLE_TOP_COUNT}명 안의 활성 캐릭터의 스킬 채택률을 observedBefore보다 이르게 받은 가장 새 스킬 스타일 이력 원문으로 계산해 snapshotDate 날짜로 저장합니다. 원문을 받을 때의 전직이 지금과 다르거나 원문이 없는 캐릭터는 세지 않습니다. 같은 날짜로 다시 실행하면 그 날짜의 값을 바꾸고, Neople은 부르지 않습니다.`,
    argsSchema: skillAdoptionHistorySnapshotArgs,
    delayMinutes: SKILL_ADOPTION_HISTORY_SNAPSHOT_DELAY_MINUTES,
    neopleApi: null,
    run: ({ snapshotDate, observedBefore }, { reportProgress }) => {
      const beforeDate = new Date(observedBefore)

      return service.compute({ snapshotDate, observedBefore: beforeDate }, reportProgress)
    }
  })
}

import type {
  CharacterSets,
  EquipmentAdoptionDateSnapshot,
  EquipmentAdoptionSections,
  SkillStyleSampleCharacter
} from '@dfragon/database'
import { PATCH_SAMPLE_TOP_COUNT } from '@dfragon/lib'
import { z } from 'zod'
import { countEquipmentAdoption } from '#domain/ranking-stats/index.js'
import { defineJob, LAST_PATCH_DATE, LAST_PATCH_STARTED_AT } from '#application/jobs/index.js'
import type { EquipmentAdoptionSnapshotPorts } from './ports.js'
import type { EquipmentAdoptionSnapshotRepository } from './repository.js'
import { HOURLY_AT_HALF_PAST, rolesOf } from './stats-jobs.js'

// 운영 섹션 이력 표본에서 장비, 아바타, 크리쳐, 서약 원문은 캐릭터당 평균 약 29KB였다.
// 한 번에 읽는 캐릭터 수를 묶어 전직 하나의 표본 원문을 한꺼번에 메모리에 올리지 않는다.
const SECTION_READ_BATCH_SIZE = 500
// 같은 크기의 합성 원문으로 전직 하나의 표본 5000명이 1.9초(PostgreSQL 18.6) 걸렸다. 운영 활성 표본은 약 25만 명이라
// 100초 안팎이고, 운영 장비와 설정 차이를 감안해 열 배 넘게 둔다.
const EQUIPMENT_ADOPTION_SNAPSHOT_DELAY_MINUTES = 30

export type EquipmentAdoptionSnapshotArgs = {
  snapshotDate: string
  observedBefore?: Date
  refetchedFrom?: Date
}

function batchesOf<Item>(items: readonly Item[], size: number): Item[][] {
  const batches: Item[][] = []

  for (let start = 0; start < items.length; start += size) {
    batches.push(items.slice(start, start + size))
  }

  return batches
}

export class EquipmentAdoptionSnapshotService {
  constructor(
    private readonly repository: EquipmentAdoptionSnapshotRepository,
    private readonly ports: EquipmentAdoptionSnapshotPorts
  ) {}

  // 섹션이 하나라도 없거나 원문을 읽지 못한 캐릭터는 점수 계산이 세트 값을 저장하지 않는 캐릭터와 같아 세지 않는다.
  private parse({ sections }: EquipmentAdoptionSections): CharacterSets | undefined {
    const { equipment, avatar, creature, oath } = sections

    if (!equipment || !avatar || !creature || !oath) {
      return undefined
    }

    return this.ports.parseSets({ equipment, avatar, creature, oath })
  }

  private async readCharacters(
    characters: readonly SkillStyleSampleCharacter[],
    observedBefore: Date | undefined
  ): Promise<CharacterSets[]> {
    const parsed: CharacterSets[] = []

    for (const batch of batchesOf(characters, SECTION_READ_BATCH_SIZE)) {
      const rows = await this.repository.readSections(batch, { observedBefore })

      for (const row of rows) {
        const character = this.parse(row)

        if (character !== undefined) {
          parsed.push(character)
        }
      }
    }

    return parsed
  }

  async compute(
    { snapshotDate, observedBefore, refetchedFrom }: EquipmentAdoptionSnapshotArgs,
    reportProgress: (done: number, total: number) => void
  ): Promise<{ jobGrows: number; rows: number }> {
    const jobGrows = await this.repository.readFamedJobGrows()
    const snapshots: EquipmentAdoptionDateSnapshot[] = []

    reportProgress(0, jobGrows.length)

    for (const [index, jobGrow] of jobGrows.entries()) {
      for (const role of rolesOf(jobGrow)) {
        const computedAt = this.ports.now()
        const sample = await this.repository.readSample(
          { ...jobGrow, role },
          { refetchedFrom, topCount: PATCH_SAMPLE_TOP_COUNT }
        )
        const characters = await this.readCharacters(sample.characters, observedBefore)
        const counts = countEquipmentAdoption(characters)
        const adoption = { minFame: sample.minFame, ...counts }

        snapshots.push({ ...jobGrow, role, computedAt, adoption })
      }

      reportProgress(index + 1, jobGrows.length)
    }

    await this.repository.replaceSnapshots({ snapshotDate, snapshots })

    return { jobGrows: jobGrows.length, rows: snapshots.length }
  }
}

// 같은 날짜의 값을 덮어쓰므로, 이름을 잘못 쓴 인자는 저장 전에 거절한다.
const equipmentAdoptionSnapshotArgs = z.strictObject({
  snapshotDate: z.iso.date(),
  observedBefore: z.iso.datetime({ offset: true }).optional(),
  refetchedFrom: z.iso.datetime({ offset: true }).optional()
})

export function createEquipmentAdoptionSnapshotJob(service: EquipmentAdoptionSnapshotService) {
  return defineJob({
    name: 'equipment-adoption-snapshot',
    displayName: '장비 채택률 날짜 저장',
    description: `전직별 명성 상위 ${PATCH_SAMPLE_TOP_COUNT}명 안의 활성 캐릭터의 장비, 서약, 묵언의 진의 채택 수를 섹션 이력에서 계산해 snapshotDate 날짜로 저장합니다. observedBefore를 주면 그보다 이르게 받은 섹션만 쓰고, refetchedFrom을 주면 그 뒤에 상세나 장비를 다시 받지 않았거나 명성이 낮아져 섹션 이력이 멈춘 캐릭터를 뺍니다. 같은 날짜로 다시 실행하면 그 날짜의 값을 바꿉니다.`,
    argsSchema: equipmentAdoptionSnapshotArgs,
    delayMinutes: EQUIPMENT_ADOPTION_SNAPSHOT_DELAY_MINUTES,
    neopleApi: null,
    run: ({ snapshotDate, observedBefore, refetchedFrom }, { reportProgress }) => {
      const beforeDate = observedBefore !== undefined ? new Date(observedBefore) : undefined
      const fromDate = refetchedFrom !== undefined ? new Date(refetchedFrom) : undefined

      return service.compute(
        { snapshotDate, observedBefore: beforeDate, refetchedFrom: fromDate },
        reportProgress
      )
    }
  })
}

// 운영의 패치 전 날짜 저장(2026-12-02)은 3분 57초 걸렸다. 패치 뒤 다시 받은 캐릭터만 세므로 그보다 길지 않다.
export function createEquipmentAdoptionPatchRefreshJob(service: EquipmentAdoptionSnapshotService) {
  return defineJob({
    name: 'equipment-adoption-patch-refresh',
    displayName: '패치 뒤 장비 채택률 갱신',
    description: `1시간마다 전직별 명성 상위 ${PATCH_SAMPLE_TOP_COUNT}명 안의 활성 캐릭터의 장비, 서약, 묵언의 진의 채택 수를 마지막 패치(${LAST_PATCH_STARTED_AT}) 뒤에 상세나 장비를 다시 받은 캐릭터로 계산해 패치 날짜(${LAST_PATCH_DATE})의 값을 바꿉니다. 명성이 낮아져 섹션 이력이 멈춘 캐릭터는 뺍니다.`,
    schedule: HOURLY_AT_HALF_PAST,
    argsSchema: z.strictObject({}),
    delayMinutes: EQUIPMENT_ADOPTION_SNAPSHOT_DELAY_MINUTES,
    neopleApi: null,
    run: (_args, { reportProgress }) => {
      const refetchedFrom = new Date(LAST_PATCH_STARTED_AT)

      return service.compute({ snapshotDate: LAST_PATCH_DATE, refetchedFrom }, reportProgress)
    }
  })
}

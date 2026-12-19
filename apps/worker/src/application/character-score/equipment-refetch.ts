import type { CharacterIdentity } from '@dfragon/server-core/domain/character-detail/index.js'
import { stripCharacterHeader } from '@dfragon/server-core/domain/character-history/index.js'
import { PATCH_SAMPLE_TOP_COUNT } from '@dfragon/lib'
import { z } from 'zod'
import { defineJob, fetchGroupWithRetry, NEOPLE_APIS } from '#application/jobs/index.js'
import type { EquipmentPayloads, EquipmentRefetchPorts, FetchedEquipment } from './ports.js'
import type { EquipmentRefetchRepository } from './repository.js'

// 장비 채택률이 쓰는 네 섹션이다. 기본 정보는 섹션 응답의 캐릭터 헤더로 대신한다.
const REQUESTS_PER_CHARACTER = 4

export type EquipmentRefetchSummary = {
  characters: number
  saved: number
  skipped: number
  failed: number
  requests: number
}

type SaveOutcome = 'saved' | 'skipped' | 'failed'

function sectionBodiesOf({ basic, equipment, avatar, creature, oath }: EquipmentPayloads) {
  const equipmentBody = stripCharacterHeader(basic, equipment)
  const avatarBody = stripCharacterHeader(basic, avatar)
  const creatureBody = stripCharacterHeader(basic, creature)
  const oathBody = stripCharacterHeader(basic, oath)

  return { equipment: equipmentBody, avatar: avatarBody, creature: creatureBody, oath: oathBody }
}

export class EquipmentRefetchService {
  constructor(
    private readonly repository: EquipmentRefetchRepository,
    private readonly ports: EquipmentRefetchPorts
  ) {}

  async refetch(
    options: { topCount: number },
    reportProgress: (done: number, total: number) => void
  ): Promise<EquipmentRefetchSummary> {
    const { fetchEquipment, readConcurrency, now, pause, report } = this.ports
    const targets = await this.repository.readTargets(options)
    const summary = { characters: targets.length, saved: 0, skipped: 0, failed: 0, requests: 0 }
    let done = 0

    reportProgress(0, targets.length)

    while (done < targets.length) {
      const group = targets.slice(done, done + readConcurrency())
      const results = await fetchGroupWithRetry(
        group,
        async (characters) => {
          summary.requests += characters.length * REQUESTS_PER_CHARACTER

          return Promise.all(characters.map((character) => fetchEquipment(character, now)))
        },
        {
          isKeyUnavailable: this.ports.isKeyUnavailable,
          isUnavailable: (result) => result.status === 'unavailable',
          pause,
          onUnavailable: ({ attempted, unavailable, paused }) => {
            report('EQUIPMENT_REFETCH_NEOPLE_UNAVAILABLE', {
              done,
              characters: attempted,
              unavailable: unavailable.length,
              paused: paused ? 1 : 0
            })
          }
        }
      )
      const outcomes = await Promise.all(
        results.map((result, index) => this.save(group[index]!, result, done + index))
      )

      for (const outcome of outcomes) {
        summary[outcome]++
      }

      done += group.length
      reportProgress(done, targets.length)
    }

    return summary
  }

  // 이력 행이 characters를 참조하므로, 받은 기본 정보로 characters를 덮어쓴 뒤 세트와 이력을 저장한다.
  // 점수는 다시 계산하지 않으므로 이력에는 점수 없이 기본 정보와 네 섹션만 남긴다.
  private async save(
    character: CharacterIdentity,
    result: FetchedEquipment,
    position: number
  ): Promise<SaveOutcome> {
    if (result.status !== 'fetched') {
      return 'skipped'
    }

    const { payloads, fetchedAt } = result
    const basic = this.ports.parseBasic(payloads.basic)

    // 모험단 이름이 없는 캐릭터처럼 characters에 넣을 수 없는 응답은 점수 계산과 같게 저장하지 않는다.
    if (basic === undefined) {
      return 'skipped'
    }

    const { serverId, characterId, ...basicColumns } = basic
    const sets = this.ports.parseSets(payloads)

    try {
      await this.repository.recordBasic(basic)

      if (sets !== undefined) {
        await this.repository.recordSets({ serverId, characterId, ...sets, fetchedAt })
      }

      const sections = sectionBodiesOf(payloads)

      await this.repository.recordHistory({
        serverId,
        characterId,
        observedAt: fetchedAt,
        basic: basicColumns,
        sections,
        score: null
      })

      return 'saved'
    } catch {
      this.ports.report('EQUIPMENT_REFETCH_RECORD_FAILED', {
        position,
        serverId: character.serverId
      })

      return 'failed'
    }
  }
}

export function createEquipmentRefetchJob(service: EquipmentRefetchService) {
  return defineJob({
    name: 'equipment-refetch',
    displayName: '상위 캐릭터 장비 다시 받기',
    description: `수동으로 실행하면 전직별 명성 상위 ${PATCH_SAMPLE_TOP_COUNT}명 안의 활성 캐릭터 전체의 장착 장비, 아바타, 크리쳐, 서약을 다시 받아 저장해, 패치 뒤에도 바뀌는 장비를 갱신합니다. 전직, 명성은 장비 응답에 함께 오는 값으로 갱신하고, 점수는 다시 계산하지 않습니다. 장비를 받지 않았던 캐릭터를 먼저, 그다음 받은 지 오래된 캐릭터부터 받습니다.`,
    argsSchema: z.strictObject({}),
    // 캐릭터당 4요청이라 약 6.4만 명(2026-12-03 운영 DB)은 약 26만 요청이다. 운영에서 같은 표본의 스킬 스타일 다시 받기가 약 5분 걸렸고(2026-12-03),
    // 요청이 네 배라 다른 수집과 요청을 나눠 써도 1시간 안에 끝난다(추정).
    delayMinutes: 60,
    neopleApi: NEOPLE_APIS.characterDetail,
    run: (_args, { reportProgress }) =>
      service.refetch({ topCount: PATCH_SAMPLE_TOP_COUNT }, reportProgress)
  })
}

import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import type {
  CharacterBasicInput,
  CharacterHistoryInput,
  CharacterSetsInput,
  DatabaseClient,
  SkillStyleSampleCharacter
} from '@dfragon/database'
import {
  type NeopleCharacter,
  type NeopleCharacterSection,
  type NeopleClient,
  NeopleRequestFailure
} from '@dfragon/neople'
import {
  parseCharacterBasic,
  parseCharacterSets
} from '@dfragon/server-core/infrastructure/neople/index.js'
import type {
  EquipmentPayloads,
  FetchedEquipment
} from '../src/application/equipment-refetch/ports.js'
import type { EquipmentRefetchRepository } from '../src/application/equipment-refetch/repository.js'
import {
  EquipmentRefetchService,
  createEquipmentRefetchJob
} from '../src/application/equipment-refetch/equipment-refetch.js'
import { DatabaseEquipmentRefetchRepository } from '../src/infrastructure/database/equipment-refetch.js'
import { createNeopleEquipment } from '../src/infrastructure/neople/equipment-refetch.js'

// 합성 캐릭터와 Neople 응답 모양만 따른 섹션이다. DB 저장과 Neople 요청은 메모리 fake다.
const NOW = new Date('2026-12-03T15:00:00Z')

const key = (characterId: string): SkillStyleSampleCharacter => ({ serverId: 'cain', characterId })

function headerOf(characterId: string) {
  return {
    serverId: 'cain',
    characterId,
    characterName: `합성${characterId}`,
    level: 115,
    jobId: 'synthetic-job',
    jobGrowId: 'synthetic-grow',
    jobName: '합성직업',
    jobGrowName: '眞 합성전직',
    fame: 120000,
    adventureName: '합성모험단',
    guildId: null,
    guildName: null
  }
}

function payloadsOf(characterId: string): EquipmentPayloads {
  const header = headerOf(characterId)

  return {
    basic: header,
    equipment: { ...header, equipment: [], setItemInfo: null },
    avatar: { ...header, avatar: [] },
    creature: { ...header, creature: null },
    oath: { ...header, oath: null }
  }
}

function memoryStore(targets: readonly string[], { failOn }: { failOn?: string } = {}) {
  const targetReads: { topCount: number }[] = []
  const basics: CharacterBasicInput[] = []
  const histories: CharacterHistoryInput[] = []
  const sets: CharacterSetsInput[] = []
  const store: EquipmentRefetchRepository = {
    readTargets: async (options) => {
      targetReads.push(options)

      return targets.map(key)
    },
    recordBasic: async (basic) => {
      basics.push(basic)
    },
    recordHistory: async (history) => {
      if (history.characterId === failOn) {
        throw new Error('synthetic write failure')
      }

      histories.push(history)
    },
    recordSets: async (characterSets) => {
      sets.push(characterSets)
    }
  }

  return { store, targetReads, basics, histories, sets }
}

function servicePorts(results: ReadonlyMap<string, FetchedEquipment[]>) {
  const fetched: string[] = []
  const reports: string[] = []
  const pauses: number[] = []
  const ports = {
    fetchEquipment: async ({ characterId }: SkillStyleSampleCharacter) => {
      const queue = results.get(characterId) ?? []
      const next = queue.shift()

      fetched.push(characterId)

      if (next === undefined) {
        return { status: 'skipped' as const }
      }

      return next
    },
    readConcurrency: () => 2,
    parseBasic: parseCharacterBasic,
    parseSets: parseCharacterSets,
    now: () => NOW,
    pause: async (ms: number) => {
      pauses.push(ms)
    },
    report: (code: string) => {
      reports.push(code)
    }
  }

  return { ports, fetched, reports, pauses }
}

const fetchedOf = (characterId: string): FetchedEquipment => ({
  status: 'fetched',
  payloads: payloadsOf(characterId),
  fetchedAt: NOW
})

test('상위 캐릭터 장비 다시 받기 job은 수동으로 실행하며 상위 1000명 전체를 읽어 받은 캐릭터의 기본 정보, 세트, 점수 없는 이력을 저장한다', async () => {
  const { store, targetReads, basics, histories, sets } = memoryStore(['a', 'b', 'missing'])
  const { ports } = servicePorts(
    new Map([
      ['a', [fetchedOf('a')]],
      ['b', [fetchedOf('b')]]
    ])
  )
  const job = createEquipmentRefetchJob(new EquipmentRefetchService(store, ports))
  const progress: [number, number][] = []

  const summary = await job.run(job.argsSchema.parse({}), {
    reportProgress: (done, total) => progress.push([done, total ?? -1])
  })

  assert.equal(job.name, 'equipment-refetch')
  assert.equal(job.schedule, undefined)
  assert.deepEqual(targetReads, [{ topCount: 1000 }])
  assert.deepEqual(
    basics.map(({ characterId, fame, jobGrowId }) => [characterId, fame, jobGrowId]),
    [
      ['a', 120000, 'synthetic-grow'],
      ['b', 120000, 'synthetic-grow']
    ]
  )
  assert.deepEqual(
    sets.map(({ characterId, fetchedAt }) => [characterId, fetchedAt]),
    [
      ['a', NOW],
      ['b', NOW]
    ]
  )
  assert.deepEqual(
    histories.map(({ characterId, observedAt, score, sections }) => [
      characterId,
      observedAt,
      score,
      Object.keys(sections).toSorted()
    ]),
    [
      ['a', NOW, null, ['avatar', 'creature', 'equipment', 'oath']],
      ['b', NOW, null, ['avatar', 'creature', 'equipment', 'oath']]
    ]
  )
  assert.deepEqual(histories[0]?.sections.equipment, { equipment: [], setItemInfo: null })
  assert.deepEqual(progress, [
    [0, 3],
    [2, 3],
    [3, 3]
  ])
  assert.deepEqual(summary, { characters: 3, saved: 2, skipped: 1, failed: 0, requests: 12 })
})

test('한도 초과, 점검, timeout으로 받지 못한 캐릭터는 쉬었다가 다시 받는다', async () => {
  const { store, histories } = memoryStore(['a', 'b'])
  const { ports, fetched, pauses } = servicePorts(
    new Map([
      ['a', [{ status: 'unavailable' }, fetchedOf('a')]],
      ['b', [{ status: 'unavailable' }, fetchedOf('b')]]
    ])
  )
  const job = createEquipmentRefetchJob(new EquipmentRefetchService(store, ports))

  const summary = await job.run(job.argsSchema.parse({}), { reportProgress: () => undefined })

  assert.deepEqual(fetched, ['a', 'b', 'a', 'b'])
  assert.equal(pauses.length, 1)
  assert.deepEqual(
    histories.map(({ characterId }) => characterId),
    ['a', 'b']
  )
  assert.deepEqual(summary, { characters: 2, saved: 2, skipped: 0, failed: 0, requests: 16 })
})

test('저장에 실패한 캐릭터는 알리고 세지만 나머지 캐릭터는 계속 저장한다', async () => {
  const { store, histories } = memoryStore(['a', 'b'], { failOn: 'a' })
  const { ports, reports } = servicePorts(
    new Map([
      ['a', [fetchedOf('a')]],
      ['b', [fetchedOf('b')]]
    ])
  )
  const job = createEquipmentRefetchJob(new EquipmentRefetchService(store, ports))

  const summary = await job.run(job.argsSchema.parse({}), { reportProgress: () => undefined })

  assert.deepEqual(reports, ['EQUIPMENT_REFETCH_RECORD_FAILED'])
  assert.deepEqual(
    histories.map(({ characterId }) => characterId),
    ['b']
  )
  assert.deepEqual(summary, { characters: 2, saved: 1, skipped: 0, failed: 1, requests: 8 })
})

test('장비 다시 받기는 여러 캐릭터의 기본 정보, 세트, 이력을 저장할 때 동시에 보내는 DB transaction을 8개로 제한한다', async () => {
  const characterIds = Array.from({ length: 32 }, (_, index) => `c${index}`)
  let open = 0
  let mostOpen = 0
  let finished = 0
  // DB transaction 진입과 완료만 흉내 낸다. 실제 저장 쿼리는 DB 테스트에서 확인한다.
  const client = {
    $queryRaw: async () => characterIds.map(key),
    $transaction: async () => {
      open++
      mostOpen = Math.max(mostOpen, open)
      await setImmediate()
      open--
      finished++
    }
  } as unknown as DatabaseClient
  const { ports } = servicePorts(
    new Map(characterIds.map((characterId) => [characterId, [fetchedOf(characterId)]]))
  )
  const repository = new DatabaseEquipmentRefetchRepository(client)
  const service = new EquipmentRefetchService(repository, {
    ...ports,
    readConcurrency: () => characterIds.length
  })

  const { saved } = await service.refetch({ topCount: 1000 }, () => undefined)

  assert.equal(saved, characterIds.length)
  assert.equal(mostOpen, 8)
  assert.equal(finished, 3 * characterIds.length)
})

function neopleOf(
  respond: (section: NeopleCharacterSection) => NeopleCharacter | NeopleRequestFailure
) {
  const sections: NeopleCharacterSection[] = []
  const neople = {
    character: async (_identity: unknown, section: NeopleCharacterSection) => {
      sections.push(section)
      const body = respond(section)

      if (body instanceof NeopleRequestFailure) {
        throw body
      }

      return body
    }
  } as unknown as Pick<NeopleClient, 'character'>

  return { neople, sections }
}

test('Neople 장비 받기는 네 섹션만 부르고, 기본 정보는 장비 응답의 캐릭터 헤더로 채운다', async () => {
  const payloads = payloadsOf('a')
  const { neople, sections } = neopleOf(
    (section) => payloads[section as 'equipment'] as NeopleCharacter
  )
  const fetchEquipment = createNeopleEquipment(neople)

  const result = await fetchEquipment(key('a'), () => NOW)

  assert.deepEqual(sections.toSorted(), ['avatar', 'creature', 'equipment', 'oath'])
  assert.deepEqual(result, { status: 'fetched', payloads, fetchedAt: NOW })
})

test('Neople 장비 받기는 다른 캐릭터의 응답이면 건너뛰고, 한도 초과와 timeout은 다시 받을 대상으로 알린다', async () => {
  const other = payloadsOf('other')
  const mismatched = neopleOf(
    (section) =>
      (section === 'oath' ? other.oath : payloadsOf('a')[section as 'equipment']) as NeopleCharacter
  )
  const limited = neopleOf(() => new NeopleRequestFailure('unavailable'))
  const timedOut = neopleOf(() => new NeopleRequestFailure('timeout'))
  const notFound = neopleOf(() => new NeopleRequestFailure('api', { characterNotFound: true }))

  assert.deepEqual(await createNeopleEquipment(mismatched.neople)(key('a'), () => NOW), {
    status: 'skipped'
  })
  assert.deepEqual(await createNeopleEquipment(limited.neople)(key('a'), () => NOW), {
    status: 'unavailable'
  })
  assert.deepEqual(await createNeopleEquipment(timedOut.neople)(key('a'), () => NOW), {
    status: 'unavailable'
  })
  assert.deepEqual(await createNeopleEquipment(notFound.neople)(key('a'), () => NOW), {
    status: 'skipped'
  })
})

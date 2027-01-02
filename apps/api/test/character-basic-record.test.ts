import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import test, { type TestContext } from 'node:test'
import {
  type CharacterBasicInput,
  type CharacterHistoryInput,
  type CharacterScoreInput,
  type CharacterSetsInput,
  type CharacterSetupWarningsInput,
  type CharacterSkillStyleInput,
  type DatabaseClient,
  recordCharacter,
  recordCharacterBasic
} from '@dfragon/database'
import type { HttpAppHandle } from '@dfragon/http-server'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import {
  characterDetailSections,
  type CharacterDetailSection,
  type CharacterPayload,
  type CharacterPayloads
} from '@dfragon/server-core/domain/character-detail/index.js'
import type { ScoreEngineResult } from '@dfragon/server-core/domain/score/index.js'
import type {
  MainStatResult,
  ScoreWorker,
  ScoreWorkerMessage
} from '@dfragon/server-core/infrastructure/score/index.js'
import { type ApiHttpAppOptions, createApiHttpApp } from '../src/runtime/api-app.js'
import { createApiRuntimeOptions } from '../src/runtime/application.js'
import { testNeopleBudget } from './fixtures/neople-budget.js'
import {
  AdventureSetupWarningRefresh,
  emptyAdventureGuildRepository
} from '../src/application/adventure-guild/index.js'
import { toAdventureWeeklyClears } from '../src/domain/adventure-guild/index.js'
import { ownedAdventureOptions, ownedAdventurePath, ownedFetch } from './owned-adventure-fixture.js'
import { memoryTimelineRequests } from './timeline-request-fixtures.js'

// 합성 캐릭터다. 실제 Neople 응답처럼 모든 섹션에 기본 정보가 들어 있다.
const character = { serverId: 'cain', characterId: 'basic-fixture' }
const basicFields = {
  ...character,
  characterName: '합성기본',
  level: 115,
  jobId: 'synthetic-job',
  jobGrowId: 'synthetic-grow',
  jobName: '귀검사(남)',
  jobGrowName: '眞 웨펀마스터',
  adventureName: '합성모험단',
  guildId: 'synthetic-guild',
  guildName: '합성길드',
  fame: 61234
}
const greatestMaxFamePattern = /GREATEST\("max_fame", \?::integer\)/
const advisoryLockPattern = 'pg_advisory_xact_lock'

function characterDatabase() {
  let stored: { fame: number | null; maxFame: number | null } | null = null
  const adventure = { id: 1n, name: basicFields.adventureName, nameObservedAt: null }
  const transaction = {
    $queryRaw: async (sql: TemplateStringsArray, adventureId: bigint) => {
      const statement = sql.join('?')
      assert.equal(adventureId, adventure.id)
      if (statement.includes('FROM adventures WHERE id = ? FOR UPDATE')) {
        return [adventure]
      }
      assert.ok(statement.includes('JOIN adventure_settings settings'), statement)

      return []
    },
    $executeRaw: async (sql: TemplateStringsArray, ...values: (number | string)[]) => {
      if (sql.join('?').includes(advisoryLockPattern)) {
        return 1
      }
      assert.match(sql.join('?'), greatestMaxFamePattern)
      assert.ok(stored)
      const fame = values[0]
      assert.ok(typeof fame === 'number')
      stored.maxFame = Math.max(stored.maxFame ?? fame, fame)

      return 1
    },
    adventure: {
      findFirst: async () => ({ id: adventure.id }),
      count: async () => 1,
      update: async () => undefined
    },
    adventureOwner: { findUnique: async () => null },
    adventurePendingMembership: {
      findUnique: async () => null,
      deleteMany: async () => ({ count: 0 })
    },
    character: {
      findUnique: async () => (stored === null ? null : { adventureId: adventure.id }),
      create: async ({ data }: { data: { fame?: number | null; maxFame: number | null } }) => {
        stored = { fame: data.fame ?? null, maxFame: data.maxFame }
      },
      update: async ({ data }: { data: { fame?: number | null } }) => {
        assert.ok(stored)
        if (data.fame !== undefined) {
          stored.fame = data.fame
        }
      }
    },
    characterCollection: { deleteMany: async () => undefined }
  }
  const client = {
    $transaction: async (callback: (value: typeof transaction) => Promise<void>) =>
      callback(transaction)
  } as unknown as DatabaseClient

  return { client, read: () => stored }
}

test('처음 저장한 명성을 최고 명성으로 기록한다', async () => {
  const database = characterDatabase()
  await recordCharacterBasic(database.client, basicFields)
  assert.deepEqual(database.read(), { fame: 61234, maxFame: 61234 })
})

for (const [name, fame, maxFame] of [
  ['더 낮은 명성을 저장하면 최고 명성을 유지한다', 50000, 61234],
  ['더 높은 명성을 저장하면 최고 명성을 갱신한다', 70000, 70000],
  ['null 명성을 저장하면 최고 명성을 유지한다', null, 61234]
] as const) {
  test(name, async () => {
    const database = characterDatabase()
    await recordCharacterBasic(database.client, basicFields)
    await recordCharacterBasic(database.client, { ...basicFields, fame })
    assert.deepEqual(database.read(), { fame, maxFame })
  })
}

test('명성 없이 처음 저장하면 최고 명성도 null이다', async () => {
  const database = characterDatabase()
  await recordCharacterBasic(database.client, { ...basicFields, fame: null })
  assert.deepEqual(database.read(), { fame: null, maxFame: null })
})

test('명성을 전달하지 않는 저장은 기존 명성과 최고 명성을 유지한다', async () => {
  const database = characterDatabase()
  await recordCharacterBasic(database.client, basicFields)
  await recordCharacter(database.client, basicFields)
  assert.deepEqual(database.read(), { fame: 61234, maxFame: 61234 })
})

const skillStyle = {
  style: {
    active: [
      { skillId: 'synthetic-active', name: '합성 액티브', level: 13, requiredLevel: 1 },
      { skillId: 'synthetic-evolved', name: '합성 개화', level: 1, requiredLevel: 100 }
    ],
    passive: [{ skillId: 'synthetic-passive', name: '합성 패시브', level: 20, requiredLevel: 1 }],
    evolution: [{ skillId: 'synthetic-evolved', type: 2 }],
    enhancement: [{ skillId: 'synthetic-active', type: 1 }],
    chain: { resetTime: 0, skills: ['synthetic-evolved', null, 'synthetic-active', null] }
  }
}

function payloadsWith(
  basic: CharacterPayload,
  skill: CharacterPayload = { style: { active: [] } }
): CharacterPayloads {
  return {
    basic,
    status: { ...basic, status: [], buff: [] },
    equipment: { ...basic, equipment: [], setItemInfo: [] },
    avatar: { ...basic, avatar: [] },
    creature: { ...basic, creature: null },
    oath: { ...basic, oath: null },
    mist_assimilation: { ...basic, mistAssimilation: null },
    skill_style: { ...basic, skill },
    buff_equipment: { ...basic, skill: { buff: null } },
    buff_avatar: { ...basic, skill: { buff: null } },
    buff_creature: { ...basic, skill: { buff: null } }
  }
}

async function listen(
  options: Pick<
    ApiHttpAppOptions,
    | 'account'
    | 'adventureGuild'
    | 'adventureSettings'
    | 'details'
    | 'epicSoulRecovery'
    | 'timelineRequests'
    | 'recordCharacterBasic'
    | 'recordCharacterSkillStyle'
    | 'recordCharacterScore'
    | 'recordCharacterHistory'
    | 'recordCharacterSets'
    | 'recordCharacterSetupWarnings'
    | 'scoreLibraryPath'
    | 'spawnScoreWorker'
    | 'writeAccessLog'
  >
): Promise<{ app: HttpAppHandle; origin: string }> {
  const { app } = await createApiHttpApp({
    search: { searchCharacters: async () => assert.fail('검색을 부르면 안 된다') },
    todayGrade: { fetchShopGrade: async () => assert.fail('오늘의 등급을 부르면 안 된다') },
    writeAccessLog: () => undefined,
    ...options
  })
  await app.listen(0, '127.0.0.1')

  return { app, origin: await app.getUrl() }
}

// 합성 결과다. 실제 엔진을 열지 않고, worker는 받은 요청마다 이 결과를 돌려주는 fake다.
const engineResult: ScoreEngineResult = {
  calculator: 'equipment',
  score: 1741,
  skipped: null,
  approximate_score: null,
  approximate_source: null,
  warning: null,
  versions: { package: 'dnfscore-native 0.4.2', rules_rev: 'rev14', bundle_id: 'phase32-rev14d' },
  display: { role: 'dealer', switchingLevel: 3, buff30: null, buff50: null }
}

type ScoreWorkerJob = Parameters<ScoreWorker['postMessage']>[0]

function scoring(
  result: (request: ScoreWorkerJob) => ScoreEngineResult | MainStatResult | null
): Pick<ApiHttpAppOptions, 'scoreLibraryPath' | 'spawnScoreWorker'> {
  const worker = (): ScoreWorker => {
    const events = new EventEmitter()
    const on = events.on.bind(events)
    const reply = (request: ScoreWorkerJob): ScoreWorkerMessage => {
      const value = result(request)
      const text = value === null ? null : JSON.stringify(value)

      return { kind: 'result', id: request.id, text }
    }

    return {
      postMessage: (request) => {
        queueMicrotask(() => events.emit('message', reply(request)))
      },
      on,
      terminate: async () => undefined
    }
  }

  return { scoreLibraryPath: '/synthetic/libdnfscore.so', spawnScoreWorker: worker }
}

function detailsReturning(payloads: CharacterPayloads): ApiHttpAppOptions['details'] {
  return {
    fetchDetails: async () => payloads,
    catalog: new CatalogService(async () => new Map())
  }
}

async function waitUntil(condition: () => boolean): Promise<void> {
  while (!condition()) {
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })

  return { promise, resolve }
}

async function getDetails(origin: string) {
  const response = await fetch(
    new URL(`/characters/${character.serverId}/${character.characterId}`, origin)
  )

  return { status: response.status, body: await response.json() }
}

test('상세 조회는 캐시 적중에도 응답의 기본 정보를 저장한다', async (t) => {
  const recorded: CharacterBasicInput[] = []
  const observed: Date[] = []
  const histories: Date[] = []
  let received = 0
  let neopleFetches = 0
  const payloads = payloadsWith(basicFields)
  const { app, origin } = await listen({
    details: {
      fetchDetails: async () => {
        neopleFetches++
        const started = Date.now()
        await waitUntil(() => Date.now() > started)
        received = Date.now()

        return payloads
      },
      catalog: new CatalogService(async () => new Map())
    },
    recordCharacterHistory: async (history) => {
      histories.push(history.observedAt)
    },
    recordCharacterBasic: async (basic, observedAt) => {
      observed.push(observedAt)
      recorded.push(basic)
    }
  })
  t.after(() => app.close())

  const first = await getDetails(origin)
  const fetchedAt = new Date(first.body.freshness.lastSuccessfulFetchAt)
  assert.ok(observed[0].getTime() < received)
  assert.ok(fetchedAt.getTime() >= received)
  assert.equal(first.body.sections.basic.lastSuccessfulFetchAt, fetchedAt.toISOString())
  assert.equal(Date.parse(first.body.freshness.expiresAt), fetchedAt.getTime() + 3_600_000)
  await waitUntil(() => Date.now() > fetchedAt.getTime())
  await getDetails(origin)
  assert.deepEqual(observed[1], observed[0])
  assert.deepEqual(histories, [fetchedAt, fetchedAt])

  assert.equal(first.status, 200)
  assert.equal(neopleFetches, 1)
  const { serverName: _serverName, ...responseBasic } = first.body.character
  assert.deepEqual(recorded, [responseBasic, responseBasic])
  assert.deepEqual(recorded[0], basicFields)
})

test('길드와 명성이 없는 캐릭터는 길드와 명성을 null로 저장한다', async (t) => {
  const { guildId: _guildId, guildName: _guildName, fame: _fame, ...withoutGuild } = basicFields
  const recorded: CharacterBasicInput[] = []
  const { app, origin } = await listen({
    details: detailsReturning(payloadsWith(withoutGuild)),
    recordCharacterBasic: async (basic) => {
      recorded.push(basic)
    }
  })
  t.after(() => app.close())

  await getDetails(origin)

  assert.deepEqual(recorded, [{ ...withoutGuild, guildId: null, guildName: null, fame: null }])
})

test('모험단 이름이 없는 캐릭터는 저장하지 않고 상세 응답은 그대로 보낸다', async (t) => {
  const { adventureName: _adventureName, ...withoutAdventure } = basicFields
  const recorded: CharacterBasicInput[] = []
  const { app, origin } = await listen({
    details: detailsReturning(payloadsWith(withoutAdventure)),
    recordCharacterBasic: async (basic) => {
      recorded.push(basic)
    }
  })
  t.after(() => app.close())

  const { status, body } = await getDetails(origin)

  assert.equal(status, 200)
  assert.equal(body.character.adventureName, null)
  assert.deepEqual(recorded, [])
})

// 받은 시각은 app마다 다르므로 그 시각이 들어간 필드는 비교하지 않는다.
function withoutFetchTimes({
  sections: _sections,
  freshness: _freshness,
  ...content
}: Record<string, unknown>) {
  return content
}

// 실패를 보고하지 않으면 멈추지 않고 실패하도록 timeout을 둔다.
test('기본 정보 저장이 실패해도 상세 응답은 그대로이고 실패 code를 남긴다', {
  timeout: 10_000
}, async (t) => {
  const payloads = payloadsWith(basicFields)
  const codes: string[] = []
  let failureReported!: () => void
  const reported = new Promise<void>((resolve) => {
    failureReported = resolve
  })
  const failing = await listen({
    details: detailsReturning(payloads),
    recordCharacterBasic: async () => {
      throw new Error('database closed')
    },
    writeAccessLog: (line) => {
      const { code } = JSON.parse(line)
      if (code !== undefined) {
        codes.push(code)
        failureReported()
      }
    }
  })
  t.after(() => failing.app.close())
  const withoutDatabase = await listen({ details: detailsReturning(payloads) })
  t.after(() => withoutDatabase.app.close())

  const response = await getDetails(failing.origin)
  const expected = await getDetails(withoutDatabase.origin)
  await reported

  assert.equal(response.status, 200)
  assert.deepEqual(withoutFetchTimes(response.body), withoutFetchTimes(expected.body))
  assert.deepEqual(codes, ['CHARACTER_BASIC_RECORD_FAILED'])
})

test('상세 조회는 기본 정보를 저장한 뒤 받은 시각과 함께 스킬 스타일을 저장하고, 캐시 적중에도 같은 시각으로 저장한다', {
  timeout: 10_000
}, async (t) => {
  let savedBasics = 0
  const savedBasicsBeforeStyle: number[] = []
  const styles: CharacterSkillStyleInput[] = []
  let neopleFetches = 0
  const payloads = payloadsWith(basicFields, skillStyle)
  const { app, origin } = await listen({
    details: {
      fetchDetails: async () => {
        neopleFetches++

        return payloads
      },
      catalog: new CatalogService(async () => new Map())
    },
    recordCharacterBasic: async () => {
      // 기본 정보보다 먼저 저장하면 characters 참조가 깨지므로, 늦게 끝나도 기다리는지 보려고 일부러 늦춘다.
      await new Promise((resolve) => setTimeout(resolve, 20))
      savedBasics++
    },
    recordCharacterSkillStyle: async (style) => {
      savedBasicsBeforeStyle.push(savedBasics)
      styles.push(style)
    }
  })
  t.after(() => app.close())

  const before = Date.now()
  await getDetails(origin)
  // 캐시 적중 때 지금 시각을 쓰면 첫 저장과 달라지도록 두 번째 조회 전에 시각을 넘긴다.
  await new Promise((resolve) => setTimeout(resolve, 10))
  const beforeCachedRequest = Date.now()
  await getDetails(origin)
  await waitUntil(() => styles.length === 2)

  assert.equal(neopleFetches, 1)
  assert.ok(savedBasicsBeforeStyle.every((count, index) => count >= index + 1))
  const [first, second] = styles
  assert.ok(first.fetchedAt.getTime() >= before)
  assert.ok(second.fetchedAt.getTime() < beforeCachedRequest)
  assert.deepEqual(second, first)
  assert.deepEqual(
    { ...first, fetchedAt: undefined },
    {
      ...character,
      jobId: 'synthetic-job',
      jobGrowId: 'synthetic-grow',
      skills: [
        { name: '합성 액티브', level: 13 },
        { name: '합성 개화', level: 1 },
        { name: '합성 패시브', level: 20 }
      ],
      evolutions: [{ name: '합성 개화', type: 2 }],
      enhancements: [{ name: '합성 액티브', type: 1 }],
      chain: ['합성 개화', null, '합성 액티브', null],
      fetchedAt: undefined
    }
  )
})

test('스킬 스타일 저장이 실패해도 상세 응답은 그대로이고 실패 code를 남긴다', {
  timeout: 10_000
}, async (t) => {
  const codes: string[] = []
  let failureReported!: () => void
  const reported = new Promise<void>((resolve) => {
    failureReported = resolve
  })
  const { app, origin } = await listen({
    details: detailsReturning(payloadsWith(basicFields, skillStyle)),
    recordCharacterBasic: async () => undefined,
    recordCharacterSkillStyle: async () => {
      throw new Error('database closed')
    },
    writeAccessLog: (line) => {
      const { code } = JSON.parse(line)
      if (code !== undefined) {
        codes.push(code)
        failureReported()
      }
    }
  })
  t.after(() => app.close())

  const { status, body } = await getDetails(origin)
  await reported

  assert.equal(status, 200)
  assert.equal(body.character.characterName, basicFields.characterName)
  assert.deepEqual(codes, ['CHARACTER_SKILL_STYLE_RECORD_FAILED'])
})

function payloadsWithSets(): CharacterPayloads {
  const payloads = payloadsWith(basicFields)

  return {
    ...payloads,
    equipment: {
      ...payloads.equipment,
      equipment: [
        {
          slotId: 'WEAPON',
          itemId: 'synthetic-weapon',
          itemName: '합성 무기',
          itemTypeDetail: '도'
        },
        {
          slotId: 'SUPPORT',
          itemId: 'synthetic-support',
          itemName: '합성 보조장비',
          itemTypeDetail: '보조장비',
          exaltedInfo: { damage: '1%' }
        },
        {
          slotId: 'JACKET',
          itemId: 'synthetic-jacket',
          itemName: '합성 상의',
          setItemId: 'synthetic-set',
          setItemName: '합성 세트'
        }
      ],
      setItemInfo: [
        {
          setItemId: 'synthetic-set',
          setItemName: '합성 등급 세트',
          active: {
            setPoint: { current: 2550 },
            status: [{ name: '최종 데미지 증가', value: '100%' }]
          }
        }
      ]
    },
    oath: {
      ...payloads.oath,
      oath: {
        setInfo: {
          setId: 16204,
          setName: '합성 서약',
          setOptionName: '합성 선택지',
          active: { status: [{ key: '최종 데미지 증가', value: '100%' }] }
        }
      }
    }
  }
}

test('상세 조회는 기본 정보를 저장한 뒤 받은 시각과 함께 세트와 무기, 유일 장비를 저장하고, 캐시 적중에도 같은 시각으로 저장한다', {
  timeout: 10_000
}, async (t) => {
  let savedBasics = 0
  const savedBasicsBeforeSets: number[] = []
  const sets: CharacterSetsInput[] = []
  const { app, origin } = await listen({
    details: detailsReturning(payloadsWithSets()),
    recordCharacterBasic: async () => {
      // 기본 정보보다 먼저 저장하면 characters 행이 없어 세트가 남지 않으므로, 늦게 끝나도 기다리는지 보려고 일부러 늦춘다.
      await new Promise((resolve) => setTimeout(resolve, 20))
      savedBasics++
    },
    recordCharacterSets: async (input) => {
      savedBasicsBeforeSets.push(savedBasics)
      sets.push(input)
    }
  })
  t.after(() => app.close())

  const before = Date.now()
  await getDetails(origin)
  // 캐시 적중 때 지금 시각을 쓰면 첫 저장과 달라지도록 두 번째 조회 전에 시각을 넘긴다.
  await new Promise((resolve) => setTimeout(resolve, 10))
  const beforeCachedRequest = Date.now()
  await getDetails(origin)
  await waitUntil(() => sets.length === 2)

  const [first, second] = sets

  assert.ok(savedBasicsBeforeSets.every((count, index) => count >= index + 1))
  assert.ok(first.fetchedAt.getTime() >= before)
  assert.ok(second.fetchedAt.getTime() < beforeCachedRequest)
  assert.deepEqual(second, first)
  assert.deepEqual(
    { ...first, fetchedAt: undefined },
    {
      ...character,
      equipmentSet: { id: 'synthetic-set', name: '합성 세트' },
      oathSet: { id: 16204, name: '합성 서약', option: '합성 선택지' },
      oathUpgrade: [],
      items: [
        { slotId: 'WEAPON', itemId: 'synthetic-weapon', itemName: '합성 무기', typeDetail: '도' },
        {
          slotId: 'SUPPORT',
          itemId: 'synthetic-support',
          itemName: '합성 보조장비',
          typeDetail: '보조장비'
        }
      ],
      fetchedAt: undefined
    }
  )
})

test('세트 저장이 실패해도 상세 응답은 그대로이고 실패 code를 남긴다', {
  timeout: 10_000
}, async (t) => {
  const payloads = payloadsWithSets()
  const codes: string[] = []
  let failureReported!: () => void
  const reported = new Promise<void>((resolve) => {
    failureReported = resolve
  })
  const failing = await listen({
    details: detailsReturning(payloads),
    recordCharacterBasic: async () => undefined,
    recordCharacterSets: async () => {
      throw new Error('database closed')
    },
    writeAccessLog: (line) => {
      const { code } = JSON.parse(line)
      if (code !== undefined) {
        codes.push(code)
        failureReported()
      }
    }
  })
  t.after(() => failing.app.close())
  const withoutDatabase = await listen({ details: detailsReturning(payloads) })
  t.after(() => withoutDatabase.app.close())

  const response = await getDetails(failing.origin)
  const expected = await getDetails(withoutDatabase.origin)
  await reported

  assert.equal(response.status, 200)
  assert.deepEqual(withoutFetchTimes(response.body), withoutFetchTimes(expected.body))
  assert.deepEqual(codes, ['CHARACTER_SETS_RECORD_FAILED'])
})

test('기본 정보를 저장하지 못하면 스킬 스타일, 점수, 이력, 세트도 저장하지 않는다', {
  timeout: 10_000
}, async (t) => {
  const withSets = payloadsWithSets()
  const withSkillStyle = payloadsWith(basicFields, skillStyle)
  const payloads = { ...withSets, skill_style: withSkillStyle.skill_style }
  const styles: CharacterSkillStyleInput[] = []
  const scores: CharacterScoreInput[] = []
  const histories: CharacterHistoryInput[] = []
  const sets: CharacterSetsInput[] = []
  let failureReported!: () => void
  const reported = new Promise<void>((resolve) => {
    failureReported = resolve
  })
  const { app, origin } = await listen({
    details: detailsReturning(payloads),
    ...scoring(() => engineResult),
    recordCharacterBasic: async () => {
      throw new Error('database closed')
    },
    recordCharacterSkillStyle: async (style) => {
      styles.push(style)
    },
    recordCharacterScore: async (score) => {
      scores.push(score)
    },
    recordCharacterHistory: async (history) => {
      histories.push(history)
    },
    recordCharacterSets: async (input) => {
      sets.push(input)
    },
    writeAccessLog: (line) => {
      if (JSON.parse(line).code !== undefined) {
        failureReported()
      }
    }
  })
  t.after(() => app.close())

  const { body } = await getDetails(origin)
  await reported

  assert.equal(body.card.score.value, engineResult.score)
  assert.deepEqual(styles, [])
  assert.deepEqual(scores, [])
  assert.deepEqual(histories, [])
  assert.deepEqual(sets, [])
})

test('상세 조회는 기본 정보를 저장한 뒤 계산한 점수를 종류, 계산 시각, 엔진 버전, 받은 기본 정보의 전직과 함께 저장하고, 저장해 둔 응답을 다시 쓰면 저장하지 않는다', {
  timeout: 10_000
}, async (t) => {
  let savedBasics = 0
  const savedBasicsBeforeScore: number[] = []
  const scores: CharacterScoreInput[] = []
  const { app, origin } = await listen({
    details: detailsReturning(payloadsWith(basicFields)),
    ...scoring(() => engineResult),
    recordCharacterBasic: async () => {
      // 기본 정보보다 먼저 저장하면 characters 참조가 깨지므로, 늦게 끝나도 기다리는지 보려고 일부러 늦춘다.
      await new Promise((resolve) => setTimeout(resolve, 20))
      savedBasics++
    },
    recordCharacterScore: async (score) => {
      savedBasicsBeforeScore.push(savedBasics)
      scores.push(score)
    }
  })
  t.after(() => app.close())

  const before = Date.now()
  const first = await getDetails(origin)
  const after = Date.now()
  const cached = await getDetails(origin)
  await waitUntil(() => savedBasics === 2)

  assert.deepEqual(first.body.card, cached.body.card)
  assert.deepEqual(savedBasicsBeforeScore, [1])
  const [score] = scores
  assert.ok(score.calculatedAt.getTime() >= before && score.calculatedAt.getTime() <= after)
  assert.deepEqual(
    { ...score, calculatedAt: undefined },
    {
      ...character,
      job: { jobId: 'synthetic-job', jobGrowId: 'synthetic-grow' },
      kind: 'equipment',
      score: 1741,
      calculatedAt: undefined,
      engine: { package: 'dnfscore-native 0.4.2', rulesRev: 'rev14', bundleId: 'phase32-rev14d' },
      approximate: null
    }
  )
})

test('상세 갱신은 점수가 같아도 개화 경고를 교체하고 캐시 응답에서는 다시 저장하지 않는다', {
  timeout: 10_000
}, async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-14T00:00:00Z') })
  t.mock.method(performance, 'now', () => Date.now())
  const basic = {
    ...basicFields,
    jobName: '아처',
    jobGrowName: '眞 뮤즈',
    guildId: null,
    guildName: null
  }
  const active = [{ name: '사운드 오브 뮤즈', skillId: 'sound' }]
  const first = payloadsWith(basic, { style: { active, passive: [], evolution: [] } })
  const updated = payloadsWith(
    { ...basic, guildId: 'guild', guildName: '길드' },
    {
      style: { active, passive: [], evolution: [{ skillId: 'sound', type: 2 }] }
    }
  )
  updated.status.buff = [{ name: '기간제 길드능력치' }]
  const observations: CharacterSetupWarningsInput[] = []
  let fetches = 0
  const { app, origin } = await listen({
    details: {
      fetchDetails: async () => (++fetches === 1 ? first : updated),
      catalog: new CatalogService(async () => new Map())
    },
    ...scoring(() => ({ ...engineResult, calculator: 'buff' })),
    recordCharacterBasic: async () => undefined,
    recordCharacterSetupWarnings: async (input) => {
      observations.push(input)
    }
  })
  t.after(() => app.close())

  const before = new Date()
  assert.equal((await getDetails(origin)).status, 200)
  assert.equal((await getDetails(origin)).status, 200)
  t.mock.timers.tick(120_000)
  const after = new Date()
  const refreshed = await fetch(
    new URL(`/characters/${character.serverId}/${character.characterId}/refresh`, origin),
    { method: 'POST' }
  )
  assert.equal(refreshed.status, 200)
  await waitUntil(() => observations.length >= 2)

  assert.equal(fetches, 2)
  assert.deepEqual(observations, [
    {
      ...character,
      observedAt: before,
      complete: true,
      warnings: [{ kind: 'awakeningCooldown', skillName: '사운드 오브 뮤즈' }]
    },
    { ...character, observedAt: after, complete: true, warnings: [] }
  ])
})

test('누락한 아이템 상세를 다시 받으면 같은 관측 시각에 증폭 경고를 추가한다', {
  timeout: 10_000
}, async (t) => {
  const payloads = payloadsWith(basicFields)
  const item = {
    slotName: '상의',
    slotId: 'JACKET',
    itemId: 'test-jacket',
    amplificationName: '차원의 지능',
    enchant: { status: [{ name: '힘', value: 100 }] }
  }
  payloads.equipment.equipment = [item]
  let lookups = 0
  const records: CharacterSetupWarningsInput[] = []
  const { app, origin } = await listen({
    details: {
      fetchDetails: async () => payloads,
      catalog: new CatalogService(async () => {
        lookups++

        if (lookups === 1) {
          return new Map()
        }

        return new Map([[item.itemId, item]])
      })
    },
    ...scoring(() => ({ ...engineResult, display: { ...engineResult.display, mainStat: '힘' } })),
    recordCharacterBasic: async () => undefined,
    recordCharacterSetupWarnings: async (input) => {
      records.push(input)
    }
  })
  t.after(() => app.close())

  await getDetails(origin)
  await waitUntil(() => records.length > 0)
  await getDetails(origin)
  await waitUntil(() => records.length > 1)
  assert.equal(lookups, 2)
  const observedAt = records[0]!.observedAt
  assert.deepEqual(records, [
    { ...character, observedAt, complete: false, warnings: [] },
    {
      ...character,
      observedAt,
      complete: true,
      warnings: [
        { kind: 'amplification', slotName: '상의', actualStat: '지능', expectedStat: '힘' }
      ]
    }
  ])
})

const warningKinds = ['amplification', 'missingEnchant', 'buffCreature', 'awakeningCooldown']

test('내 모험단 갱신은 장비 조회를 공유하고 세팅 경고와 최신 장비를 저장한다', {
  timeout: 10_000
}, async (t) => {
  const basic = { ...basicFields, jobName: '아처', jobGrowName: '眞 뮤즈' }
  const characters = [
    { ...basic, characterId: 'unavailable' },
    { ...basic, serverId: 'siroco', characterId: 'fixed' },
    { ...basic, characterId: 'partial' }
  ].map((row) => ({
    ...row,
    fetchedAt: new Date('2026-11-06T00:00:00Z'),
    dealerSkillLearned: null,
    equipmentSet: null,
    oathSet: null,
    score: null
  }))
  const awakening = { kind: 'awakeningCooldown', skillName: '사운드 오브 뮤즈' } as const
  const missingEnchant = { kind: 'missingEnchant', slotName: '상의' } as const
  const active = [{ name: awakening.skillName, skillId: 'sound' }]
  const jacket = {
    itemId: 'd51d0071c181d4fe99b04e19f2fd6a82',
    slotId: 'JACKET',
    slotName: '상의',
    itemName: '칠흑의 정화 상의',
    itemRarity: '에픽',
    tune: [{ level: 2 }]
  }
  const receivedEquipment = new Map<string, CharacterPayload>()
  const storedEquipment = new Map<string, { equipment: CharacterPayload; fetchedAt: Date }>()
  const saved = new Map<string, CharacterSetupWarningsInput>()
  const savingFixed = deferred()
  const releaseSave = deferred()
  const releaseEquipmentSave = deferred()
  const timeline = memoryTimelineRequests()
  const requested: string[] = []
  const failures: string[] = []
  const otherWrites: string[] = []
  let calculations = 0
  const { app } = await createApiHttpApp({
    search: { searchCharacters: async () => assert.fail('검색 요청') },
    todayGrade: { fetchShopGrade: async () => assert.fail('등급 요청') },
    ...ownedAdventureOptions(
      {
        ...emptyAdventureGuildRepository,
        readAdventureCharacters: async () => characters,
        hasAdventureTimelineSyncRequests: async () => timeline.keys().length > 0,
        readAdventureWeeklyClears: async () =>
          toAdventureWeeklyClears(
            characters.map((row) => ({
              ...row,
              setupWarnings: saved.get(row.characterId)?.warnings ?? [awakening]
            })),
            [],
            new Date(),
            'owned'
          )
      },
      timeline.repository
    ),
    details: {
      fetchDetails: async () => assert.fail('전체 상세 요청'),
      fetchSection: async (identity, section) => {
        requested.push(`${identity.serverId}/${identity.characterId}/${section}`)
        if (
          identity.characterId === 'unavailable' ||
          (identity.characterId === 'partial' && section === 'buff_creature')
        ) {
          throw new Error('synthetic provider failure')
        }
        const fixed = identity.characterId === 'fixed'
        const evolution = fixed ? [{ skillId: 'sound', type: 2 }] : []
        const payloads = payloadsWith({ ...basic, ...identity }, { style: { active, evolution } })
        if (!fixed) {
          payloads.equipment.equipment = [jacket]
        }

        if (section === 'equipment') {
          receivedEquipment.set(`${identity.serverId}/${identity.characterId}`, payloads.equipment)
        }

        return payloads[section]
      },
      catalog: new CatalogService(async () => assert.fail('아이템 상세 요청'))
    },
    ...scoring(() => {
      calculations++

      return null
    }),
    recordCharacterBasic: async () => {
      otherWrites.push('basic')
    },
    recordCharacterScore: async () => {
      otherWrites.push('score')
    },
    recordCharacterHistory: async () => {
      otherWrites.push('history')
    },
    recordCharacterSetupWarnings: async (input) => {
      if (input.characterId === 'fixed') {
        savingFixed.resolve()
        await releaseSave.promise
      }
      saved.set(input.characterId, input)
    },
    epicSoulRecovery: {
      read: async ({ serverId, characterId }) =>
        storedEquipment.get(`${serverId}/${characterId}`) ?? null,
      save: async ({ serverId, characterId }, equipment, fetchedAt) => {
        if (characterId === 'partial') {
          await releaseEquipmentSave.promise
        }
        storedEquipment.set(`${serverId}/${characterId}`, { equipment, fetchedAt })
      },
      fetch: async () => {
        requested.push('에소찾기 장비 요청')
        assert.fail('에소찾기 장비 요청')
      }
    },
    writeAccessLog: (line) => {
      const { code } = JSON.parse(line)
      if (code !== undefined) {
        failures.push(code)
      }
    }
  })
  t.after(() => {
    releaseSave.resolve()
    releaseEquipmentSave.resolve()

    return app.close()
  })
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()
  const refresh = new URL(`${ownedAdventurePath}/refresh`, origin)
  const weekly = new URL(`${ownedAdventurePath}/weekly`, origin)
  const readWeekly = async () => {
    const response = await ownedFetch(weekly)
    assert.equal(response.status, 200)

    return (await response.json()).characters
  }
  const readPending = async () => {
    const response = await ownedFetch(refresh)
    assert.equal(response.status, 200)

    return (await response.json()).pending
  }

  assert.deepEqual(
    (await readWeekly()).map((row: { setupWarnings: unknown }) => row.setupWarnings),
    [[awakening], [awakening], [awakening]]
  )
  assert.deepEqual(requested, [])
  const response = await ownedFetch(refresh, { method: 'POST' })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { accepted: true })
  await savingFixed.promise
  assert.deepEqual(timeline.keys().toSorted(), [
    'sync/cain/partial/0',
    'sync/cain/unavailable/0',
    'sync/siroco/fixed/0'
  ])
  assert.equal((await ownedFetch(refresh, { method: 'POST' })).status, 200)
  for (const request of timeline.inserted) {
    timeline.remove(request)
  }
  assert.equal(await readPending(), true)
  assert.deepEqual((await readWeekly())[1].setupWarnings, [awakening])

  releaseSave.resolve()
  await waitUntil(() => t.signal.aborted || (saved.has('fixed') && saved.has('partial')))
  t.signal.throwIfAborted()
  assert.equal(await readPending(), true)

  releaseEquipmentSave.resolve()
  for (let pending = await readPending(); pending; pending = await readPending()) {
    t.signal.throwIfAborted()
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  assert.deepEqual(requested.toSorted(), [
    'cain/partial/buff_creature',
    'cain/partial/equipment',
    'cain/partial/skill_style',
    'cain/unavailable/equipment',
    'siroco/fixed/buff_creature',
    'siroco/fixed/equipment',
    'siroco/fixed/skill_style'
  ])
  assert.equal(calculations, 0)
  assert.deepEqual(failures, [
    'CHARACTER_SETUP_WARNINGS_RECORD_FAILED',
    'CHARACTER_SETUP_WARNINGS_RECORD_FAILED'
  ])
  assert.equal(saved.get('fixed')?.complete, true)
  assert.deepEqual(saved.get('fixed')?.checkedKinds, warningKinds)
  assert.equal(saved.get('partial')?.complete, false)
  assert.deepEqual(saved.get('partial')?.checkedKinds, [
    'amplification',
    'missingEnchant',
    'awakeningCooldown'
  ])
  assert.deepEqual(
    (await readWeekly()).map((row: { setupWarnings: unknown }) => row.setupWarnings),
    [[awakening], [], [missingEnchant, awakening]]
  )
  assert.deepEqual(otherWrites, [])
  assert.deepEqual([...storedEquipment.keys()].sort(), ['cain/partial', 'siroco/fixed'])
  for (const [serverId, characterId] of [
    ['siroco', 'fixed'],
    ['cain', 'partial']
  ] as const) {
    const key = `${serverId}/${characterId}`
    assert.deepEqual(storedEquipment.get(key), {
      equipment: receivedEquipment.get(key),
      fetchedAt: saved.get(characterId)?.observedAt
    })
  }
  const recovery = new URL('/characters/cain/partial/epic-soul-recovery', origin)
  const recovered = await fetch(recovery)
  assert.equal(recovered.status, 200)
  assert.deepEqual(await recovered.json(), {
    total: 21,
    slots: [
      {
        slotId: jacket.slotId,
        itemId: jacket.itemId,
        itemName: jacket.itemName,
        itemRarity: jacket.itemRarity,
        tune: 2,
        souls: 21
      }
    ]
  })
})

test('내 모험단 갱신에서 장비와 세팅 경고는 각자의 저장 실패에 영향을 받지 않는다', {
  timeout: 10_000
}, async (t) => {
  const incoming = new Map<string, unknown>([
    ['invalid-equipment', {}],
    ['failed-equipment-save', []],
    ['failed-warning-save', null]
  ])
  const fetchedAt = new Date('2026-11-06T00:00:00Z')
  const characters = [...incoming.keys()].map((characterId) => ({
    ...basicFields,
    characterId,
    fetchedAt,
    dealerSkillLearned: null,
    equipmentSet: null,
    oathSet: null,
    score: null
  }))
  const previous = { equipment: { equipment: [{ itemId: 'old' }] }, fetchedAt }
  const storedEquipment = new Map<string, { equipment: CharacterPayload; fetchedAt: Date }>(
    [...incoming.keys()].map((id) => [id, previous])
  )
  const equipmentSaves: string[] = []
  const savedWarnings = new Map<string, CharacterSetupWarningsInput>()
  const failures: string[] = []
  const { app, origin } = await listen({
    ...ownedAdventureOptions(
      { ...emptyAdventureGuildRepository, readAdventureCharacters: async () => characters },
      memoryTimelineRequests().repository
    ),
    details: {
      fetchDetails: async () => assert.fail('전체 상세 요청'),
      fetchSection: async (identity, section) => {
        assert.equal(section, 'equipment')
        const equipment = incoming.get(identity.characterId)

        return { ...basicFields, ...identity, equipment }
      },
      catalog: new CatalogService(async () => assert.fail('아이템 상세 요청'))
    },
    epicSoulRecovery: {
      read: async ({ characterId }) => storedEquipment.get(characterId) ?? null,
      fetch: async () => assert.fail('에소찾기 장비 요청'),
      save: async ({ characterId }, equipment, fetchedAt) => {
        equipmentSaves.push(characterId)
        if (characterId === 'failed-equipment-save') {
          throw new Error('synthetic equipment save failure')
        }
        storedEquipment.set(characterId, { equipment, fetchedAt })
      }
    },
    recordCharacterSetupWarnings: async (input) => {
      if (input.characterId === 'failed-warning-save') {
        throw new Error('synthetic warning save failure')
      }
      savedWarnings.set(input.characterId, input)
    },
    writeAccessLog: (line) => {
      const { code } = JSON.parse(line)
      if (code !== undefined) {
        failures.push(code)
      }
    }
  })
  t.after(() => app.close())
  const refresh = new URL(`${ownedAdventurePath}/refresh`, origin)
  assert.equal((await ownedFetch(refresh, { method: 'POST' })).status, 200)
  for (;;) {
    t.signal.throwIfAborted()
    const response = await ownedFetch(refresh)
    assert.equal(response.status, 200)
    if (!(await response.json()).pending) {
      break
    }
    await new Promise((resolve) => setTimeout(resolve, 5))
  }

  assert.deepEqual(equipmentSaves.toSorted(), ['failed-equipment-save', 'failed-warning-save'])
  assert.deepEqual(storedEquipment.get('invalid-equipment'), previous)
  assert.deepEqual(storedEquipment.get('failed-equipment-save'), previous)
  assert.equal(storedEquipment.get('failed-warning-save')?.equipment.equipment, null)
  assert.deepEqual(savedWarnings.get('failed-equipment-save')?.checkedKinds, warningKinds)
  assert.deepEqual(savedWarnings.get('failed-equipment-save')?.warnings, [])
  assert.equal(savedWarnings.has('failed-warning-save'), false)
  assert.deepEqual(failures.toSorted(), [
    'CHARACTER_EPIC_SOUL_EQUIPMENT_RECORD_FAILED',
    'CHARACTER_EPIC_SOUL_EQUIPMENT_RECORD_FAILED',
    'CHARACTER_SETUP_WARNINGS_RECORD_FAILED'
  ])
})

async function refreshWarnings(
  t: TestContext,
  payloads: CharacterPayloads,
  results: readonly (ScoreEngineResult | MainStatResult)[]
) {
  const records: CharacterSetupWarningsInput[] = []
  const sections: CharacterDetailSection[] = []
  const calculations: ScoreWorkerJob[] = []
  const catalogItems: string[] = []
  const { app, origin } = await listen({
    ...ownedAdventureOptions(
      {
        ...emptyAdventureGuildRepository,
        readAdventureCharacters: async () => [
          {
            ...basicFields,
            fetchedAt: new Date('2026-11-06T00:00:00Z'),
            dealerSkillLearned: null,
            equipmentSet: null,
            oathSet: null,
            score: null
          }
        ]
      },
      memoryTimelineRequests().repository
    ),
    details: {
      fetchDetails: async () => assert.fail('전체 상세를 섹션별로 받는다'),
      fetchSection: async (_identity, section) => {
        sections.push(section)

        return payloads[section]
      },
      catalog: new CatalogService(async (itemIds) => {
        catalogItems.push(...itemIds)

        return new Map(itemIds.map((itemId) => [itemId, { itemId }]))
      })
    },
    ...scoring((request) => {
      calculations.push(request)
      const result = results[calculations.length - 1]
      if (result === undefined) {
        return null
      }

      return result
    }),
    recordCharacterSetupWarnings: async (input) => {
      records.push(input)
    }
  })
  t.after(() => app.close())
  const refresh = new URL(`${ownedAdventurePath}/refresh`, origin)

  assert.equal((await ownedFetch(refresh, { method: 'POST' })).status, 200)
  for (;;) {
    t.signal.throwIfAborted()
    const response = await ownedFetch(refresh)
    assert.equal(response.status, 200)
    const { pending } = await response.json()
    if (!pending) {
      break
    }
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  assert.equal(records.length, 1)

  return { record: records[0]!, sections, calculations, catalogItems }
}

const warningJacket = { slotId: 'JACKET', slotName: '상의', itemId: 'a'.repeat(32) }

test('고정 주스탯 딜러는 장비와 주스탯 계산만으로 증폭과 마법부여를 판정한다', {
  timeout: 10_000
}, async (t) => {
  const payloads = payloadsWith(basicFields)
  payloads.equipment.equipment = [{ ...warningJacket, amplificationName: '차원의 지능' }]

  const { record, sections, calculations, catalogItems } = await refreshWarnings(t, payloads, [
    { mainStat: '힘' }
  ])

  assert.deepEqual(sections, ['equipment'])
  assert.deepEqual(catalogItems, [])
  assert.deepEqual(
    calculations.map(({ calculator, input }) => ({ calculator, input })),
    [
      {
        calculator: 'main_stat',
        input: {
          jobName: basicFields.jobName,
          jobGrowName: basicFields.jobGrowName,
          role: 'dealer'
        }
      }
    ]
  )
  assert.deepEqual(record.checkedKinds, warningKinds)
  assert.equal(record.complete, true)
  assert.deepEqual(record.warnings, [
    { kind: 'amplification', slotName: '상의', actualStat: '지능', expectedStat: '힘' },
    { kind: 'missingEnchant', slotName: '상의' }
  ])
})

test('딜러 장비에 증폭이 없으면 엔진을 부르지 않고 마법부여를 판정한다', {
  timeout: 10_000
}, async (t) => {
  const payloads = payloadsWith(basicFields)
  payloads.equipment.equipment = [warningJacket]

  const { record, sections, calculations, catalogItems } = await refreshWarnings(t, payloads, [])

  assert.deepEqual(sections, ['equipment'])
  assert.deepEqual(calculations, [])
  assert.deepEqual(catalogItems, [])
  assert.deepEqual(record.checkedKinds, warningKinds)
  assert.equal(record.complete, true)
  assert.deepEqual(record.warnings, [{ kind: 'missingEnchant', slotName: '상의' }])
})

const exorcist = { jobName: '프리스트(남)', jobGrowName: '眞 퇴마사' }
const darkKnight = { jobName: '다크나이트', jobGrowName: '眞 다크나이트' }
const engineResultWithIntelligence: ScoreEngineResult = {
  ...engineResult,
  display: { ...engineResult.display, mainStat: '지능' }
}

for (const { name, job, strength, expectedSections, calculators, results } of [
  {
    name: '힘과 지능이 다른 퇴마사는 장비와 상태만 조회한다',
    job: exorcist,
    strength: 5000,
    expectedSections: ['equipment', 'status'],
    calculators: ['main_stat', 'main_stat'],
    results: [{ needs: 'status' }, { mainStat: '지능' }]
  },
  {
    name: '힘과 지능이 같은 퇴마사는 전체 상세로 주스탯을 계산한다',
    job: exorcist,
    strength: 6000,
    expectedSections: characterDetailSections,
    calculators: ['main_stat', 'main_stat', 'equipment'],
    results: [{ needs: 'status' }, { needs: 'full' }, engineResultWithIntelligence]
  },
  {
    name: '다크나이트는 전체 상세로 주스탯을 계산한다',
    job: darkKnight,
    strength: 5000,
    expectedSections: characterDetailSections,
    calculators: ['main_stat', 'equipment'],
    results: [{ needs: 'full' }, engineResultWithIntelligence]
  }
] as const) {
  test(name, { timeout: 10_000 }, async (t) => {
    const payloads = payloadsWith({ ...basicFields, ...job })
    const status = [
      { name: '힘', value: strength },
      { name: '지능', value: 6000 }
    ]
    payloads.status.status = status
    payloads.equipment.equipment = [
      { ...warningJacket, amplificationName: '차원의 힘', enchant: { explain: '추가 효과' } }
    ]

    const { record, sections, calculations, catalogItems } = await refreshWarnings(
      t,
      payloads,
      results
    )

    assert.equal(sections[0], 'equipment')
    assert.deepEqual(sections.toSorted(), expectedSections.toSorted())
    assert.deepEqual(
      calculations.map(({ calculator }) => calculator),
      calculators
    )
    const mainStatInputs = calculations
      .filter(({ calculator }) => calculator === 'main_stat')
      .map(({ input }) => input)
    const jobInput = { ...job, role: 'dealer' }
    assert.deepEqual(
      mainStatInputs,
      job === exorcist ? [jobInput, { ...jobInput, status }] : [jobInput]
    )
    const usesFullScore = calculators.some((calculator) => calculator === 'equipment')
    assert.deepEqual(catalogItems, usesFullScore ? [warningJacket.itemId] : [])
    assert.equal(record.complete, true)
    assert.deepEqual(record.warnings, [
      { kind: 'amplification', slotName: '상의', actualStat: '힘', expectedStat: '지능' }
    ])
  })
}

test('버퍼 남크루는 체력과 정신력 증폭을 인정하고 같은 크리쳐의 교체 점수는 비교하지 않는다', {
  timeout: 10_000
}, async (t) => {
  const job = { jobName: '프리스트(남)', jobGrowName: '眞 크루세이더' }
  const payloads = payloadsWith(
    { ...basicFields, ...job },
    {
      style: {
        active: [{ name: '운명의 창', skillId: 'spear' }],
        passive: [{ name: '묵상', level: 1 }],
        evolution: []
      }
    }
  )
  const status = [
    { name: '체력', value: 8000 },
    { name: '정신력', value: 8000 }
  ]
  payloads.status.status = status
  const enchant = { explain: '추가 효과' }
  payloads.equipment.equipment = [
    { ...warningJacket, amplificationName: '차원의 체력', enchant },
    { slotId: 'PANTS', slotName: '하의', amplificationName: '차원의 정신력', enchant },
    { slotId: 'WAIST', slotName: '허리', amplificationName: '차원의 힘', enchant }
  ]
  const itemId = 'b'.repeat(32)
  payloads.creature.creature = { itemId, artifact: [{ slotColor: 'RED' }] }
  payloads.buff_creature.skill = { buff: { creature: [{ itemId }] } }

  const { record, sections, calculations, catalogItems } = await refreshWarnings(t, payloads, [
    { needs: 'status' },
    { mainStat: '정신력' }
  ])

  assert.equal(sections[0], 'equipment')
  assert.deepEqual(sections.toSorted(), [
    'buff_creature',
    'creature',
    'equipment',
    'skill_style',
    'status'
  ])
  assert.deepEqual(catalogItems, [])
  const jobInput = { ...job, role: 'buffer' }
  assert.deepEqual(
    calculations.map(({ calculator, input }) => ({ calculator, input })),
    [
      { calculator: 'main_stat', input: jobInput },
      { calculator: 'main_stat', input: { ...jobInput, status } }
    ]
  )
  assert.deepEqual(record.checkedKinds, warningKinds)
  assert.equal(record.complete, true)
  assert.deepEqual(record.warnings, [
    { kind: 'amplification', slotName: '허리', actualStat: '힘', expectedStat: '정신력' },
    { kind: 'awakeningCooldown', skillName: '운명의 창' }
  ])
})

test('등록 크리쳐와 착용 크리쳐가 다르면 전체 상세로 교체 전후 버프 점수를 비교한다', {
  timeout: 10_000
}, async (t) => {
  const payloads = payloadsWith(
    { ...basicFields, jobName: '아처', jobGrowName: '眞 뮤즈' },
    {
      style: {
        active: [{ name: '사운드 오브 뮤즈', skillId: 'sound' }],
        evolution: [{ skillId: 'sound', type: 2 }]
      }
    }
  )
  const equipped = { itemId: 'b'.repeat(32) }
  const registered = { itemId: 'c'.repeat(32) }
  payloads.creature.creature = equipped
  payloads.buff_creature.skill = { buff: { creature: [registered] } }
  const buffResult: ScoreEngineResult = {
    ...engineResult,
    calculator: 'buff',
    display: { ...engineResult.display, role: 'buffer' }
  }

  const { record, sections, calculations, catalogItems } = await refreshWarnings(t, payloads, [
    buffResult,
    { ...buffResult, score: 1900 }
  ])

  assert.equal(sections[0], 'equipment')
  assert.deepEqual(sections.toSorted(), characterDetailSections.toSorted())
  assert.deepEqual(catalogItems.toSorted(), [equipped.itemId, registered.itemId])
  const registeredCreatures = calculations.map(({ calculator, input }) => {
    assert.ok(calculator === 'buff')

    return input.buff_equip_creature.skill
  })
  assert.deepEqual(registeredCreatures, [
    { buff: { creature: [registered] } },
    { buff: { creature: [equipped] } }
  ])
  assert.deepEqual(record.checkedKinds, warningKinds)
  assert.equal(record.complete, true)
  assert.deepEqual(record.warnings, [{ kind: 'buffCreature' }])
})

test('개발 모드의 내 모험단 갱신은 요청을 받아도 대기 작업을 만들지 않는다', async (t) => {
  const unused = async (): Promise<never> => assert.fail('개발 모드에서는 갱신하지 않는다')
  const { app } = await createApiHttpApp({
    search: { searchCharacters: unused },
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    todayGrade: { fetchShopGrade: unused },
    ...ownedAdventureOptions({
      ...emptyAdventureGuildRepository,
      readAdventureCharacters: unused,
      hasAdventureTimelineSyncRequests: unused
    }),
    recordCharacterSetupWarnings: unused,
    writeAccessLog: () => undefined
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()
  const refresh = new URL(`${ownedAdventurePath}/refresh`, origin)

  const accepted = await ownedFetch(refresh, { method: 'POST' })
  assert.equal(accepted.status, 200)
  assert.deepEqual(await accepted.json(), { accepted: true })
  const status = await ownedFetch(refresh)
  assert.equal(status.status, 200)
  assert.deepEqual(await status.json(), { pending: false })
})

test('모험단 경고의 크리쳐 교체 계산이 시간 초과되면 이미 판정한 경고를 저장한다', {
  timeout: 10_000
}, async (t) => {
  const timeout = new AbortController()
  t.mock.method(AbortSignal, 'timeout', () => timeout.signal)
  const payloads = payloadsWith(
    { ...basicFields, jobName: '아처', jobGrowName: '眞 뮤즈' },
    { style: { active: [], evolution: [] } }
  )
  payloads.equipment.equipment = [{ slotId: 'JACKET', slotName: '상의' }]
  payloads.creature.creature = { itemId: 'equipped' }
  payloads.buff_creature.skill = { buff: { creature: [{ itemId: 'registered' }] } }
  const fetchedAt = new Date('2026-11-06T00:00:00Z')
  const records: CharacterSetupWarningsInput[] = []
  const settled = deferred()
  let calculations = 0
  const refresh = new AdventureSetupWarningRefresh({
    loadWarningSource: async () => ({
      fetchedAt,
      adventureObservedAt: fetchedAt,
      load: async (section) => payloads[section],
      full: async () => ({
        payloads,
        role: 'buffer',
        items: new Map(),
        fetchedAt,
        adventureObservedAt: fetchedAt,
        missingItems: false
      })
    }),
    mainStat: async () => assert.fail('증폭 없는 장비의 주스탯 요청'),
    calculateScore: async (_input, calculator, signal) => {
      calculations++
      if (calculations === 2) {
        timeout.abort(new DOMException('Synthetic timeout', 'TimeoutError'))
        signal.throwIfAborted()
      }

      return { ...engineResult, calculator, display: { ...engineResult.display, role: 'buffer' } }
    },
    recordSetupWarnings: async (record) => {
      records.push(record)
      settled.resolve()
    },
    reportFailure: () => settled.resolve()
  })
  t.after(() => refresh.close())

  refresh.start(42n, [character])
  await settled.promise

  assert.equal(calculations, 2)
  assert.deepEqual(records, [
    {
      ...character,
      observedAt: fetchedAt,
      complete: false,
      warnings: [
        { kind: 'missingEnchant', slotName: '상의' },
        { kind: 'awakeningCooldown', skillName: '사운드 오브 뮤즈' }
      ],
      checkedKinds: ['amplification', 'missingEnchant', 'awakeningCooldown']
    }
  ])
})

test('경고 저장이 실패해도 상세 응답과 점수, 이력을 유지한다', { timeout: 10_000 }, async (t) => {
  const scores: CharacterScoreInput[] = []
  const histories: CharacterHistoryInput[] = []
  const codes: string[] = []
  const { app, origin } = await listen({
    details: detailsReturning(payloadsWith(basicFields)),
    ...scoring(() => engineResult),
    recordCharacterBasic: async () => undefined,
    recordCharacterScore: async (score) => {
      scores.push(score)
    },
    recordCharacterHistory: async (history) => {
      histories.push(history)
    },
    recordCharacterSetupWarnings: async () => {
      throw new Error('database closed')
    },
    writeAccessLog: (line) => {
      const { code } = JSON.parse(line)
      if (code !== undefined) {
        codes.push(code)
      }
    }
  })
  t.after(() => app.close())

  const { status, body } = await getDetails(origin)
  await waitUntil(() => codes.length > 0)
  assert.equal(status, 200)
  assert.equal(body.card.score.value, engineResult.score)
  assert.equal(scores[0]?.score, engineResult.score)
  assert.equal(histories[0]?.score?.score, engineResult.score)
  assert.deepEqual(codes, ['CHARACTER_SETUP_WARNINGS_RECORD_FAILED'])
})

test('근사값만 낸 결과는 근사값을 점수로 두고 근사 방식, 경고, 건너뛴 이유와 함께 저장한다', {
  timeout: 10_000
}, async (t) => {
  const scores: CharacterScoreInput[] = []
  const { app, origin } = await listen({
    details: detailsReturning(payloadsWith(basicFields)),
    ...scoring(() => ({
      ...engineResult,
      score: null,
      skipped: { kind: 'resolution', message: '판정 불가' },
      approximate_score: 1650,
      approximate_source: 'legacy_fusion_policy_a',
      warning: '근사값, 1% 밖일 가능성 높음: 판정 불가'
    })),
    recordCharacterBasic: async () => undefined,
    recordCharacterScore: async (score) => {
      scores.push(score)
    }
  })
  t.after(() => app.close())

  await getDetails(origin)
  await waitUntil(() => scores.length === 1)

  const [{ score, approximate }] = scores
  assert.equal(score, 1650)
  assert.deepEqual(approximate, {
    source: 'legacy_fusion_policy_a',
    warning: '근사값, 1% 밖일 가능성 높음: 판정 불가',
    skipped: { kind: 'resolution', message: '판정 불가' }
  })
})

test('점수도 근사값도 내지 못한 결과는 저장하지 않는다', { timeout: 10_000 }, async (t) => {
  const scores: CharacterScoreInput[] = []
  let savedBasic!: () => void
  const basicSaved = new Promise<void>((resolve) => {
    savedBasic = resolve
  })
  const { app, origin } = await listen({
    details: detailsReturning(payloadsWith(basicFields)),
    ...scoring(() => ({
      ...engineResult,
      score: null,
      skipped: { kind: 'resolution', message: '판정 불가' }
    })),
    recordCharacterBasic: async () => {
      savedBasic()
    },
    recordCharacterScore: async (score) => {
      scores.push(score)
    }
  })
  t.after(() => app.close())

  const { body } = await getDetails(origin)
  await basicSaved
  // 점수 저장은 기본 정보 저장 다음 차례에 시작하므로, 그 차례가 지나도록 한 번 넘긴다.
  await new Promise((resolve) => setTimeout(resolve, 10))

  assert.equal(body.card.score.skipped.kind, 'resolution')
  assert.deepEqual(scores, [])
})

test('점수 저장이 실패해도 상세 응답은 그대로이고 실패 code를 남긴다', {
  timeout: 10_000
}, async (t) => {
  const codes: string[] = []
  let failureReported!: () => void
  const reported = new Promise<void>((resolve) => {
    failureReported = resolve
  })
  const failing = await listen({
    details: detailsReturning(payloadsWith(basicFields)),
    ...scoring(() => engineResult),
    recordCharacterBasic: async () => undefined,
    recordCharacterScore: async () => {
      throw new Error('database closed')
    },
    writeAccessLog: (line) => {
      const { code } = JSON.parse(line)
      if (code !== undefined) {
        codes.push(code)
        failureReported()
      }
    }
  })
  t.after(() => failing.app.close())
  const withoutDatabase = await listen({
    details: detailsReturning(payloadsWith(basicFields)),
    ...scoring(() => engineResult)
  })
  t.after(() => withoutDatabase.app.close())

  const response = await getDetails(failing.origin)
  const expected = await getDetails(withoutDatabase.origin)
  await reported

  assert.equal(response.status, 200)
  assert.deepEqual(withoutFetchTimes(response.body), withoutFetchTimes(expected.body))
  assert.deepEqual(codes, ['CHARACTER_SCORE_RECORD_FAILED'])
})

test('스킬 스타일과 점수 기록 함수 없이 구성하면 기본 정보만 저장하고 실패 code를 남기지 않는다', {
  timeout: 10_000
}, async (t) => {
  const recorded: CharacterBasicInput[] = []
  const codes: string[] = []
  let savedBasic!: () => void
  const basicSaved = new Promise<void>((resolve) => {
    savedBasic = resolve
  })
  const { app, origin } = await listen({
    details: detailsReturning(payloadsWith(basicFields, skillStyle)),
    ...scoring(() => engineResult),
    recordCharacterBasic: async (basic) => {
      recorded.push(basic)
      savedBasic()
    },
    writeAccessLog: (line) => {
      const { code } = JSON.parse(line)
      if (code !== undefined) {
        codes.push(code)
      }
    }
  })
  t.after(() => app.close())

  const { status, body } = await getDetails(origin)
  await basicSaved
  // 스킬 스타일, 점수 저장은 기본 정보 저장 다음 차례에 시작하므로, 그 차례가 지나도록 한 번 넘긴다.
  await new Promise((resolve) => setTimeout(resolve, 10))

  assert.equal(status, 200)
  assert.equal(body.card.score.value, engineResult.score)
  assert.deepEqual(recorded, [basicFields])
  assert.deepEqual(codes, [])
})

const { serverId: _serverId, characterId: _characterId, ...basicColumns } = basicFields

// payloadsWith가 섹션마다 붙인 본문에서 기본 정보 칸만 뺀 값이다.
const expectedSectionBodies = {
  status: { status: [], buff: [] },
  equipment: { equipment: [], setItemInfo: [] },
  avatar: { avatar: [] },
  creature: { creature: null },
  oath: { oath: null },
  mist_assimilation: { mistAssimilation: null },
  skill_style: { skill: { style: { active: [] } } },
  buff_equipment: { skill: { buff: null } },
  buff_avatar: { skill: { buff: null } },
  buff_creature: { skill: { buff: null } }
}

test('상세 조회는 기본 정보를 저장하고 점수 계산이 끝난 뒤 받은 시각, 기본 정보, 헤더를 뺀 섹션 10개, 점수를 이력으로 저장하고, 캐시 적중에는 같은 시각으로 점수 없이 저장한다', {
  timeout: 10_000
}, async (t) => {
  let savedBasics = 0
  const savedBasicsBeforeHistory: number[] = []
  const histories: CharacterHistoryInput[] = []
  const { app, origin } = await listen({
    details: detailsReturning(payloadsWith(basicFields)),
    ...scoring(() => engineResult),
    recordCharacterBasic: async () => {
      // 기본 정보보다 먼저 저장하면 characters 참조가 깨지므로, 늦게 끝나도 기다리는지 보려고 일부러 늦춘다.
      await new Promise((resolve) => setTimeout(resolve, 20))
      savedBasics++
    },
    recordCharacterHistory: async (history) => {
      savedBasicsBeforeHistory.push(savedBasics)
      histories.push(history)
    }
  })
  t.after(() => app.close())

  const before = Date.now()
  await getDetails(origin)
  const after = Date.now()
  await getDetails(origin)
  await waitUntil(() => histories.length === 2)

  const [first, cached] = histories

  assert.deepEqual(savedBasicsBeforeHistory, [1, 2])
  assert.ok(first.observedAt.getTime() >= before && first.observedAt.getTime() <= after)
  assert.deepEqual(
    { ...first, observedAt: undefined, score: undefined },
    {
      ...character,
      observedAt: undefined,
      basic: basicColumns,
      sections: expectedSectionBodies,
      score: undefined
    }
  )
  assert.deepEqual(
    {
      kind: first.score?.kind,
      score: first.score?.score,
      engine: first.score?.engine
    },
    {
      kind: 'equipment',
      score: 1741,
      engine: { package: 'dnfscore-native 0.4.2', rulesRev: 'rev14', bundleId: 'phase32-rev14d' }
    }
  )
  assert.deepEqual(cached, { ...first, score: null })
})

test('엔진이 점수를 내지 못한 캐릭터도 기본 정보와 섹션 이력을 저장한다', {
  timeout: 10_000
}, async (t) => {
  const histories: CharacterHistoryInput[] = []
  const { app, origin } = await listen({
    details: detailsReturning(payloadsWith(basicFields)),
    ...scoring(() => ({
      ...engineResult,
      score: null,
      skipped: { kind: 'resolution', message: '판정 불가' }
    })),
    recordCharacterBasic: async () => undefined,
    recordCharacterHistory: async (history) => {
      histories.push(history)
    }
  })
  t.after(() => app.close())

  await getDetails(origin)
  await waitUntil(() => histories.length === 1)

  const [history] = histories
  assert.equal(history.score, null)
  assert.deepEqual(history.basic, basicColumns)
  assert.deepEqual(history.sections, expectedSectionBodies)
})

test('이력 저장이 실패해도 상세 응답의 상태 코드와 본문은 그대로이고 실패 code를 남긴다', {
  timeout: 10_000
}, async (t) => {
  const codes: string[] = []
  let failureReported!: () => void
  const reported = new Promise<void>((resolve) => {
    failureReported = resolve
  })
  const failing = await listen({
    details: detailsReturning(payloadsWith(basicFields)),
    ...scoring(() => engineResult),
    recordCharacterBasic: async () => undefined,
    recordCharacterScore: async () => undefined,
    recordCharacterHistory: async () => {
      throw new Error('database closed')
    },
    writeAccessLog: (line) => {
      const { code } = JSON.parse(line)
      if (code !== undefined) {
        codes.push(code)
        failureReported()
      }
    }
  })
  t.after(() => failing.app.close())
  const withoutDatabase = await listen({
    details: detailsReturning(payloadsWith(basicFields)),
    ...scoring(() => engineResult)
  })
  t.after(() => withoutDatabase.app.close())

  const response = await getDetails(failing.origin)
  const expected = await getDetails(withoutDatabase.origin)
  await reported

  assert.equal(response.status, expected.status)
  assert.deepEqual(withoutFetchTimes(response.body), withoutFetchTimes(expected.body))
  assert.deepEqual(codes, ['CHARACTER_HISTORY_RECORD_FAILED'])
})

test('타임라인 동기화 요청 넣기가 실패해도 상세 응답은 그대로이고 기본 정보를 저장하며 실패 code를 남긴다', {
  timeout: 10_000
}, async (t) => {
  const payloads = payloadsWith(basicFields)
  const recorded: CharacterBasicInput[] = []
  const codes: string[] = []
  let failureReported!: () => void
  const reported = new Promise<void>((resolve) => {
    failureReported = resolve
  })
  const failing = await listen({
    details: detailsReturning(payloads),
    timelineRequests: {
      readStates: async () => {
        throw new Error('database closed')
      },
      request: async () => assert.fail('상태를 읽지 못하면 넣으면 안 된다'),
      readSeasonBackfillSeasons: async () => assert.fail('옛 시즌 받기를 읽으면 안 된다')
    },
    recordCharacterBasic: async (basic) => {
      recorded.push(basic)
    },
    writeAccessLog: (line) => {
      const { code } = JSON.parse(line)
      if (code !== undefined) {
        codes.push(code)
        failureReported()
      }
    }
  })
  t.after(() => failing.app.close())
  const withoutDatabase = await listen({ details: detailsReturning(payloads) })
  t.after(() => withoutDatabase.app.close())

  const response = await getDetails(failing.origin)
  const expected = await getDetails(withoutDatabase.origin)
  await reported

  assert.equal(response.status, 200)
  assert.deepEqual(withoutFetchTimes(response.body), withoutFetchTimes(expected.body))
  assert.deepEqual(recorded, [basicFields])
  assert.deepEqual(codes, ['TIMELINE_SYNC_REQUEST_FAILED'])
})

for (const [name, database, connected] of [
  ['DB 설정이 없으면 타임라인 요청 저장소와 기본 정보 기록 option이 없다', undefined, false],
  [
    'DB 설정이 있으면 타임라인 요청 저장소와 기본 정보 기록 option이 있다',
    // 합성 값이며 실제 credential이 아니다. 연결은 첫 query 때 하므로 이 테스트는 DB에 연결하지 않는다.
    {
      host: '127.0.0.1',
      port: 5432,
      database: 'dfragon',
      username: 'synthetic',
      password: 'synthetic'
    },
    true
  ]
] as const) {
  test(name, async (t) => {
    const options = createApiRuntimeOptions(
      {
        port: 0,
        localHttps: undefined,
        apiKey: 'synthetic-neople-key',
        development: false,
        discord: undefined,
        database,
        scoreLibraryPath: null,
        packageMarketUrl: 'https://dfragon.com/data/package-market.v1.json',
        professionsCatalogUrl: 'https://example.test/catalog.json',
        skillRatesModuleDirectory: null
      },
      testNeopleBudget()
    )
    const { app } = await createApiHttpApp(options)
    t.after(() => app.close())

    assert.equal(options.timelineRequests !== undefined, connected)
    assert.equal(options.recordCharacterBasic !== undefined, connected)
    assert.equal(options.recordCharacterSetupWarnings !== undefined, connected)
  })
}

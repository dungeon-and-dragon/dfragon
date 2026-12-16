import assert from 'node:assert/strict'
import test from 'node:test'
import { createDatabaseClient } from '@dfragon/database'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import { emptyAdventureGuildRepository } from '../src/application/adventure-guild/service.js'
import {
  type RecapCharacter,
  toRecapSeasonCoverage,
  toRecapSummary
} from '../src/domain/adventure-guild/index.js'
import { readAdventureRecap } from '../src/infrastructure/database/adventure-recap.js'
import { DatabaseTimelineSyncRequestRepository } from '../src/infrastructure/database/character-timeline.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'

const at = (minute: string) => new Date(minute + '+09:00')
const jungcheon = at('2025-01-09T06:00')
const cheonhaecheon = at('2026-03-26T06:00')
const end = at('2026-12-17T06:00')
const now = at('2026-06-25T06:00')
const alpha = { serverId: 'cain', characterId: 'recap-alpha', characterName: '가', fame: 90 }
const beta = { serverId: 'cain', characterId: 'recap-beta', characterName: '나', fame: 90 }
const seasons = [
  { id: 10, startsAt: jungcheon, endsAt: cheonhaecheon, timelineStartsAt: jungcheon },
  { id: 11, startsAt: cheonhaecheon, endsAt: end, timelineStartsAt: cheonhaecheon }
]
const noRecords = { clears: [], items: [], counts: [], itemDictionary: new Map() }
type Records = Parameters<typeof toRecapSummary>[2]
type Clear = Records['clears'][number]
type Item = Records['items'][number]

function item(
  id: bigint,
  occurredAt: Date,
  itemId: string,
  itemRarity: string,
  character: RecapCharacter = alpha,
  code = 505,
  data: unknown = {}
): Item {
  return {
    serverId: character.serverId,
    characterId: character.characterId,
    id,
    code,
    occurredAt,
    itemId,
    itemName: '장비 ' + id,
    itemRarity,
    data
  }
}

function clear(occurredAt: Date, character: RecapCharacter, hard = false): Clear {
  return {
    serverId: character.serverId,
    characterId: character.characterId,
    kind: 'raid',
    name: '만들어진 신 나벨',
    occurredAt,
    modeName: null,
    hard
  }
}

test('시즌 시작 분부터 다음 시즌 직전까지 집계하고 같은 분의 최초 태초 무기 순서를 정한다', () => {
  const equipmentEntry = {
    availableLevel: 115,
    itemType: '무기',
    itemTypeDetail: null,
    itemRarity: null,
    setItemId: null,
    setItemName: null
  }
  const itemDictionary = new Map([
    ['weapon', { ...equipmentEntry, itemId: 'weapon' }],
    ['old', { ...equipmentEntry, itemId: 'old', availableLevel: 110 }],
    ['armor', { ...equipmentEntry, itemId: 'armor', itemType: '방어구' }],
    ['oath', { ...equipmentEntry, itemId: 'oath', itemRarity: '태초' }]
  ])
  const weaponMinute = at('2025-01-09T06:01')
  const summary = toRecapSummary([beta, alpha], seasons, {
    itemDictionary,
    clears: [],
    items: [
      item(1n, at('2025-01-09T05:59'), 'weapon', '태초'),
      item(2n, jungcheon, 'weapon', '에픽'),
      item(3n, jungcheon, 'armor', '태초'),
      item(4n, jungcheon, 'old', '태초'),
      item(9n, weaponMinute, 'weapon', '태초', beta),
      item(5n, weaponMinute, 'weapon', '태초'),
      item(6n, weaponMinute, 'weapon', '태초'),
      item(7n, at('2026-03-26T05:59'), 'oath', '태초', alpha, 554),
      item(8n, cheonhaecheon, 'oath', '에픽', alpha, 554),
      item(10n, end, 'weapon', '에픽')
    ],
    counts: [
      { occurredAt: cheonhaecheon, code: 505, itemRarity: '에픽', equipmentLevel: 115, count: 4 },
      { occurredAt: cheonhaecheon, code: 505, itemRarity: '태초', equipmentLevel: 115, count: 2 },
      { occurredAt: cheonhaecheon, code: 505, itemRarity: '태초', equipmentLevel: 0, count: 9 },
      { occurredAt: cheonhaecheon, code: 550, itemRarity: '에픽', equipmentLevel: 0, count: 3 }
    ]
  })

  assert.equal(summary.characterCount, 2)
  assert.deepEqual(summary.representativeCharacter, alpha)
  assert.deepEqual(summary.firstPrimevalWeapon, {
    itemName: '장비 6',
    character: alpha,
    acquiredAt: weaponMinute
  })
  assert.deepEqual(summary.equipment, { primeval: 6, epic: 5 })
  assert.deepEqual(summary.oaths, { primeval: 1, epic: 3 })
})

test('클리어 기록에서 하드, 첫 시각과 최다 출전을 집계하고 빈 콘텐츠도 반환한다', () => {
  const summary = toRecapSummary([beta, alpha], seasons, {
    ...noRecords,
    clears: [
      clear(end, beta, true),
      clear(cheonhaecheon, beta, true),
      clear(at('2026-03-26T05:59'), alpha),
      clear(jungcheon, beta),
      clear(jungcheon, alpha),
      { ...clear(jungcheon, beta, true), kind: 'legion', name: '베누스' },
      { ...clear(jungcheon, beta), name: '루크' },
      clear(at('2025-01-09T05:59'), beta)
    ]
  })

  assert.deepEqual(
    summary.contents.map(({ name }) => name),
    [
      '베누스',
      '만들어진 신 나벨',
      '이내 황혼전',
      '디레지에 레이드',
      '아포칼립스',
      '무너진 성자 미카엘라'
    ]
  )
  assert.deepEqual(summary.contents[0], {
    name: '베누스',
    kind: 'legion',
    total: 1,
    hard: 0,
    firstClearedAt: jungcheon,
    mostPlayedCharacter: { ...beta, count: 1 }
  })
  assert.deepEqual(summary.contents[1], {
    name: '만들어진 신 나벨',
    kind: 'raid',
    total: 4,
    hard: 1,
    firstClearedAt: jungcheon,
    mostPlayedCharacter: { ...alpha, count: 2 }
  })
  assert.deepEqual(summary.contents[2], {
    name: '이내 황혼전',
    kind: 'raid',
    total: 0,
    hard: 0,
    firstClearedAt: null,
    mostPlayedCharacter: null
  })
})

test('초월 송신은 장비와 서약에서 제외하고 받은 캐릭터를 최초 태초 무기에 표시한다', () => {
  const weapon = {
    itemId: 'weapon',
    availableLevel: 115,
    itemType: '무기',
    itemTypeDetail: null,
    itemRarity: '태초',
    setItemId: null,
    setItemName: null
  }
  const itemDictionary = new Map([['weapon', weapon]])
  const acquiredAt = at('2026-03-26T06:02')
  const summary = toRecapSummary([alpha, beta], seasons, {
    ...noRecords,
    itemDictionary,
    items: [
      item(1n, cheonhaecheon, 'weapon', '태초', alpha, 516, { adventureSafeMoveType: 'out' }),
      item(2n, acquiredAt, 'weapon', '태초', beta, 516, { adventureSafeMoveType: 'in' }),
      item(3n, cheonhaecheon, 'oath', '에픽', alpha, 556, { adventureSafeMoveType: 'out' }),
      item(4n, acquiredAt, 'oath', '에픽', beta, 556, { adventureSafeMoveType: 'in' })
    ]
  })

  assert.deepEqual(summary.equipment, { primeval: 1, epic: 0 })
  assert.deepEqual(summary.oaths, { primeval: 0, epic: 1 })
  assert.deepEqual(summary.firstPrimevalWeapon, { itemName: '장비 2', character: beta, acquiredAt })
})

test('서버가 다른 캐릭터의 출전 수가 같으면 명성을 먼저 비교하고 명성도 같으면 서버로 정한다', () => {
  const higher = { ...beta, serverId: 'siroco', characterId: 'a-recap', fame: 100 }
  const records = { ...noRecords, clears: [clear(jungcheon, higher), clear(jungcheon, alpha)] }
  const byFame = toRecapSummary([alpha, higher], seasons, records)
  assert.deepEqual(byFame.contents[1].mostPlayedCharacter, { ...higher, count: 1 })

  const sameFame = { ...higher, fame: alpha.fame }
  const byServer = toRecapSummary([sameFame, alpha], seasons, records)
  assert.deepEqual(byServer.contents[1].mostPlayedCharacter, { ...alpha, count: 1 })
})

test('백필이 0/0이어도 정기 동기화가 시즌 끝까지 오지 않았으면 미완료로 판정한다', () => {
  const jungcheonSpan = { startsAt: jungcheon, nextStartsAt: cheonhaecheon }
  const cheonhaecheonSpan = { startsAt: cheonhaecheon, nextStartsAt: undefined }
  const sync = (time: string) => [{ ...alpha, syncedFrom: jungcheon, syncedUntil: at(time) }]

  const beforeEnd = sync('2026-03-26T05:58')
  assert.deepEqual(toRecapSeasonCoverage(jungcheonSpan, [alpha], beforeEnd, [], now), {
    done: 0,
    total: 0,
    covered: false
  })
  const atEnd = sync('2026-03-26T05:59')
  assert.deepEqual(toRecapSeasonCoverage(jungcheonSpan, [alpha], atEnd, [], now), {
    done: 0,
    total: 0,
    covered: true
  })
  assert.deepEqual(toRecapSeasonCoverage(cheonhaecheonSpan, [alpha], atEnd, [], now), {
    done: 0,
    total: 0,
    covered: false
  })
  const atCurrentEnd = sync('2026-06-25T05:59')
  assert.deepEqual(toRecapSeasonCoverage(cheonhaecheonSpan, [alpha], atCurrentEnd, [], now), {
    done: 0,
    total: 0,
    covered: true
  })
})

test('진행 중 시즌은 캐릭터마다 최근 동기화 시각이 달라도 시즌에 진입했으면 완료다', () => {
  const span = { startsAt: cheonhaecheon, nextStartsAt: undefined }
  const alphaSync = { ...alpha, syncedFrom: jungcheon, syncedUntil: at('2026-06-25T05:58') }
  const betaSync = { ...beta, syncedFrom: jungcheon, syncedUntil: at('2026-06-25T05:01') }

  for (const states of [[alphaSync], [betaSync], [alphaSync, betaSync]]) {
    assert.deepEqual(toRecapSeasonCoverage(span, states, states, [], now), {
      done: 0,
      total: 0,
      covered: true
    })
  }
})

async function listenRecap(port?: number) {
  const unused = async (): Promise<never> => assert.fail('외부 API를 호출하면 안 된다')
  const client =
    port === undefined
      ? undefined
      : createDatabaseClient({
          host: '127.0.0.1',
          port,
          database: 'recap_test',
          username: 'postgres',
          password: 'recap-fixture'
        })
  const requests = client && new DatabaseTimelineSyncRequestRepository(client)
  const { app } = await createApiHttpApp({
    search: { searchCharacters: unused },
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    todayGrade: { fetchShopGrade: unused },
    adventureGuild: client && {
      ...emptyAdventureGuildRepository,
      readAdventureRecap: (name) => readAdventureRecap(client, name, now)
    },
    timeline: client &&
      requests && {
        requests,
        close: () => client.$disconnect()
      },
    writeAccessLog: () => undefined
  })
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()

  return {
    app,
    client,
    requests,
    async recap(name: string) {
      const response = await fetch(origin + '/adventures/' + encodeURIComponent(name) + '/recap')
      assert.equal(response.status, 200)

      return response.json()
    }
  }
}

function assertEmptyRecap(body: unknown, adventureName: string): void {
  assert.deepEqual(body, {
    adventureName,
    characterCount: 0,
    representativeCharacter: null,
    firstPrimevalWeapon: null,
    equipment: { primeval: 0, epic: 0 },
    contents: [
      ['베누스', 'legion'],
      ['만들어진 신 나벨', 'raid'],
      ['이내 황혼전', 'raid'],
      ['디레지에 레이드', 'raid'],
      ['아포칼립스', 'legion'],
      ['무너진 성자 미카엘라', 'raid']
    ].map(([name, kind]) => ({
      name,
      kind,
      total: 0,
      hard: 0,
      firstClearedAt: null,
      mostPlayedCharacter: null
    })),
    oaths: { primeval: 0, epic: 0 },
    seasons: [
      { id: 10, complete: false, backfill: { done: 0, total: 0, running: false } },
      { id: 11, complete: false, backfill: { done: 0, total: 0, running: false } }
    ]
  })
}

test('DB 미설정이면 빈 집계와 미완료 상태를 준다', async (t) => {
  const { app, recap } = await listenRecap()
  t.after(() => app.close())

  assertEmptyRecap(await recap('모험단 없음'), '모험단 없음')
})

// Migration을 적용한 일회용 로컬 recap_test DB의 포트를 지정하면 PostgreSQL과 HTTP를 함께 검사한다.
const databasePort = process.env.DFRAGON_RECAP_TEST_PORT

test('PostgreSQL의 모험단, 백필 위치, 요청과 기록을 Recap 응답에 반영한다', {
  skip: databasePort === undefined,
  timeout: 10_000
}, async (t) => {
  const { app, client, requests, recap } = await listenRecap(Number(databasePort))
  t.after(() => app.close())
  assert.ok(client)
  assert.ok(requests)

  assertEmptyRecap(await recap('모험단 없음'), '모험단 없음')

  const adventureName = 'Recap 합성 모험단'
  const character = { serverId: alpha.serverId, characterId: alpha.characterId }
  const adventure = await client.adventure.create({ data: { name: adventureName } })
  await client.character.create({ data: { ...alpha, adventureId: adventure.id } })
  await client.timelineSyncState.create({
    data: {
      ...character,
      syncedFrom: at('2025-12-01T06:00'),
      syncedUntil: at('2026-06-25T05:58'),
      lastSucceededAt: new Date()
    }
  })
  const progress = { ...character, seasonId: 10 }
  await client.timelineSeasonBackfill.create({
    data: { ...progress, backfilledUntil: at('2025-04-09T05:59') }
  })
  await client.timelineSyncRequest.create({ data: { ...progress, kind: 'season-backfill' } })
  await client.item.create({
    data: { itemId: 'recap-weapon', itemType: '무기', availableLevel: 115, itemRarity: '태초' }
  })
  await client.timelineItem.create({
    data: {
      ...character,
      occurredAt: jungcheon,
      code: 505,
      name: '획득',
      itemId: 'recap-weapon',
      itemName: '합성 무기',
      itemRarity: '태초',
      data: {}
    }
  })
  await client.timelineItemCount.create({
    data: {
      ...character,
      occurredAt: cheonhaecheon,
      code: 505,
      itemRarity: '에픽',
      equipmentLevel: 115,
      count: 2
    }
  })
  await client.timelineEvent.create({
    data: {
      ...character,
      occurredAt: jungcheon,
      code: 209,
      name: '레기온',
      data: { regionName: '베누스' }
    }
  })

  const partial = await recap(adventureName)
  assert.deepEqual(partial.seasons, [
    { id: 10, complete: false, backfill: { done: 1, total: 4, running: true } },
    { id: 11, complete: true, backfill: { done: 0, total: 0, running: false } }
  ])
  assert.equal(partial.characterCount, 1)
  assert.deepEqual(partial.representativeCharacter, alpha)
  assert.deepEqual(partial.firstPrimevalWeapon, {
    itemName: '합성 무기',
    character: alpha,
    acquiredAt: jungcheon.toISOString()
  })
  assert.deepEqual(partial.equipment, { primeval: 1, epic: 2 })
  assert.deepEqual(partial.contents[0], {
    name: '베누스',
    kind: 'legion',
    total: 1,
    hard: 0,
    firstClearedAt: jungcheon.toISOString(),
    mostPlayedCharacter: { ...alpha, count: 1 }
  })

  await client.timelineSeasonBackfill.updateMany({
    where: progress,
    data: { backfilledUntil: at('2025-12-01T05:59'), completedAt: now }
  })
  await client.timelineSyncRequest.deleteMany({ where: progress })

  const complete = await recap(adventureName)
  assert.deepEqual(complete.seasons[0], {
    id: 10,
    complete: true,
    backfill: { done: 4, total: 4, running: false }
  })
  assert.equal(complete.contents[1].total, 0)
  await client.timelineSeasonBackfill.deleteMany({ where: progress })
  await client.timelineSyncState.updateMany({
    where: character,
    data: { syncedFrom: jungcheon, syncedUntil: at('2026-03-26T05:58'), lastSucceededAt: null }
  })

  let resolveSyncRequest!: () => void
  const syncRequested = new Promise<void>((resolve) => {
    resolveSyncRequest = resolve
  })
  const writeRequests = requests.request.bind(requests)
  t.mock.method(requests, 'request', async (rows: Parameters<typeof writeRequests>[0]) => {
    await writeRequests(rows)
    resolveSyncRequest()
  })
  const stopped = await recap(adventureName)
  assert.deepEqual(stopped.seasons, [
    { id: 10, complete: false, backfill: { done: 0, total: 0, running: false } },
    { id: 11, complete: false, backfill: { done: 0, total: 0, running: false } }
  ])

  await client.timelineSyncState.updateMany({
    where: character,
    data: { syncedUntil: at('2026-03-26T05:59'), lastSucceededAt: new Date() }
  })

  const closedSeasonOnly = await recap(adventureName)
  assert.deepEqual(closedSeasonOnly.seasons, [
    { id: 10, complete: true, backfill: { done: 0, total: 0, running: false } },
    { id: 11, complete: false, backfill: { done: 0, total: 0, running: false } }
  ])
  await syncRequested
  const queued = await client.timelineSyncRequest.findMany({
    select: { serverId: true, characterId: true, kind: true, seasonId: true }
  })
  assert.deepEqual(queued, [{ ...character, kind: 'sync', seasonId: 0 }])

  await client.character.create({ data: { ...beta, adventureId: adventure.id } })
  await client.timelineSyncState.updateMany({
    where: character,
    data: { syncedUntil: at('2026-06-25T05:58') }
  })
  await client.timelineSyncState.create({
    data: {
      serverId: beta.serverId,
      characterId: beta.characterId,
      syncedFrom: jungcheon,
      syncedUntil: at('2026-06-25T05:01'),
      lastSucceededAt: new Date()
    }
  })

  const bothSynced = await recap(adventureName)
  assert.equal(bothSynced.characterCount, 2)
  assert.deepEqual(bothSynced.seasons[1], {
    id: 11,
    complete: true,
    backfill: { done: 0, total: 0, running: false }
  })
})

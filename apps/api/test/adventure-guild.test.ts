import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate as nextTurn } from 'node:timers/promises'
import type {
  CharacterTimelineEventRow,
  StoredCharacter,
  StoredCharacterScore,
  TimelineCharacter
} from '@dfragon/database'
import type { HttpAppHandle } from '@dfragon/http-server'
import { emptyAdventureGuildRepository } from '../src/application/adventure-guild/index.js'
import type { AdventureGuildRepository } from '../src/application/adventure-guild/repository.js'
import { emptySeasonActivity } from '../src/domain/adventure-guild/index.js'
import type { CharacterRow, CharacterRowScore } from '../src/domain/character-row.js'
import { parseAdventureWeeklyClears as toAdventureWeeklyClears } from '../src/infrastructure/database/adventure-weekly.js'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'
import { memoryTimelineRequests, syncRequestRecorder } from './timeline-request-fixtures.js'
import {
  ownedAdventureId,
  ownedAdventureOptions,
  ownedAdventurePath,
  ownedFetch
} from './owned-adventure-fixture.js'

// 합성 캐릭터다. DB 읽기는 fake이며 정렬, 저장과 주간 경계는 container-adventure-guild-check.mjs가 실제 DB로 확인한다.
const fetchedAt = new Date('2026-11-06T00:00:00.000Z')
function member(
  characterId: string,
  fame: number | null,
  score: StoredCharacterScore | null = null
): StoredCharacter {
  return {
    serverId: 'cain',
    characterId,
    characterName: `합성${characterId}`,
    adventureName: '합성모험단',
    level: 115,
    jobId: 'synthetic-job',
    jobGrowId: 'synthetic-grow',
    jobName: '귀검사(남)',
    jobGrowName: '眞 웨펀마스터',
    fame,
    guildId: 'synthetic-guild',
    guildName: '합성길드',
    fetchedAt,
    dealerSkillLearned: null,
    score
  }
}

function memberRow(
  characterId: string,
  fame: number | null,
  score: CharacterRowScore | null
): CharacterRow {
  const { dealerSkillLearned, score: _stored, ...row } = member(characterId, fame)

  return { ...row, role: 'dealer', score }
}

async function listen(
  adventureGuild?: AdventureGuildRepository,
  syncTimeline?: (character: TimelineCharacter) => Promise<void>,
  legacy?: NonNullable<Parameters<typeof ownedAdventureOptions>[2]>
): Promise<{ app: HttpAppHandle; origin: string }> {
  const unused = async (): Promise<never> => assert.fail('Neople을 부르면 안 된다')
  const { app } = await createApiHttpApp({
    search: { searchCharacters: unused },
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    todayGrade: { fetchShopGrade: unused },
    ...(adventureGuild !== undefined
      ? ownedAdventureOptions(
          adventureGuild,
          syncTimeline && syncRequestRecorder(syncTimeline),
          legacy
        )
      : {}),
    writeAccessLog: () => undefined
  })
  await app.listen(0, '127.0.0.1')

  return { app, origin: await app.getUrl() }
}

async function getJson(origin: string, path: string) {
  const url = new URL(path, origin)
  const response = await (path.startsWith('/account/adventures') ? ownedFetch(url) : fetch(url))
  const body = await response.json()

  return { status: response.status, body }
}

test('공개 시즌 활동은 세션 없이 조회하고 잘못된 ID와 시즌을 저장소 조회 전에 거절한다', async (t) => {
  const unused = async (): Promise<never> => assert.fail('Neople을 부르면 안 된다')
  const { adventureSettings } = ownedAdventureOptions(emptyAdventureGuildRepository)
  const activity = { seasons: [], season: null, ...emptySeasonActivity() }
  const requests: [bigint, number | undefined][] = []
  const { app } = await createApiHttpApp({
    search: { searchCharacters: unused },
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    todayGrade: { fetchShopGrade: unused },
    adventureSettings: {
      ...adventureSettings,
      publicActivity: async (adventureId, seasonId) => {
        requests.push([adventureId, seasonId])
        if (adventureId !== ownedAdventureId) {
          return null
        }

        if (seasonId !== undefined) {
          return undefined
        }

        return activity
      }
    },
    writeAccessLog: () => undefined
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()
  const path = `/public/adventures/${ownedAdventureId}/activity`

  const response = await fetch(origin + path)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(await response.json(), activity)
  for (const invalidPath of [
    '/public/adventures/9223372036854775808/activity',
    `${path}?season=9`,
    `${path}?season=12`,
    `${path}?season=11&season=10`,
    `${path}?season=10`
  ]) {
    const invalid = await getJson(origin, invalidPath)
    assert.equal(invalid.status, 400, invalidPath)
    assert.equal(invalid.body.error.code, 'INVALID_CHARACTER_QUERY')
  }
  const missingId = ownedAdventureId + 1n
  assert.equal((await getJson(origin, `/public/adventures/${missingId}/activity`)).status, 404)
  assert.deepEqual(requests, [
    [ownedAdventureId, undefined],
    [ownedAdventureId, 10],
    [missingId, undefined]
  ])
})

test('공개 갱신은 웹 Origin과 빈 JSON 객체를 확인하고 접수에 실패하면 재시도할 수 있다', async (t) => {
  const unused = async (): Promise<never> => assert.fail('Neople을 부르면 안 된다')
  const { account, adventureSettings } = ownedAdventureOptions(emptyAdventureGuildRepository)
  const requested: bigint[] = []
  const { app } = await createApiHttpApp({
    search: { searchCharacters: unused },
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    todayGrade: { fetchShopGrade: unused },
    account,
    adventureSettings: {
      ...adventureSettings,
      readPublicRefreshStatus: async () => ({ characters: [], timelinePending: false }),
      requestPublicRefresh: async (adventureId) => {
        requested.push(adventureId)
        if (requested.length === 1) {
          throw new Error('synthetic database failure')
        }

        return []
      }
    },
    writeAccessLog: () => undefined
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()
  const refresh = `${origin}/public/adventures/${ownedAdventureId}/refresh`
  const post = (body: string, requestOrigin?: string) => {
    const headers = new Headers({ 'Content-Type': 'application/json' })
    if (requestOrigin !== undefined) {
      headers.set('Origin', requestOrigin)
    }

    return fetch(refresh, { method: 'POST', headers, body })
  }

  assert.equal((await post('{}')).status, 403)
  assert.equal((await post('{}', 'https://other.example')).status, 403)
  for (const body of ['', 'null', '[]', '{"accountId":"7"}']) {
    const rejected = await post(body, account.webOrigin)
    assert.equal(rejected.status, 400, body)
    assert.equal(rejected.headers.get('Cache-Control'), 'no-store')
  }
  assert.equal((await fetch(`${origin}/public/adventures/invalid/refresh`)).status, 400)
  assert.deepEqual(requested, [])

  const failed = await post('{}', account.webOrigin)
  assert.equal(failed.status, 500)
  assert.equal(failed.headers.get('Cache-Control'), 'no-store')
  const retry = await post('{}', account.webOrigin)
  assert.equal(retry.status, 200)
  assert.equal(retry.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(await retry.json(), { accepted: true })
  const status = await fetch(refresh)
  assert.equal(status.status, 200)
  assert.equal(status.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(await status.json(), { pending: false })
  assert.deepEqual(requested, [ownedAdventureId, ownedAdventureId])
})

test('모험단 조회는 인코딩한 이름을 풀어 읽고 그 이름과 근사 여부를 포함한 저장된 점수, 세트가 붙은 캐릭터 행을 준다', async () => {
  const names: string[] = []
  const equipmentSet = { id: 'synthetic-set', name: '합성 세트' }
  const oathSet = { id: 1, name: '합성 서약', option: null }
  const noSets = { equipmentSet: null, oathSet: null }
  const characters = [
    {
      ...member('a', 70000, { kind: 'equipment', value: 1234567, approximateSource: null }),
      equipmentSet,
      oathSet
    },
    { ...member('b', null), ...noSets },
    {
      ...member('c', 69000, {
        kind: 'buff',
        value: 4000000,
        approximateSource: 'synthetic-source'
      }),
      ...noSets
    }
  ]
  const { app, origin } = await listen(
    {
      hasAdventureTimelineSyncRequests: async () => assert.fail('갱신 상태를 읽으면 안 된다'),
      readAdventureCharacters: async () => assert.fail('관리 목록을 읽으면 안 된다'),
      readGuild: async () => assert.fail('길드를 읽으면 안 된다'),
      readAdventureWeeklyClears: async () => assert.fail('주간 클리어를 읽으면 안 된다'),
      readAdventureEquipment: async () => assert.fail('모험단 장비를 읽으면 안 된다'),
      readAdventureTimeline: async () => assert.fail('모험단 타임라인을 읽으면 안 된다'),
      readAdventureActivity: async () => assert.fail('시즌 활동을 읽으면 안 된다'),
      readAdventureSeasonDays: async () => assert.fail('시즌 하루 활동을 읽으면 안 된다'),
      readAdventureSeasonBackfill: async () => assert.fail('옛 시즌 받기를 읽으면 안 된다')
    },
    undefined,
    async (adventureName) => {
      names.push(adventureName)

      return characters
    }
  )
  try {
    const answer = await getJson(
      origin,
      `/adventures/${encodeURIComponent('합성 모험단/1')}/characters`
    )

    assert.equal(answer.status, 200)
    assert.deepEqual(names, ['합성 모험단/1'])
    assert.deepEqual(answer.body, {
      adventureName: '합성 모험단/1',
      characters: [
        {
          ...memberRow('a', 70000, { calculator: 'equipment', value: 1234567, approximate: null }),
          equipmentSet,
          oathSet
        },
        { ...memberRow('b', null, null), ...noSets },
        {
          ...memberRow('c', 69000, {
            calculator: 'buff',
            value: 4000000,
            approximate: { source: 'synthetic-source' }
          }),
          ...noSets
        }
      ].map(({ fetchedAt: _fetchedAt, ...character }) => ({
        ...character,
        guildId: null,
        guildName: null
      }))
    })
  } finally {
    await app.close()
  }
})

test('길드 조회는 평균 명성 없이 길드 이름, 길드원 수, 저장된 점수가 붙은 길드원 목록을 준다', async () => {
  const members = [
    member('a', 70001),
    member('b', 70000, { kind: 'buff', value: 4321000, approximateSource: null }),
    member('c', null)
  ]
  const { app, origin } = await listen({
    hasAdventureTimelineSyncRequests: async () => assert.fail('갱신 상태를 읽으면 안 된다'),
    readAdventureCharacters: async () => assert.fail('모험단을 읽으면 안 된다'),
    readGuild: async (guildId) => {
      assert.equal(guildId, 'synthetic-guild')

      return { guildName: '합성길드', members }
    },
    readAdventureWeeklyClears: async () => assert.fail('주간 클리어를 읽으면 안 된다'),
    readAdventureEquipment: async () => assert.fail('모험단 장비를 읽으면 안 된다'),
    readAdventureTimeline: async () => assert.fail('모험단 타임라인을 읽으면 안 된다'),
    readAdventureActivity: async () => assert.fail('시즌 활동을 읽으면 안 된다'),
    readAdventureSeasonDays: async () => assert.fail('시즌 하루 활동을 읽으면 안 된다'),
    readAdventureSeasonBackfill: async () => assert.fail('옛 시즌 받기를 읽으면 안 된다')
  })
  try {
    const { status, body } = await getJson(origin, '/guilds/synthetic-guild')

    assert.equal(status, 200)
    assert.equal(Object.hasOwn(body, 'averageFame'), false)
    assert.equal(body.guildId, 'synthetic-guild')
    assert.equal(body.guildName, '합성길드')
    assert.equal(body.memberCount, 3)
    assert.deepEqual(
      body.members.map(({ characterId, score }: CharacterRow) => [characterId, score]),
      [
        ['a', null],
        ['b', { calculator: 'buff', value: 4321000, approximate: null }],
        ['c', null]
      ]
    )
  } finally {
    await app.close()
  }
})

test('모험단 갱신 POST만 전체 캐릭터의 정기 동기화를 요청한다', async (t) => {
  const requests = memoryTimelineRequests()
  const reads: bigint[] = []
  const characters = [
    { ...member('a', 70000), equipmentSet: null, oathSet: null },
    { ...member('b', 60000), serverId: 'siroco', equipmentSet: null, oathSet: null }
  ]
  const unused = async (): Promise<never> => assert.fail('다른 데이터를 읽으면 안 된다')
  const { app } = await createApiHttpApp({
    search: { searchCharacters: unused },
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    todayGrade: { fetchShopGrade: unused },
    ...ownedAdventureOptions(
      {
        hasAdventureTimelineSyncRequests: async (name) => {
          assert.equal(name, ownedAdventureId)

          return requests.keys().some((key) => key.startsWith('sync/'))
        },
        readAdventureCharacters: async (name) => {
          reads.push(name)

          return characters
        },
        readGuild: unused,
        readAdventureWeeklyClears: unused,
        readAdventureEquipment: unused,
        readAdventureTimeline: unused,
        readAdventureActivity: unused,
        readAdventureSeasonDays: unused,
        readAdventureSeasonBackfill: unused
      },
      requests.repository
    ),
    writeAccessLog: () => undefined
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()
  const base = ownedAdventurePath
  const noName = await ownedFetch(new URL('/account/adventures/%20/refresh', origin), {
    method: 'POST'
  })
  assert.equal(noName.status, 400)
  const list = await getJson(origin, `${base}/characters`)
  assert.equal(list.status, 200)
  await nextTurn()
  assert.deepEqual(requests.inserted, [])

  const refresh = await ownedFetch(new URL(`${base}/refresh`, origin), { method: 'POST' })

  assert.equal(refresh.status, 200)
  assert.deepEqual(await refresh.json(), { accepted: true })
  assert.deepEqual(reads, [ownedAdventureId, ownedAdventureId])
  assert.deepEqual(requests.keys(), ['sync/cain/a/0', 'sync/siroco/b/0'])
  assert.deepEqual(await getJson(origin, `${base}/refresh`), {
    status: 200,
    body: { pending: true }
  })
  for (const request of requests.inserted) {
    requests.remove(request)
  }
  assert.deepEqual(await getJson(origin, `${base}/refresh`), {
    status: 200,
    body: { pending: false }
  })
  assert.equal(requests.inserted.length, 2)
})

test('DB 설정이 없는 API는 빈 공개 목록을 반환하고 기존 관리 주소를 닫는다', async () => {
  const { app, origin } = await listen()
  try {
    assert.deepEqual(await getJson(origin, '/adventures/%ED%95%A9%EC%84%B1/characters'), {
      status: 200,
      body: { adventureName: '합성', characters: [] }
    })
    assert.deepEqual(await getJson(origin, '/guilds/synthetic-guild'), {
      status: 200,
      body: {
        guildId: 'synthetic-guild',
        guildName: null,
        memberCount: 0,
        members: []
      }
    })
    for (const route of ['weekly', 'equipment', 'timeline', 'activity', 'refresh']) {
      assert.equal((await getJson(origin, `/adventures/합성/${route}`)).status, 404)
    }
  } finally {
    await app.close()
  }
})

test('DB 읽기가 실패하면 500 INTERNAL_SERVER_ERROR를 준다', async () => {
  const { app, origin } = await listen({
    hasAdventureTimelineSyncRequests: async () => assert.fail('갱신 상태를 읽으면 안 된다'),
    readAdventureCharacters: async () => {
      throw new Error('synthetic database failure')
    },
    readGuild: async () => {
      throw new Error('synthetic database failure')
    },
    readAdventureWeeklyClears: async () => {
      throw new Error('synthetic database failure')
    },
    readAdventureEquipment: async () => {
      throw new Error('synthetic database failure')
    },
    readAdventureTimeline: async () => {
      throw new Error('synthetic database failure')
    },
    readAdventureActivity: async () => {
      throw new Error('synthetic database failure')
    },
    readAdventureSeasonDays: async () => assert.fail('시즌 하루 활동을 읽으면 안 된다'),
    readAdventureSeasonBackfill: async () => {
      throw new Error('synthetic database failure')
    }
  })
  try {
    for (const path of [
      `${ownedAdventurePath}/characters`,
      '/guilds/synthetic-guild',
      `${ownedAdventurePath}/weekly`,
      `${ownedAdventurePath}/equipment`,
      `${ownedAdventurePath}/timeline`,
      `${ownedAdventurePath}/activity`
    ]) {
      const { status, body } = await getJson(origin, path)
      assert.equal(status, 500, path)
      assert.equal(body.error.code, 'INTERNAL_SERVER_ERROR', path)
    }
    const backfill = await ownedFetch(
      new URL(`${ownedAdventurePath}/activity/seasons/10/backfill`, origin),
      {
        method: 'POST'
      }
    )
    assert.equal(backfill.status, 500)
    assert.equal((await backfill.json()).error.code, 'INTERNAL_SERVER_ERROR')
  } finally {
    await app.close()
  }
})

const weekStart = new Date('2026-11-05T06:00:00+09:00')
function clearEvent(
  characterId: string,
  occurredAt: string,
  row: Pick<CharacterTimelineEventRow, 'code' | 'raidName' | 'data'>
): CharacterTimelineEventRow {
  return { serverId: 'cain', characterId, occurredAt: new Date(occurredAt), name: '레이드', ...row }
}
const raid = (characterId: string, occurredAt: string, raidName: string) =>
  clearEvent(characterId, occurredAt, { code: 201, raidName, data: {} })
const legion = (characterId: string, occurredAt: string, regionName: string) =>
  clearEvent(characterId, occurredAt, { code: 209, raidName: null, data: { regionName } })

const syntheticEquipmentSet = { id: 'synthetic-set', name: '합성 세트' }
const syntheticOathSet = { id: 16204, name: '합성 서약', option: '합성 선택지' }

test('주간 클리어는 고정한 레이드, 레기온 열에 목요일 06:00부터의 클리어만 표시한다', () => {
  const noSets = { equipmentSet: null, oathSet: null }
  const setupWarnings = [
    { kind: 'amplification', slotName: '상의', actualStat: '힘', expectedStat: '지능' },
    { kind: 'missingEnchant', slotName: '무기' },
    { kind: 'buffCreature' },
    { kind: 'awakeningCooldown', skillName: '사운드 오브 뮤즈' }
  ]
  const muse = { jobName: '아처', jobGrowName: '眞 뮤즈' }
  const weekly = toAdventureWeeklyClears(
    [
      {
        ...member('a', 70000),
        ...muse,
        equipmentSet: syntheticEquipmentSet,
        oathSet: syntheticOathSet,
        setupWarnings: [
          ...setupWarnings,
          { kind: 'guildBuff' },
          { kind: 'unknown' },
          { kind: 'awakeningCooldown' }
        ]
      },
      { ...member('b', 60000), ...noSets, setupWarnings: [] },
      { ...member('none', null), ...noSets, setupWarnings: null }
    ],
    [
      raid('a', '2026-11-05T05:59:00+09:00', '무너진 성자 미카엘라'),
      legion('a', '2026-11-05T06:00:00+09:00', '아포칼립스'),
      raid('a', '2026-11-05T07:00:00+09:00', '디레지에 레이드'),
      raid('a', '2026-11-05T08:00:00+09:00', '디레지에 레이드'),
      raid('none', '2026-11-06T12:00:00+09:00', '나벨 레이드'),
      legion('b', '2026-11-06T12:30:00+09:00', '베누스'),
      raid('b', '2026-11-06T13:00:00+09:00', '무너진 성자 미카엘라'),
      raid('none', '2026-11-05T05:59:00+09:00', '만들어진 신 나벨'),
      raid('b', '2026-11-06T13:30:00+09:00', '만들어진 신 나벨'),
      clearEvent('b', '2026-11-06T14:00:00+09:00', { code: 209, raidName: null, data: {} })
    ],
    weekStart,
    'owned'
  )

  assert.deepEqual(weekly.clearNames, [
    { kind: 'raid', name: '디레지에 레이드' },
    { kind: 'raid', name: '무너진 성자 미카엘라' },
    { kind: 'legion', name: '아포칼립스' },
    { kind: 'raid', name: '만들어진 신 나벨' },
    { kind: 'legion', name: '베누스' }
  ])
  assert.deepEqual(
    weekly.characters.map(({ characterId, weeklyClears }) => [characterId, weeklyClears]),
    [
      [
        'a',
        [
          { kind: 'raid', name: '디레지에 레이드' },
          { kind: 'legion', name: '아포칼립스' }
        ]
      ],
      [
        'b',
        [
          { kind: 'raid', name: '무너진 성자 미카엘라' },
          { kind: 'raid', name: '만들어진 신 나벨' },
          { kind: 'legion', name: '베누스' }
        ]
      ],
      ['none', []]
    ]
  )
  assert.deepEqual(weekly.characters.at(0), {
    ...memberRow('a', 70000, null),
    ...muse,
    role: 'buffer',
    equipmentSet: syntheticEquipmentSet,
    oathSet: syntheticOathSet,
    setupWarnings,
    weeklyClears: [
      { kind: 'raid', name: '디레지에 레이드' },
      { kind: 'legion', name: '아포칼립스' }
    ]
  })
  assert.deepEqual(weekly.characters.at(-1), {
    ...memberRow('none', null, null),
    equipmentSet: null,
    oathSet: null,
    setupWarnings: [],
    weeklyClears: []
  })
})

test('공개 주간 표는 나벨과 베누스 클리어를 응답에서 제외한다', () => {
  const weekly = toAdventureWeeklyClears(
    [{ ...member('a', 70000), equipmentSet: null, oathSet: null, setupWarnings: null }],
    [
      raid('a', '2026-11-05T07:00:00+09:00', '디레지에 레이드'),
      raid('a', '2026-11-05T08:00:00+09:00', '만들어진 신 나벨'),
      legion('a', '2026-11-05T09:00:00+09:00', '베누스')
    ],
    weekStart,
    'public'
  )

  assert.deepEqual(weekly.clearNames, [
    { kind: 'raid', name: '디레지에 레이드' },
    { kind: 'raid', name: '무너진 성자 미카엘라' },
    { kind: 'legion', name: '아포칼립스' }
  ])
  assert.deepEqual(weekly.characters[0]?.weeklyClears, [{ kind: 'raid', name: '디레지에 레이드' }])
})

test('주간 표의 남성 크루세이더가 딜러이거나 역할을 모르면 저장된 버퍼 경고만 제외한다', () => {
  const crusader = {
    ...member('a', 70000),
    jobName: '프리스트(남)',
    jobGrowName: '眞 크루세이더',
    equipmentSet: null,
    oathSet: null,
    setupWarnings: [{ kind: 'awakeningCooldown', skillName: '운명의 창' }, { kind: 'buffCreature' }]
  }
  const { characters } = toAdventureWeeklyClears(
    [
      { ...crusader, dealerSkillLearned: true },
      { ...crusader, characterId: 'b', dealerSkillLearned: null },
      { ...crusader, characterId: 'c', dealerSkillLearned: false }
    ],
    [],
    weekStart,
    'owned'
  )

  assert.deepEqual(
    characters.map(({ role, setupWarnings }) => [role, setupWarnings]),
    [
      ['dealer', []],
      [null, []],
      ['buffer', crusader.setupWarnings]
    ]
  )
})

test('주간 클리어 조회는 저장된 기록을 주고 정기 동기화를 요청하지 않는다', async () => {
  const requested: TimelineCharacter[] = []
  const characters = [memberRow('a', 70000, null), memberRow('b', null, null)].map((character) => ({
    ...character,
    equipmentSet: null,
    oathSet: null,
    setupWarnings:
      character.characterId === 'a'
        ? [
            {
              kind: 'amplification' as const,
              slotName: '상의',
              actualStat: '힘' as const,
              expectedStat: '지능' as const
            }
          ]
        : [],
    weeklyClears: []
  }))
  const { app, origin } = await listen(
    {
      hasAdventureTimelineSyncRequests: async () => assert.fail('갱신 상태를 읽으면 안 된다'),
      readAdventureCharacters: async () => assert.fail('모험단만 읽으면 안 된다'),
      readGuild: async () => assert.fail('길드를 읽으면 안 된다'),
      readAdventureWeeklyClears: async (adventureName) => {
        assert.equal(adventureName, ownedAdventureId)

        return { clearNames: [{ kind: 'raid', name: '디레지에 레이드' }], characters }
      },
      readAdventureEquipment: async () => assert.fail('모험단 장비를 읽으면 안 된다'),
      readAdventureTimeline: async () => assert.fail('모험단 타임라인을 읽으면 안 된다'),
      readAdventureActivity: async () => assert.fail('시즌 활동을 읽으면 안 된다'),
      readAdventureSeasonDays: async () => assert.fail('시즌 하루 활동을 읽으면 안 된다'),
      readAdventureSeasonBackfill: async () => assert.fail('옛 시즌 받기를 읽으면 안 된다')
    },
    (character) => {
      requested.push(character)

      return Promise.resolve()
    }
  )
  try {
    const { status, body } = await getJson(origin, `${ownedAdventurePath}/weekly`)

    assert.equal(status, 200)
    assert.equal(body.adventureName, '합성 모험단')
    assert.deepEqual(body.clearNames, [{ kind: 'raid', name: '디레지에 레이드' }])
    assert.deepEqual(
      body.characters.map(({ characterId }: StoredCharacter) => characterId),
      ['a', 'b']
    )
    assert.deepEqual(body.characters[0].setupWarnings, [
      { kind: 'amplification', slotName: '상의', actualStat: '힘', expectedStat: '지능' }
    ])
    assert.deepEqual(body.characters[1].setupWarnings, [])
    await nextTurn()
    assert.deepEqual(requested, [])
  } finally {
    await app.close()
  }
})

test('모험단 장비 조회는 고른 서버, 세트의 보유만 주고 정기 동기화를 요청하지 않는다', async () => {
  const requested: TimelineCharacter[] = []
  const holding = {
    setItemId: 'v'.repeat(32),
    slot: '상의',
    rarity: '에픽',
    itemId: 'a'.repeat(32),
    itemName: '합성 상의',
    count: 1
  }
  const otherSet = { ...holding, setItemId: 'w'.repeat(32), slot: '하의' }
  const cain = { ...memberRow('a', 70000, null), equipment: [holding, otherSet], oaths: [] }
  const siroco = { ...memberRow('b', 60000, null), serverId: 'siroco' }
  const sets = [
    { setItemId: 'v'.repeat(32), setItemName: '합성 세트' },
    { setItemId: 'w'.repeat(32), setItemName: '합성 다른 세트' }
  ]
  const equipment = {
    sets,
    servers: [
      { serverId: 'cain', characters: [cain] },
      { serverId: 'siroco', characters: [{ ...siroco, equipment: [], oaths: [] }] }
    ]
  }
  const { app, origin } = await listen(
    {
      hasAdventureTimelineSyncRequests: async () => assert.fail('갱신 상태를 읽으면 안 된다'),
      readAdventureCharacters: async () => assert.fail('모험단만 읽으면 안 된다'),
      readGuild: async () => assert.fail('길드를 읽으면 안 된다'),
      readAdventureWeeklyClears: async () => assert.fail('주간 클리어를 읽으면 안 된다'),
      readAdventureTimeline: async () => assert.fail('모험단 타임라인을 읽으면 안 된다'),
      readAdventureEquipment: async (adventureName) => {
        assert.equal(adventureName, ownedAdventureId)

        return equipment
      },
      readAdventureActivity: async () => assert.fail('시즌 활동을 읽으면 안 된다'),
      readAdventureSeasonDays: async () => assert.fail('시즌 하루 활동을 읽으면 안 된다'),
      readAdventureSeasonBackfill: async () => assert.fail('옛 시즌 받기를 읽으면 안 된다')
    },
    (character) => {
      requested.push(character)

      return Promise.resolve()
    }
  )

  try {
    const path = `${ownedAdventurePath}/equipment`
    const { status, body } = await getJson(origin, `${path}?server=cain&set=${'w'.repeat(32)}`)
    const expected = JSON.parse(
      JSON.stringify({
        adventureName: '합성 모험단',
        sets,
        servers: [
          { serverId: 'cain', characters: [{ ...cain, equipment: [otherSet] }] },
          { serverId: 'siroco', characters: [] }
        ],
        selected: { serverId: 'cain', setItemId: 'w'.repeat(32) }
      })
    )

    assert.equal(status, 200)
    assert.deepEqual(body, expected)
    assert.equal((await getJson(origin, `${path}?set=a&set=b`)).status, 400)
    await nextTurn()
    assert.deepEqual(requested, [])
  } finally {
    await app.close()
  }
})

test('주간 표는 버퍼 남크루에게 저장된 체력과 정신력 간 증폭 경고만 숨긴다', () => {
  const old = {
    kind: 'amplification',
    slotName: '상의',
    actualStat: '체력',
    expectedStat: '정신력'
  }
  const other = { ...old, slotName: '하의', actualStat: '지능' }
  const row = {
    ...member('a', 70000),
    jobName: '프리스트(남)',
    jobGrowName: '眞 크루세이더',
    dealerSkillLearned: false,
    equipmentSet: null,
    oathSet: null,
    setupWarnings: [old, other]
  }
  const { characters } = toAdventureWeeklyClears(
    [
      row,
      { ...row, characterId: 'b', dealerSkillLearned: true },
      { ...row, characterId: 'c', jobName: '아처', jobGrowName: '眞 뮤즈' }
    ],
    [],
    weekStart,
    'owned'
  )

  assert.deepEqual(
    characters.map((character) => character.setupWarnings),
    [[other], row.setupWarnings, row.setupWarnings]
  )
})

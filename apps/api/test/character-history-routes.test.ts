import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import type {
  StoredCharacterHistory,
  StoredCharacterHistorySnapshot,
  TimelineEventRow
} from '@dfragon/database'
import type { HttpAppHandle } from '@dfragon/http-server'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import type { CharacterHistoryRepository } from '../src/application/character-history/repository.js'
import type { CharacterPayloads } from '@dfragon/server-core/domain/character-detail/index.js'
import { toSectionBodies } from '@dfragon/server-core/domain/character-history/index.js'
import {
  CharacterDetailFailure,
  type CharacterFailureKind
} from '@dfragon/server-core/domain/character-failure.js'
import { type ApiHttpAppOptions, createApiHttpApp } from '../src/runtime/api-app.js'
import { emptyRankingStatsRepository } from '../src/application/ranking-stats/index.js'
import { memoryTimelineRequests } from './timeline-request-fixtures.js'

const unused = async (): Promise<never> => assert.fail('부르면 안 된다')

// 실응답 fixture는 익명화로 모험단 이름과 명성이 비어 있어 합성 값을 모든 섹션 헤더에 넣는다. 길드는 비어 있는 그대로 둔다.
function readSections(): CharacterPayloads {
  const url = new URL(
    '../../../../packages/server-core/test/fixtures/character-card-dealer.json',
    import.meta.url
  )
  const { sections } = JSON.parse(readFileSync(url, 'utf8')) as { sections: CharacterPayloads }
  const syntheticHeader = { adventureName: '합성모험단', fame: 60_000 }
  const filled: CharacterPayloads = { ...sections }

  for (const section of Object.keys(sections) as (keyof CharacterPayloads)[]) {
    filled[section] = { ...sections[section], ...syntheticHeader }
  }

  return filled
}

const sections = readSections()
const character = {
  serverId: String(sections.basic.serverId),
  characterId: String(sections.basic.characterId)
}
const basic = {
  characterName: String(sections.basic.characterName),
  adventureName: '합성모험단',
  level: Number(sections.basic.level),
  jobId: String(sections.basic.jobId),
  jobGrowId: String(sections.basic.jobGrowId),
  jobName: String(sections.basic.jobName),
  jobGrowName: String(sections.basic.jobGrowName),
  fame: 60_000,
  guildId: null,
  guildName: null
}
const engine = { package: 'dnfscore-native 0.4.2', rulesRev: 'rev14', bundleId: 'phase32-rev14d' }
const firstAt = new Date('2026-11-12T13:00:00Z')
const secondAt = new Date('2026-11-19T13:00:00Z')
// 기본 정보와 점수는 firstAt 뒤로 그대로이고 섹션만 이때 바뀐 스냅샷이다.
const sectionChangedAt = new Date('2026-11-12T20:00:00Z')

const storedHistory: StoredCharacterHistory = {
  basics: [
    { ...basic, observedAt: firstAt, lastSeenAt: firstAt },
    { ...basic, fame: 61_000, observedAt: secondAt, lastSeenAt: new Date('2026-11-20T01:00:00Z') }
  ],
  scores: [{ observedAt: firstAt, kind: 'equipment', score: 1741, engine, approximate: null }],
  sectionChanges: [
    { section: 'avatar', observedAt: firstAt },
    { section: 'equipment', observedAt: firstAt },
    { section: 'equipment', observedAt: secondAt }
  ]
}

const nameChangeEvents: TimelineEventRow[] = [
  {
    code: 102,
    occurredAt: new Date('2026-11-15T03:00:00Z'),
    name: '캐릭터명 변경',
    raidName: null,
    data: { beforeName: '예전이름', afterName: '지금이름' }
  },
  {
    code: 105,
    occurredAt: new Date('2026-11-16T03:00:00Z'),
    name: '모험단명 변경',
    raidName: null,
    data: { beforeName: '예전모험단', afterName: '합성모험단' }
  },
  // 이름이 없는 기록은 목록에 넣지 않는다.
  {
    code: 102,
    occurredAt: new Date('2026-11-17T03:00:00Z'),
    name: '캐릭터명 변경',
    raidName: null,
    data: {}
  }
]

function snapshotOf(
  score: StoredCharacterHistorySnapshot['score']
): StoredCharacterHistorySnapshot {
  return {
    observedAt: sectionChangedAt,
    basic: { ...basic, observedAt: firstAt, lastSeenAt: sectionChangedAt },
    score,
    sections: toSectionBodies(sections)
  }
}

function repository(
  overrides: Partial<CharacterHistoryRepository> = {}
): CharacterHistoryRepository {
  return {
    readHistory: async () => storedHistory,
    readSnapshot: async () => snapshotOf(null),
    readNameChangeEvents: async () => nameChangeEvents,
    readSections: async () => [],
    ...overrides
  }
}

async function listen(
  options: Pick<
    ApiHttpAppOptions,
    | 'characterHistory'
    | 'details'
    | 'recordCharacterBasic'
    | 'timelineRequests'
    | 'reactivateCharacter'
    | 'rankingStats'
  > = {
    details: { fetchDetails: unused, catalog: new CatalogService(unused) }
  }
): Promise<{ app: HttpAppHandle; origin: string }> {
  const { app } = await createApiHttpApp({
    search: { searchCharacters: unused },
    todayGrade: { fetchShopGrade: unused },
    writeAccessLog: () => undefined,
    ...options
  })
  await app.listen(0, '127.0.0.1')

  return { app, origin: await app.getUrl() }
}

const historyPath = `/characters/${character.serverId}/${character.characterId}/history`

async function getJson(origin: string, path: string) {
  const response = await fetch(new URL(path, origin))

  return { status: response.status, body: await response.json() }
}

test('history는 기본 정보, 점수, 섹션별 변경 시각을 주고 타임라인의 이름 변경을 바꾸기 전과 후로 준다', async (t) => {
  const { app, origin } = await listen({
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    characterHistory: repository(),
    timelineRequests: memoryTimelineRequests().repository
  })
  t.after(() => app.close())

  const { status, body } = await getJson(origin, historyPath)

  const firstTime = firstAt.toISOString()

  assert.equal(status, 200)
  assert.deepEqual(body, {
    lastSeenAt: '2026-11-20T01:00:00.000Z',
    basics: [
      { ...basic, observedAt: firstAt.toISOString() },
      { ...basic, fame: 61_000, observedAt: secondAt.toISOString() }
    ],
    scores: [
      {
        observedAt: firstAt.toISOString(),
        calculator: 'equipment',
        value: 1741,
        approximate: null,
        versions: engine
      }
    ],
    sectionChanges: {
      avatar: [firstAt.toISOString()],
      equipment: [firstAt.toISOString(), secondAt.toISOString()]
    },
    nameChanges: [
      { kind: 'character', at: '2026-11-15T03:00:00.000Z', before: '예전이름', after: '지금이름' },
      {
        kind: 'adventure',
        at: '2026-11-16T03:00:00.000Z',
        before: '예전모험단',
        after: '합성모험단'
      }
    ],
    changes: [
      {
        observedAt: firstTime,
        first: true,
        setPoint: null,
        mistLevel: null,
        items: [],
        skillCode: null,
        avatarChanges: [],
        oathChanges: []
      }
    ]
  })
})

test('이력이 없으면 history를 다시 조회해도 빈 목록이고 snapshot은 404이며 수집을 요청하지 않는다', async (t) => {
  const timeline = memoryTimelineRequests()
  const { app, origin } = await listen({
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    characterHistory: repository({
      readHistory: async () => ({ basics: [], scores: [], sectionChanges: [] }),
      readSnapshot: async () => null,
      readNameChangeEvents: async () => []
    }),
    timelineRequests: timeline.repository
  })
  t.after(() => app.close())

  const history = await getJson(origin, historyPath)
  const snapshot = await getJson(origin, `${historyPath}/snapshot?at=2026-11-13T00:00:00Z`)

  assert.deepEqual(history, {
    status: 200,
    body: {
      lastSeenAt: null,
      basics: [],
      scores: [],
      sectionChanges: {},
      nameChanges: [],
      changes: []
    }
  })
  assert.deepEqual(await getJson(origin, historyPath), history)
  assert.deepEqual(timeline.inserted, [])
  assert.equal(snapshot.status, 404)
  assert.equal(snapshot.body.error.code, 'CHARACTER_NOT_FOUND')
})

test('DB 설정이 없는 API는 history에 빈 목록, snapshot에 404를 준다', async (t) => {
  const { app, origin } = await listen()
  t.after(() => app.close())

  const history = await getJson(origin, historyPath)
  const snapshot = await getJson(origin, `${historyPath}/snapshot?at=2026-11-13T00:00:00Z`)

  assert.deepEqual(history.body, {
    lastSeenAt: null,
    basics: [],
    scores: [],
    sectionChanges: {},
    nameChanges: [],
    changes: []
  })
  assert.equal(snapshot.status, 404)
})

test('snapshot의 at이 없거나 ISO 시각이 아니면 400 INVALID_CHARACTER_QUERY이고 저장소를 읽지 않는다', async (t) => {
  const { app, origin } = await listen({
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    characterHistory: repository({ readSnapshot: unused })
  })
  t.after(() => app.close())

  for (const query of [
    '',
    '?at=',
    '?at=2026-11-13',
    '?at=yesterday',
    '?at=2026-11-13T00:00:00Z&at=2026-11-14T00:00:00Z'
  ]) {
    const { status, body } = await getJson(origin, `${historyPath}/snapshot${query}`)

    assert.equal(status, 400, query)
    assert.equal(body.error.code, 'INVALID_CHARACTER_QUERY', query)
  }
})

test('snapshot은 받은 시각까지 저장한 본문으로 지금 상세 조회와 같은 응답을 만들고 점수는 다시 계산하지 않고 이력 값을 쓴다', async (t) => {
  const requested: Date[] = []
  const history = await listen({
    details: { fetchDetails: unused, catalog: new CatalogService(async () => new Map()) },
    characterHistory: repository({
      readSnapshot: async (_character, at) => {
        requested.push(at)

        return snapshotOf({
          observedAt: firstAt,
          kind: 'equipment',
          score: 1741,
          engine,
          approximate: null
        })
      }
    })
  })
  t.after(() => history.app.close())
  const detail = await listen({
    details: {
      fetchDetails: async () => sections,
      catalog: new CatalogService(async () => new Map())
    }
  })
  t.after(() => detail.app.close())

  const snapshot = await getJson(
    history.origin,
    `${historyPath}/snapshot?at=2026-11-13T09:00:00%2B09:00`
  )
  const current = await getJson(
    detail.origin,
    `/characters/${character.serverId}/${character.characterId}`
  )

  assert.equal(snapshot.status, 200)
  assert.deepEqual(requested, [new Date('2026-11-13T00:00:00Z')])
  const { freshness, sections: metadata, card, ...content } = snapshot.body
  const {
    freshness: _freshness,
    sections: _metadata,
    card: currentCard,
    ...currentContent
  } = current.body
  assert.deepEqual(content, currentContent)
  assert.equal(freshness.lastSuccessfulFetchAt, sectionChangedAt.toISOString())
  assert.deepEqual(metadata.equipment, {
    revision: 1,
    contentUpdatedAt: sectionChangedAt.toISOString(),
    lastSuccessfulFetchAt: sectionChangedAt.toISOString()
  })
  assert.deepEqual(Object.keys(metadata), Object.keys(current.body.sections))
  assert.equal(card.role, currentCard.role)
  assert.deepEqual(card.score, {
    calculator: 'equipment',
    value: 1741,
    skipped: null,
    approximate: null,
    versions: engine
  })
})

test('근사값으로 저장한 점수 이력은 snapshot card.score에서 점수 없이 건너뛴 이유와 근사값으로, history 점수 목록에서는 근사값과 근사 방식으로 준다', async (t) => {
  const approximate = {
    source: 'legacy_fusion_policy_a',
    warning: '근사값, 1% 밖일 가능성 높음: 판정 불가',
    skipped: { kind: 'resolution', message: '판정 불가' }
  }
  const approximateScore = {
    observedAt: secondAt,
    kind: 'equipment',
    score: 1650,
    engine,
    approximate
  }
  const { app, origin } = await listen({
    details: { fetchDetails: unused, catalog: new CatalogService(async () => new Map()) },
    characterHistory: repository({
      readHistory: async () => ({
        ...storedHistory,
        scores: [...storedHistory.scores, approximateScore]
      }),
      readSnapshot: async () => snapshotOf(approximateScore)
    })
  })
  t.after(() => app.close())

  const snapshot = await getJson(origin, `${historyPath}/snapshot?at=2026-11-20T00:00:00Z`)
  const history = await getJson(origin, historyPath)

  assert.equal(snapshot.status, 200)
  assert.deepEqual(snapshot.body.card.score, {
    calculator: 'equipment',
    value: null,
    skipped: { kind: 'resolution', message: '판정 불가' },
    approximate: {
      value: 1650,
      source: 'legacy_fusion_policy_a',
      warning: '근사값, 1% 밖일 가능성 높음: 판정 불가'
    },
    versions: engine
  })
  assert.equal(history.status, 200)
  assert.deepEqual(history.body.scores, [
    {
      observedAt: firstAt.toISOString(),
      calculator: 'equipment',
      value: 1741,
      approximate: null,
      versions: engine
    },
    {
      observedAt: secondAt.toISOString(),
      calculator: 'equipment',
      value: 1650,
      approximate: { source: 'legacy_fusion_policy_a' },
      versions: engine
    }
  ])
})

test('점수 이력이 없는 시각의 snapshot은 card.score가 null이다', async (t) => {
  const { app, origin } = await listen({
    details: { fetchDetails: unused, catalog: new CatalogService(async () => new Map()) },
    characterHistory: repository()
  })
  t.after(() => app.close())

  const { status, body } = await getJson(origin, `${historyPath}/snapshot?at=2026-11-13T00:00:00Z`)

  assert.equal(status, 200)
  assert.equal(body.card.score, null)
})

test('history는 코드만 바뀐 스킬 이력을 걸러내고 같은 시각의 장비 변경과 실제 스킬 변경을 유지한다', async (t) => {
  const bodies = toSectionBodies(sections)
  const equipment = bodies.equipment.equipment as Record<string, unknown>[]
  const refinedEquipment = equipment.map((item) =>
    item.slotId === 'WEAPON' ? { ...item, refine: 8 } : item
  )
  const refined = { ...bodies.equipment, equipment: refinedEquipment }
  const engineChangedAt = new Date('2026-11-15T13:00:00Z')
  const skillChangedAt = new Date('2026-11-20T00:00:00Z')
  const style = { active: [{ skillId: 'skill-a', level: 10 }], passive: [] }
  const requestedSections: (readonly string[])[] = []
  const { app, origin } = await listen({
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    characterHistory: repository({
      readHistory: async () => ({
        ...storedHistory,
        sectionChanges: [
          ...storedHistory.sectionChanges,
          { section: 'skill_style', observedAt: firstAt },
          { section: 'skill_style', observedAt: sectionChangedAt },
          { section: 'skill_style', observedAt: secondAt },
          { section: 'skill_style', observedAt: skillChangedAt }
        ],
        scores: [
          { observedAt: firstAt, kind: 'equipment', score: 1741, engine, approximate: null },
          {
            observedAt: engineChangedAt,
            kind: 'equipment',
            score: 1741,
            engine: { ...engine, bundleId: 'phase33-rev15a' },
            approximate: null
          }
        ]
      }),
      readSections: async (_character, requested) => {
        requestedSections.push(requested)

        return [
          {
            section: 'equipment',
            observedAt: firstAt,
            data: bodies.equipment,
            skillCodeOnly: false
          },
          {
            section: 'mist_assimilation',
            observedAt: firstAt,
            data: bodies.mist_assimilation,
            skillCodeOnly: false
          },
          {
            section: 'skill_style',
            observedAt: firstAt,
            data: { skill: { hash: 'skill-1', style } },
            skillCodeOnly: false
          },
          {
            section: 'mist_assimilation',
            observedAt: sectionChangedAt,
            data: { mistAssimilation: { level: 101 } },
            skillCodeOnly: false
          },
          {
            section: 'skill_style',
            observedAt: sectionChangedAt,
            data: { skill: { hash: 'skill-2', style } },
            skillCodeOnly: true
          },
          { section: 'equipment', observedAt: secondAt, data: refined, skillCodeOnly: false },
          {
            section: 'skill_style',
            observedAt: secondAt,
            data: { skill: { hash: 'skill-3', style } },
            skillCodeOnly: true
          },
          {
            section: 'skill_style',
            observedAt: skillChangedAt,
            data: { skill: { hash: 'skill-4', style: { ...style, active: [] } } },
            skillCodeOnly: false
          }
        ]
      }
    })
  })
  t.after(() => app.close())

  const { body } = await getJson(origin, historyPath)

  const firstTime = firstAt.toISOString()
  const secondTime = secondAt.toISOString()
  const skillChangedTime = skillChangedAt.toISOString()

  assert.deepEqual(body.sectionChanges.skill_style, [firstTime, skillChangedTime])
  assert.deepEqual(body.sectionChanges.equipment, [firstTime, secondTime])
  assert.equal(requestedSections.length, 1)
  assert.deepEqual(
    new Set(requestedSections[0]),
    new Set(['equipment', 'creature', 'mist_assimilation', 'avatar', 'oath', 'skill_style'])
  )
  assert.deepEqual(body.changes, [
    {
      observedAt: firstTime,
      first: true,
      setPoint: 2615,
      mistLevel: 100,
      items: [],
      skillCode: 'skill-1',
      avatarChanges: [],
      oathChanges: []
    },
    {
      observedAt: secondTime,
      first: false,
      setPoint: 2615,
      mistLevel: 101,
      skillCode: 'skill-3',
      avatarChanges: [],
      oathChanges: [],
      items: [
        {
          kind: 'equipment',
          slotId: 'WEAPON',
          slotName: '무기',
          itemId: '89c42c1d02e6749244ce518e9b34e1c7',
          itemName: '재앙의 송곳니',
          itemRarity: '태초',
          replaced: null,
          fields: [{ field: 'refine', name: null, before: 0, after: 8 }]
        }
      ]
    },
    {
      observedAt: skillChangedTime,
      first: false,
      setPoint: 2615,
      mistLevel: 101,
      items: [],
      skillCode: 'skill-4',
      avatarChanges: [],
      oathChanges: []
    }
  ])
})

const detailPath = `/characters/${character.serverId}/${character.characterId}`

test('상세 조회로 비활성 표시가 풀릴 때만 조건 검색의 인원을 다시 센다', async (t) => {
  let inactive = true
  let counts = 0
  const { app, origin } = await listen({
    details: {
      fetchDetails: async () => sections,
      catalog: new CatalogService(async () => new Map())
    },
    reactivateCharacter: async ({ serverId, characterId }) => {
      if (!inactive || serverId !== character.serverId || characterId !== character.characterId) {
        return false
      }
      inactive = false

      return true
    },
    rankingStats: {
      ...emptyRankingStatsRepository,
      countFameRanking: async () => {
        counts++

        if (inactive) {
          return 0
        }

        return 1
      },
      readFameRanking: async () => [
        {
          ...character,
          ...basic,
          fetchedAt: firstAt,
          dealerSkillLearned: null,
          score: null,
          equipmentSet: null,
          oathSet: null
        }
      ]
    }
  })
  t.after(() => app.close())

  const ranking = '/rankings/fame?fameFrom=60000'
  assert.deepEqual((await getJson(origin, ranking)).body, { characters: [], pageCount: 0 })
  assert.equal((await getJson(origin, detailPath)).status, 200)
  const { body } = await getJson(origin, ranking)
  assert.equal(body.pageCount, 1)
  assert.equal(body.characters[0].characterId, character.characterId)
  assert.equal((await getJson(origin, detailPath)).status, 200)
  assert.deepEqual((await getJson(origin, ranking)).body, body)
  assert.equal(counts, 2)
})

test('활성 복구에 실패해도 상세를 반환하고 캐시로 다시 조회할 때 복구를 재시도한다', async (t) => {
  let attempts = 0
  let fetches = 0
  const { app, origin } = await listen({
    details: {
      fetchDetails: async () => {
        fetches++

        return sections
      },
      catalog: new CatalogService(async () => new Map())
    },
    reactivateCharacter: async () => {
      attempts++
      if (attempts === 1) {
        throw new Error('database down')
      }

      return true
    }
  })
  t.after(() => app.close())

  const initial = await getJson(origin, detailPath)
  assert.equal(initial.status, 200)
  assert.deepEqual(await getJson(origin, detailPath), initial)
  assert.equal(attempts, 2)
  assert.equal(fetches, 1)
})

test('카드 조회는 오래된 이력도 기본 정보와 점수로 읽고 공용 아이템을 요청하지 않는다', async (t) => {
  const score = { observedAt: firstAt, kind: 'equipment', score: 1741, engine, approximate: null }
  let itemRequests = 0
  const { app, origin } = await listen({
    details: {
      fetchDetails: unused,
      catalog: new CatalogService(async () => {
        itemRequests++

        return new Map()
      })
    },
    characterHistory: repository({
      readSnapshot: async (identity) =>
        identity.characterId === character.characterId ? snapshotOf(score) : null
    })
  })
  t.after(() => app.close())

  const stored = await getJson(origin, `${detailPath}/card`)
  const missing = await getJson(origin, `/characters/${character.serverId}/missing-character/card`)

  assert.equal(stored.status, 200)
  const { summary } = stored.body
  assert.deepEqual(Object.keys(summary).sort(), ['card', 'character'])
  assert.equal(summary.character.characterName, basic.characterName)
  assert.equal(summary.character.fame, 60_000)
  assert.equal(summary.card.role, 'dealer')
  assert.deepEqual(summary.card.score, {
    calculator: 'equipment',
    value: 1741,
    skipped: null,
    approximate: null,
    versions: engine
  })
  assert.deepEqual(missing, { status: 200, body: { summary: null } })
  assert.equal(itemRequests, 0)
})

test('일반 상세 조회는 새로운 API에서도 신선한 전체 이력을 다시 쓰지 않고 사용하고 강제 갱신은 Neople에서 받는다', async (t) => {
  const recordedAt = new Date()
  const snapshot = snapshotOf(null)
  let fetches = 0
  let writes = 0
  const timeline = memoryTimelineRequests()
  const viewed: (typeof character)[] = []
  const { app, origin } = await listen({
    reactivateCharacter: async (identity) => {
      viewed.push(identity)

      return viewed.length === 1
    },
    details: {
      catalog: new CatalogService(async () => new Map()),
      fetchDetails: async () => {
        fetches++

        return { ...sections, basic: { ...sections.basic, fame: 62_000 } }
      }
    },
    recordCharacterBasic: async () => {
      writes++
    },
    characterHistory: repository({
      readSnapshot: async () => ({
        ...snapshot,
        observedAt: recordedAt,
        basic: { ...snapshot.basic, lastSeenAt: recordedAt }
      })
    }),
    timelineRequests: timeline.repository
  })
  t.after(() => app.close())

  const initial = await getJson(origin, detailPath)
  assert.equal(initial.status, 200)
  assert.equal(initial.body.character.fame, 60_000)
  assert.deepEqual(initial.body.freshness, {
    lastSuccessfulFetchAt: recordedAt.toISOString(),
    expiresAt: new Date(recordedAt.getTime() + 60 * 60_000).toISOString()
  })
  assert.equal(fetches, 0)
  assert.equal(writes, 0)
  assert.deepEqual(timeline.inserted, [])
  assert.deepEqual(viewed, [character])

  const refreshed = await fetch(new URL(`${detailPath}/refresh`, origin), { method: 'POST' })
  assert.equal(refreshed.status, 200)
  assert.equal((await refreshed.json()).character.fame, 62_000)
  assert.equal(fetches, 1)
  assert.equal(writes, 1)
  assert.deepEqual(viewed, [character, character])
  assert.deepEqual(timeline.inserted, [{ ...character, kind: 'sync', seasonId: 0 }])
})

test('저장한 상세가 불완전하거나 내용이 실제로 저장된 시각이 오래되면 Neople에서 받는다', async (t) => {
  const now = new Date()
  const snapshot = snapshotOf(null)
  for (const stored of [
    { ...snapshot, observedAt: now, sections: { equipment: snapshot.sections.equipment } },
    { ...snapshot, basic: { ...snapshot.basic, lastSeenAt: now } }
  ]) {
    let fetches = 0
    const { app, origin } = await listen({
      details: {
        catalog: new CatalogService(async () => new Map()),
        fetchDetails: async () => {
          fetches++

          return sections
        }
      },
      characterHistory: repository({ readSnapshot: async () => stored })
    })
    t.after(() => app.close())

    const detail = await getJson(origin, detailPath)
    assert.equal(detail.status, 200)
    assert.equal(fetches, 1)
  }
})

function failingFetch(kind: CharacterFailureKind) {
  return async (): Promise<never> => {
    throw new CharacterDetailFailure(kind)
  }
}

test('Neople이 점검으로 응답하지 않으면 상세 조회와 다시 받기가 저장한 마지막 상세를 snapshot과 같은 본문으로 주고 받은 시각은 마지막으로 확인한 시각이다', async (t) => {
  const lastSeenAt = new Date('2026-11-20T01:00:00Z')
  const readAt: Date[] = []
  const viewed: (typeof character)[] = []
  const { app, origin } = await listen({
    reactivateCharacter: async (identity) => {
      viewed.push(identity)

      return viewed.length === 1
    },
    details: {
      fetchDetails: failingFetch('unavailable'),
      catalog: new CatalogService(async () => new Map())
    },
    characterHistory: repository({
      readSnapshot: async (_character, at) => {
        readAt.push(at)
        const stored = snapshotOf(null)

        return { ...stored, basic: { ...stored.basic, lastSeenAt } }
      }
    })
  })
  t.after(() => app.close())
  const requestedAt = Date.now()

  const detail = await getJson(origin, detailPath)
  const refreshed = await fetch(new URL(`${detailPath}/refresh`, origin), { method: 'POST' })
  const snapshot = await getJson(origin, `${historyPath}/snapshot?at=2026-11-13T00:00:00Z`)

  const { freshness, ...stored } = detail.body
  const { freshness: snapshotFreshness, ...snapshotContent } = snapshot.body
  assert.equal(detail.status, 200)
  assert.deepEqual(stored, snapshotContent)
  assert.equal(freshness.lastSuccessfulFetchAt, lastSeenAt.toISOString())
  assert.equal(snapshotFreshness.lastSuccessfulFetchAt, sectionChangedAt.toISOString())
  assert.equal(refreshed.status, 200)
  assert.deepEqual(await refreshed.json(), detail.body)
  assert.deepEqual(viewed, [character, character])

  const [detailReadAt, refreshReadAt] = readAt
  assert.ok(detailReadAt !== undefined && detailReadAt.getTime() >= requestedAt)
  assert.ok(refreshReadAt !== undefined && refreshReadAt.getTime() >= requestedAt)
})

test('Neople 점검 중 저장한 상세가 없거나 DB를 읽지 못하면 상세 조회는 503 NEOPLE_UNAVAILABLE이다', async (t) => {
  for (const readSnapshot of [
    async () => null,
    async (): Promise<never> => {
      throw new Error('database down')
    }
  ]) {
    const { app, origin } = await listen({
      details: {
        fetchDetails: failingFetch('unavailable'),
        catalog: new CatalogService(async () => new Map())
      },
      characterHistory: repository({ readSnapshot })
    })
    t.after(() => app.close())

    const { status, body } = await getJson(origin, detailPath)

    assert.equal(status, 503)
    assert.equal(body.error.code, 'NEOPLE_UNAVAILABLE')
  }
})

test('오래된 이력이 있어도 점검이 아닌 Neople 오류는 그 오류를 준다', async (t) => {
  let snapshotReads = 0
  let reactivations = 0
  const { app, origin } = await listen({
    reactivateCharacter: async () => {
      reactivations++

      return true
    },
    details: { fetchDetails: failingFetch('api'), catalog: new CatalogService(unused) },
    characterHistory: repository({
      readSnapshot: async () => {
        snapshotReads++

        return snapshotOf(null)
      }
    })
  })
  t.after(() => app.close())

  const { status, body } = await getJson(origin, detailPath)

  assert.equal(status, 502)
  assert.equal(body.error.code, 'NEOPLE_API_ERROR')
  assert.equal(snapshotReads, 1)
  assert.equal(reactivations, 0)
})

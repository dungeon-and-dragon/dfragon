import assert from 'node:assert/strict'
import { setTimeout } from 'node:timers/promises'
import {
  createDatabaseClient,
  readAdventureCharacters,
  readDatabaseConfiguration,
  readGuild,
  recordCharacter,
  recordCharacterBasic,
  recordCharacterScore,
  recordItemDictionary,
  replaceTimelineRange
} from '@dfragon/database'
import { neopleCharacterImageUrl } from '@dfragon/neople'
import { emptySeasonActivity } from './dist/domain/adventure-guild/activity.js'
import {
  readAdventureActivity,
  readAdventureSeasonDays,
  readAdventureSeasonBackfill
} from './dist/infrastructure/database/adventure-activity.js'
import { SeasonBackfillService } from '@dfragon/server-core/application/character-timeline/index.js'
import { DatabaseSeasonBackfillRepository } from '@dfragon/server-core/infrastructure/database/index.js'
import { readAdventureTimeline } from './dist/infrastructure/database/adventure-timeline.js'
import { readAdventureWeeklyClears } from './dist/infrastructure/database/adventure-weekly.js'
import { CharacterSearchService } from './dist/application/character-search/service.js'
import { DatabaseCharacterSearchRepository } from './dist/infrastructure/database/character-search.js'
import {
  parseCharacterCandidatesQuery,
  parseCharacterSearchQuery
} from './dist/domain/character-search/query.js'

import { openContainerAdventureOwner } from './container-adventure-owner.mjs'

// 합성 캐릭터다. 여러 서버에 걸친 모험단과 길드, 명성이 없는 캐릭터와 기본 정보가 없는 캐릭터를 둔다.
const job = {
  level: 115,
  jobId: 'synthetic-job',
  jobGrowId: 'synthetic-grow',
  jobName: '귀검사(남)',
  jobGrowName: '眞 웨펀마스터'
}
const basic = (serverId, characterId, adventureName, fame, guildId, guildName) => ({
  ...job,
  serverId,
  characterId,
  characterName: `합성${characterId}`,
  adventureName,
  fame,
  guildId,
  guildName
})
const adventureName = '합성다서버모험단'
const guildId = 'synthetic-guild'
const client = createDatabaseClient(readDatabaseConfiguration(process.env))
let owned
try {
  for (const character of [
    basic('cain', 'adventure-low', adventureName, 50000, null, null),
    basic('siroco', 'adventure-high', adventureName, 70000, guildId, '합성길드'),
    basic('bakal', 'adventure-no-fame', adventureName, null, 'other-guild', '다른길드'),
    basic('hilder', 'guild-no-fame', '합성길드원모험단', null, guildId, '합성길드')
  ]) {
    await recordCharacterBasic(client, character)
  }
  await recordCharacter(client, {
    serverId: 'cain',
    characterId: 'adventure-no-basic',
    characterName: '합성기본없음',
    adventureName
  })
  // basic_fetched_at이 ms 단위라 이름을 바꾼 길드원이 확실히 가장 나중에 받은 행이 되게 한다.
  await setTimeout(5)
  await recordCharacterBasic(
    client,
    basic('cain', 'guild-renamed', '합성길드원모험단', 60001, guildId, '새합성길드')
  )

  const { id: adventureId } = await client.adventure.findFirstOrThrow({
    where: { name: adventureName },
    select: { id: true }
  })
  const adventure = await readAdventureCharacters(client, adventureId)
  assert.deepEqual(
    adventure.map(({ serverId, characterId, fame }) => `${serverId}/${characterId}:${fame}`),
    [
      'siroco/adventure-high:70000',
      'cain/adventure-low:50000',
      'bakal/adventure-no-fame:null',
      'cain/adventure-no-basic:null'
    ]
  )
  const [high] = adventure
  assert.ok(high.fetchedAt instanceof Date)
  assert.deepEqual(
    { ...high, fetchedAt: undefined },
    {
      ...basic('siroco', 'adventure-high', adventureName, 70000, guildId, '합성길드'),
      fetchedAt: undefined,
      dealerSkillLearned: null,
      score: null
    }
  )
  assert.deepEqual(adventure.at(-1), {
    serverId: 'cain',
    characterId: 'adventure-no-basic',
    characterName: '합성기본없음',
    adventureName,
    level: null,
    jobId: null,
    jobGrowId: null,
    jobName: null,
    jobGrowName: null,
    fame: null,
    guildId: null,
    guildName: null,
    fetchedAt: null,
    dealerSkillLearned: null,
    score: null
  })

  const guild = await readGuild(client, guildId)
  assert.equal(guild.guildName, '새합성길드')
  assert.deepEqual(
    guild.members.map(({ serverId, characterId }) => `${serverId}/${characterId}`),
    ['siroco/adventure-high', 'cain/guild-renamed', 'hilder/guild-no-fame']
  )

  assert.deepEqual(await readAdventureCharacters(client, '없는모험단'), [])
  assert.deepEqual(await readGuild(client, 'missing-guild'), { guildName: null, members: [] })

  // 합성 클리어다. 천해천 둘째 주 목요일 정오에 읽어 이번 주는 04-02 06:00부터다.
  const now = new Date('2026-04-02T12:00:00+09:00')
  const at = (time) => new Date(`2026-${time}+09:00`)
  const range = { start: at('03-01T00:00:00'), end: now }
  const raid = (code, time, raidName, data = {}) => ({
    code,
    occurredAt: at(time),
    name: '레이드',
    raidName,
    data
  })
  const michaela = { modeName: '미카엘라 : 종언서' }
  const legion = (time, regionName) => ({
    code: 209,
    occurredAt: at(time),
    name: '레기온',
    raidName: null,
    data: { regionName }
  })
  const item = (code, occurredAt, itemRarity, data = {}, itemId = null) => ({
    code,
    occurredAt,
    name: '합성',
    itemId,
    itemName: null,
    itemRarity,
    data
  })
  const unfilledSetEntry = {
    itemTypeDetail: null,
    itemRarity: null,
    setItemId: null,
    setItemName: null
  }
  // 합성 아이템 사전이다. 천해천은 사전의 115레벨 장비만 아이템으로 세고, 칭호(액세서리, 레벨 1)는 뺀다.
  await recordItemDictionary(client, [
    { ...unfilledSetEntry, itemId: 'synthetic-armor-115', availableLevel: 115, itemType: '방어구' },
    { ...unfilledSetEntry, itemId: 'synthetic-title', availableLevel: 1, itemType: '액세서리' }
  ])
  const clears = [
    [
      { serverId: 'siroco', characterId: 'adventure-high' },
      [
        raid(201, '04-02T05:59:00', '무너진 성자 미카엘라', michaela),
        raid(210, '04-02T06:00:00', '디레지에 레이드', { modeName: '디레지에 : 악연', hard: true }),
        raid(201, '04-02T06:30:00', '합성 목록 밖 레이드')
      ],
      [
        item(505, at('04-02T10:00:00'), '태초', {}, 'synthetic-armor-115'),
        item(504, at('04-02T10:10:00'), '레전더리', {}, 'synthetic-title'),
        item(557, at('04-02T10:20:00'), '태초', {}, 'synthetic-oath'),
        item(402, at('04-02T11:00:00'), '에픽', {
          before: 0,
          after: 12,
          result: false,
          safe: false
        })
      ]
    ],
    [
      { serverId: 'cain', characterId: 'adventure-low' },
      [legion('04-02T07:00:00', '아포칼립스')],
      []
    ],
    [
      { serverId: 'hilder', characterId: 'guild-no-fame' },
      [raid(201, '04-02T08:00:00', '무너진 성자 미카엘라', michaela)],
      [item(505, at('04-02T09:00:00'), '신화')]
    ]
  ]
  for (const [character, events, items] of clears) {
    await replaceTimelineRange(client, character, range, events, items, [])
  }
  // migration이 채운 것처럼 모험단 캐릭터는 중천 시작부터 정기 동기화로 받은 것으로 둔다.
  const recordSyncedFrom = (characterId, syncedFrom) =>
    client.$executeRaw`UPDATE timeline_sync_state SET synced_from = ${syncedFrom} WHERE character_id = ${characterId}`
  const collectionStart = new Date('2025-01-09T06:00:00+09:00')
  for (const { serverId, characterId } of adventure) {
    await client.$executeRaw`INSERT INTO timeline_sync_state (server_id, character_id) VALUES (${serverId}, ${characterId}) ON CONFLICT DO NOTHING`
    await recordSyncedFrom(characterId, collectionStart)
  }

  const oldCharacter = { serverId: 'siroco', characterId: 'adventure-high' }
  const reinforcedAt = new Date('2024-01-10T12:00:00+09:00')
  const oldItem = (code, occurredAt) => ({
    ...oldCharacter,
    ...item(code, occurredAt, '에픽', { before: 11, after: 12, result: true, safe: false })
  })

  const reinforcement = oldItem(401, reinforcedAt)
  const renamedAt = new Date('2024-01-10T03:00:00Z')
  const adventureRenamedAt = new Date('2024-01-11T03:00:00Z')

  await client.timelineItem.create({ data: reinforcement })
  await client.timelineEvent.createMany({
    data: [
      {
        ...oldCharacter,
        code: 102,
        occurredAt: renamedAt,
        name: '캐릭터명 변경',
        data: { beforeName: '이전이름', afterName: high.characterName }
      },
      {
        ...oldCharacter,
        code: 105,
        occurredAt: adventureRenamedAt,
        name: '모험단명 변경',
        data: { beforeName: '이전모험단', afterName: adventureName }
      }
    ]
  })

  const timelineRows = async (query) => {
    const { page } = await readAdventureTimeline(client, adventureId, query)

    return page.items.map((row) => [row.characterId, row.type, row.occurredAt.toISOString()])
  }
  const timelineCharacter = 'adventure-high'
  const timelineRow = (type, occurredAt) => [timelineCharacter, type, occurredAt.toISOString()]
  const amplified = timelineRow('enhancement', at('04-02T11:00:00'))
  const oathDrop = timelineRow('acquisition', at('04-02T10:20:00'))
  const armorDrop = timelineRow('acquisition', at('04-02T10:00:00'))
  const raidClears = [
    timelineRow('clear', at('04-02T06:30:00')),
    timelineRow('clear', at('04-02T06:00:00')),
    timelineRow('clear', at('04-02T05:59:00'))
  ]
  const backfilled = timelineRow('enhancement', reinforcedAt)

  assert.deepEqual(await timelineRows({}), [
    amplified,
    oathDrop,
    armorDrop,
    ...raidClears,
    backfilled
  ])
  assert.deepEqual(await timelineRows({ kind: 'enhancement' }), [amplified, backfilled])
  assert.deepEqual(await timelineRows({ kind: 'acquisition' }), [oathDrop, armorDrop])
  assert.deepEqual(await timelineRows({ kind: 'clear' }), raidClears)
  assert.deepEqual(
    await timelineRows({
      before: { occurredAt: at('04-02T10:20:00'), source: 'item', id: 10n ** 17n }
    }),
    [armorDrop, ...raidClears, backfilled]
  )

  const weekly = await readAdventureWeeklyClears(client, adventureId, now)
  const fixedClearNames = [
    { kind: 'raid', name: '디레지에 레이드' },
    { kind: 'raid', name: '무너진 성자 미카엘라' },
    { kind: 'legion', name: '아포칼립스' }
  ]
  assert.deepEqual(weekly.clearNames, fixedClearNames)
  assert.deepEqual(
    weekly.characters.map(({ characterId, weeklyClears }) => [characterId, weeklyClears]),
    [
      ['adventure-high', [{ kind: 'raid', name: '디레지에 레이드' }]],
      ['adventure-low', [{ kind: 'legion', name: '아포칼립스' }]],
      ['adventure-no-fame', []],
      ['adventure-no-basic', []]
    ]
  )
  const { dealerSkillLearned, ...noBasic } = adventure.at(-1)
  assert.deepEqual(weekly.characters.at(-1), {
    ...noBasic,
    role: null,
    equipmentSet: null,
    oathSet: null,
    setupWarnings: [],
    weeklyClears: []
  })
  assert.deepEqual(await readAdventureWeeklyClears(client, 0n, now), {
    clearNames: fixedClearNames,
    characters: []
  })

  const seasonIds = [5, 6, 7, 8, 9, 10, 11]
  const activity = await readAdventureActivity(client, adventureId, undefined, now)
  assert.deepEqual(
    activity.characters.map(({ characterId }) => characterId),
    adventure.map(({ characterId }) => characterId)
  )
  assert.deepEqual(
    activity.activity.seasons.map(({ id, available }) => [id, available]),
    seasonIds.map((id) => [id, id === 10 || id === 11])
  )
  const seasonActivity = {
    summary: {
      raids: [
        {
          name: '무너진 성자 미카엘라 (일반)',
          raid: '무너진 성자 미카엘라',
          stage: '일반',
          count: 1,
          hard: 0,
          normal: 1,
          releasedAt: at('04-02T05:59:00')
        },
        {
          name: '디레지에 레이드 (하드)',
          raid: '디레지에 레이드',
          stage: '하드',
          count: 1,
          hard: 1,
          normal: 0,
          releasedAt: at('04-02T06:00:00')
        },
        {
          name: '합성 목록 밖 레이드',
          raid: '합성 목록 밖 레이드',
          stage: null,
          count: 1,
          hard: 0,
          normal: 1,
          releasedAt: at('04-02T06:30:00')
        }
      ],
      legions: [{ name: '아포칼립스', count: 1, releasedAt: at('04-02T07:00:00') }],
      items: { legendary: 0, epic: 0, primeval: 1, mythic: 0 },
      oaths: { legendary: 0, epic: 0, primeval: 1 },
      enhancement: {
        ...emptySeasonActivity().summary.enhancement,
        attempts: 1,
        amplify: [{ target: 12, attempts: 1, successes: 0 }]
      }
    },
    days: [
      {
        date: '2026-04-01',
        raid: 1,
        legion: 0,
        item: 0,
        enhance: 0,
        primeval: false,
        mythic: false,
        highEnhancement: false,
        oath: 0,
        oathPrimeval: false
      },
      {
        date: '2026-04-02',
        raid: 2,
        legion: 1,
        item: 1,
        enhance: 1,
        primeval: true,
        mythic: false,
        highEnhancement: true,
        oath: 1,
        oathPrimeval: true
      }
    ]
  }
  assert.deepEqual(activity.activity, {
    seasons: activity.activity.seasons,
    season: {
      id: 11,
      startsAt: new Date('2026-03-26T06:00:00+09:00'),
      endsAt: null,
      timelineStartsAt: new Date('2026-03-26T06:00:00+09:00')
    },
    ...seasonActivity
  })
  const emptyActivity = async (name, seasonId) => {
    const group = await client.adventure.findFirst({ where: { name }, select: { id: true } })
    const read = await readAdventureActivity(client, group?.id ?? 0n, seasonId, now)

    return {
      season: read.activity.season,
      summary: read.activity.summary,
      days: read.activity.days
    }
  }
  assert.deepEqual(await emptyActivity('없는모험단', undefined), {
    season: activity.activity.season,
    ...emptySeasonActivity()
  })
  assert.deepEqual(await emptyActivity(adventureName, 10), {
    season: {
      id: 10,
      startsAt: new Date('2025-01-09T06:00:00+09:00'),
      endsAt: new Date('2026-03-26T06:00:00+09:00'),
      timelineStartsAt: new Date('2025-01-09T06:00:00+09:00')
    },
    ...emptySeasonActivity()
  })
  // 기존에 모두 받은 귀환도 새로 열리거나 다음 수집 대상에 들어가지 않는다.
  const kst = (time) => new Date(`${time}+09:00`)
  const backfilledUntil = kst('2022-03-17T05:59:00')
  const completed = adventure.map(({ serverId, characterId }) => ({
    serverId,
    characterId,
    seasonId: 7,
    backfilledUntil,
    completedAt: now
  }))
  await client.timelineSeasonBackfill.createMany({ data: completed })
  for (const id of [5, 6, 7, 8, 9, 12]) {
    assert.equal(await readAdventureActivity(client, adventureId, id, now), undefined)
    assert.equal(await readAdventureSeasonDays(client, adventureId, id, now), undefined)
    assert.equal(await readAdventureSeasonBackfill(client, adventureId, id, now), undefined)
  }

  // 중천 타임라인만 합성 응답으로 채우고 진행률, 집계와 일별 조회는 실제 DB를 사용한다.
  const seasonRows = {
    events: [
      {
        ...raid(201, '04-01T12:00:00', '합성 중천 레이드'),
        occurredAt: kst('2025-05-01T12:00:00')
      },
      { ...legion('04-01T12:00:00', '합성 중천 레기온'), occurredAt: kst('2025-05-01T13:00:00') }
    ],
    items: [
      item(505, kst('2025-05-01T14:00:00'), '태초', {}, 'synthetic-armor-115'),
      item(402, kst('2025-05-01T15:00:00'), '에픽', { before: 9, after: 10, result: true })
    ]
  }
  const fetched = []
  const seasonBackfill = new SeasonBackfillService(
    new DatabaseSeasonBackfillRepository(client),
    async (character, range) => {
      fetched.push(range)
      if (character.characterId !== 'adventure-high') {
        return { events: [], items: [] }
      }
      const inRange = ({ occurredAt }) => occurredAt >= range.start && occurredAt <= range.end

      return {
        events: seasonRows.events.filter(inRange),
        items: seasonRows.items.filter(inRange)
      }
    },
    { lookup: async () => new Map() }
  )
  const collected = await readAdventureSeasonBackfill(client, adventureId, 10, now)
  assert.deepEqual(
    [collected.season.available, collected.season.backfill, collected.jobs],
    [true, { done: 0, total: 0 }, []]
  )
  // 최근 7일만 처음 받은 캐릭터는 진행 중인 시즌을 처음 받은 시각 직전 분까지 받아야 하고, 시즌은 받은 만큼 집계해 열려 있다.
  await recordSyncedFrom('adventure-low', at('03-30T12:00:00'))
  const recent = await readAdventureSeasonBackfill(client, adventureId, 11, now)
  assert.deepEqual([recent.season.available, recent.season.backfill], [true, { done: 0, total: 1 }])
  assert.deepEqual(recent.jobs, [
    {
      character: { serverId: 'cain', characterId: 'adventure-low' },
      seasonId: 11,
      range: { start: at('03-26T06:00:00'), end: at('03-30T11:59:00') }
    }
  ])
  await recordSyncedFrom('adventure-low', collectionStart)
  await recordSyncedFrom('adventure-high', at('03-26T06:00:00'))
  const missing = await readAdventureSeasonBackfill(client, adventureId, 10, now)
  assert.equal(missing.jobs.length, 1)
  assert.deepEqual(missing.season.backfill, { done: 0, total: 5 })
  await seasonBackfill.backfill(missing.jobs[0])
  assert.equal(fetched.length, 5)

  const returned = await readAdventureActivity(client, adventureId, 10, now)
  assert.deepEqual(
    returned.activity.seasons
      .filter(({ id }) => id < 10)
      .map(({ id, available, backfill }) => [id, available, backfill]),
    [5, 6, 7, 8, 9].map((id) => [id, false, undefined])
  )
  const returnedActivity = {
    summary: {
      raids: [
        {
          name: '합성 중천 레이드',
          raid: '합성 중천 레이드',
          stage: null,
          count: 1,
          hard: 0,
          normal: 1,
          releasedAt: kst('2025-05-01T12:00:00')
        }
      ],
      legions: [{ name: '합성 중천 레기온', count: 1, releasedAt: kst('2025-05-01T13:00:00') }],
      items: { legendary: 0, epic: 0, primeval: 1, mythic: 0 },
      oaths: { legendary: 0, epic: 0, primeval: 0 },
      enhancement: {
        ...emptySeasonActivity().summary.enhancement,
        attempts: 1,
        amplify: [{ target: 10, attempts: 1, successes: 1 }]
      }
    },
    days: [
      {
        date: '2025-05-01',
        raid: 1,
        legion: 1,
        item: 1,
        enhance: 1,
        primeval: true,
        mythic: false,
        highEnhancement: true,
        oath: 0,
        oathPrimeval: false
      }
    ]
  }
  assert.deepEqual(
    { summary: returned.activity.summary, days: returned.activity.days },
    returnedActivity
  )
  const finished = await readAdventureSeasonBackfill(client, adventureId, 10, now)
  assert.deepEqual(finished.jobs, [])
  assert.deepEqual(finished.season.backfill, { done: 5, total: 5 })
  assert.deepEqual(
    (await readAdventureSeasonDays(client, adventureId, 10, now)).days.find(
      ({ date }) => date === '2025-05-01'
    ),
    {
      date: '2025-05-01',
      raids: [
        {
          name: '합성 중천 레이드',
          raid: '합성 중천 레이드',
          stage: null,
          count: 1,
          hard: 0,
          normal: 1
        }
      ],
      legions: [{ name: '합성 중천 레기온', count: 1 }],
      items: [{ at: '2025-05-01T14:00:00+09:00', name: null, rarity: '태초' }],
      itemCounts: [],
      oaths: [],
      oathCounts: [],
      enhancements: [
        { at: '2025-05-01T15:00:00+09:00', kind: 'amplify', target: 10, success: true }
      ]
    }
  )

  // 다른 모험단(guild-no-fame)의 같은 날 기록은 빠지고, 05:59 레이드는 전날 상세에만 들어가는지 본다.
  const activityDay = {
    date: '2026-04-02',
    raids: [
      {
        name: '디레지에 레이드 (하드)',
        raid: '디레지에 레이드',
        stage: '하드',
        count: 1,
        hard: 1,
        normal: 0
      },
      {
        name: '합성 목록 밖 레이드',
        raid: '합성 목록 밖 레이드',
        stage: null,
        count: 1,
        hard: 0,
        normal: 1
      }
    ],
    legions: [{ name: '아포칼립스', count: 1 }],
    items: [{ at: '2026-04-02T10:00:00+09:00', name: null, rarity: '태초' }],
    itemCounts: [],
    oaths: [{ at: '2026-04-02T10:20:00+09:00', name: null, rarity: '태초' }],
    oathCounts: [],
    enhancements: [{ at: '2026-04-02T11:00:00+09:00', kind: 'amplify', target: 12, success: false }]
  }
  const seasonDays = await readAdventureSeasonDays(client, adventureId, 11, now)
  assert.deepEqual(
    seasonDays.days.find(({ date }) => date === '2026-04-02'),
    activityDay
  )
  assert.deepEqual(
    seasonDays.days.find(({ date }) => date === '2026-04-01'),
    {
      date: '2026-04-01',
      raids: [
        {
          name: '무너진 성자 미카엘라 (일반)',
          raid: '무너진 성자 미카엘라',
          stage: '일반',
          count: 1,
          hard: 0,
          normal: 1
        }
      ],
      legions: [],
      items: [],
      itemCounts: [],
      oaths: [],
      oathCounts: [],
      enhancements: []
    }
  )
  assert.deepEqual(await readAdventureSeasonDays(client, 0n, 11, now), {
    season: 11,
    days: []
  })

  // 같은 컨테이너에서 DB 설정으로 뜬 API를 불러 runtime 연결까지 확인한다.
  const get = async (path) => {
    const response = await fetch(new URL(path, 'http://127.0.0.1:3000'))
    assert.equal(response.status, 200, path)

    return response.json()
  }

  const history = await get('/characters/siroco/adventure-high/history')
  assert.deepEqual(history.nameChanges, [
    {
      kind: 'character',
      at: '2024-01-10T03:00:00.000Z',
      before: '이전이름',
      after: high.characterName
    },
    {
      kind: 'adventure',
      at: '2024-01-11T03:00:00.000Z',
      before: '이전모험단',
      after: adventureName
    }
  ])

  const guildAnswer = await get(`/guilds/${guildId}`)
  assert.equal(guildAnswer.guildName, '새합성길드')
  assert.equal(guildAnswer.memberCount, 3)
  assert.deepEqual(
    guildAnswer.members.map(({ characterId }) => characterId),
    ['adventure-high', 'guild-renamed', 'guild-no-fame']
  )
  const adventureAnswer = await get(`/adventures/${encodeURIComponent(adventureName)}/characters`)
  assert.equal(adventureAnswer.adventureName, adventureName)
  assert.deepEqual(
    adventureAnswer.characters.map(({ characterId }) => characterId),
    ['adventure-high', 'adventure-low', 'adventure-no-fame', 'adventure-no-basic']
  )
  assert.ok(adventureAnswer.characters.every((character) => !Object.hasOwn(character, 'fetchedAt')))
  assert.deepEqual(await get(`/adventures/${encodeURIComponent('없는모험단')}/characters`), {
    adventureName: '없는모험단',
    characters: []
  })
  owned = await openContainerAdventureOwner(client, adventureId)
  const getOwned = async (path) => {
    const response = await owned.request(path)
    assert.equal(response.status, 200, path)

    return response.json()
  }

  // 중천, 천해천의 증폭 두 건과 과거 증폭 48건이 첫 페이지를 채운다.
  const oldAmplifications = Array.from({ length: 48 }, (_, index) =>
    oldItem(402, new Date(reinforcedAt.getTime() + (index + 1) * 60_000))
  )
  const refinement = oldItem(403, kst('2024-01-11T12:00:00'))

  await client.timelineItem.createMany({ data: [...oldAmplifications, refinement] })

  const timelinePath = '/timeline?kind=enhancement'
  const first = await getOwned(timelinePath)
  assert.deepEqual(
    first.items.map(({ kind, occurredAt }) => [kind, occurredAt]),
    [
      ['amplify', at('04-02T11:00:00').toISOString()],
      ['amplify', kst('2025-05-01T15:00:00').toISOString()],
      ...oldAmplifications
        .toReversed()
        .map(({ occurredAt }) => ['amplify', occurredAt.toISOString()])
    ]
  )
  assert.ok(first.nextCursor)
  const last = await getOwned(`${timelinePath}&before=${first.nextCursor}`)
  assert.deepEqual(
    last.items.map(({ kind, occurredAt }) => [kind, occurredAt]),
    [['reinforce', reinforcedAt.toISOString()]]
  )
  assert.equal(last.nextCursor, null)

  // 합성 클리어는 지금 시각의 이번 주보다 오래돼 비고, 동기화 요청은 요청 테이블에 넣기만 한다.
  const weeklyAnswer = await getOwned('/weekly')
  assert.equal(weeklyAnswer.adventureName, adventureName)
  assert.deepEqual(weeklyAnswer.clearNames, fixedClearNames)
  assert.deepEqual(
    weeklyAnswer.characters.map(({ characterId, weeklyClears }) => [characterId, weeklyClears]),
    [
      ['adventure-high', []],
      ['adventure-low', []],
      ['adventure-no-fame', []],
      ['adventure-no-basic', []]
    ]
  )
  // 지금 시각에 시즌이 더 생겨도 같은 값을 보도록 천해천을 골라 읽는다.
  const activityAnswer = await getOwned('/activity?season=11')
  assert.deepEqual(
    activityAnswer.seasons.slice(0, seasonIds.length).map(({ id }) => id),
    seasonIds
  )
  assert.deepEqual(
    { summary: activityAnswer.summary, days: activityAnswer.days },
    JSON.parse(JSON.stringify(seasonActivity))
  )
  const seasonDaysAnswer = await getOwned('/activity/seasons/11/days')
  assert.equal(seasonDaysAnswer.season, 11)
  assert.deepEqual(
    seasonDaysAnswer.days.find(({ date }) => date === '2026-04-02'),
    activityDay
  )
  const returnedAnswer = await getOwned('/activity?season=10')
  assert.deepEqual(
    { summary: returnedAnswer.summary, days: returnedAnswer.days },
    JSON.parse(JSON.stringify(returnedActivity))
  )
  for (const { id, available, backfill } of activityAnswer.seasons) {
    if (id === 10 || id === 11) {
      assert.equal(available, true)
      continue
    }

    assert.equal(available, false)
    assert.equal(backfill, undefined)
  }

  for (const id of [7, 9, 12]) {
    const blocked = await owned.request(`/activity?season=${id}`)
    const days = await owned.request(`/activity/seasons/${id}/days`)
    const backfill = await owned.request(`/activity/seasons/${id}/backfill`, 'POST')
    assert.deepEqual([blocked.status, days.status, backfill.status], [400, 400, 400])
  }

  const collectedAnswer = await owned.request('/activity/seasons/10/backfill', 'POST')
  assert.equal(collectedAnswer.status, 200)
  assert.deepEqual((await collectedAnswer.json()).backfill, { done: 5, total: 5, running: false })
  assert.deepEqual(await get('/guilds/missing-guild'), {
    guildId: 'missing-guild',
    guildName: null,
    memberCount: 0,
    members: []
  })

  // 후보 검색은 Neople 대신 합성 행을 돌려주고 모험단명만 DB에서 읽는다.
  const candidateRow = (serverId, characterId) => ({
    characterId,
    characterName: '합성후보',
    serverId,
    serverName: null,
    fame: null,
    jobName: null,
    jobGrowName: null
  })
  const candidates = new CharacterSearchService(
    new DatabaseCharacterSearchRepository(client),
    async () => ({
      rows: [
        candidateRow('siroco', 'adventure-high'),
        candidateRow('hilder', 'guild-no-fame'),
        candidateRow('cain', 'candidate-not-stored')
      ]
    }),
    neopleCharacterImageUrl
  )
  const candidateInput = parseCharacterCandidatesQuery(
    `/characters/candidates?characterName=${encodeURIComponent('합성후보')}`
  )
  const candidateAdventures = async () => {
    const { result, source } = await candidates.candidates(candidateInput)

    return { source, names: result.rows.map(({ adventureName }) => adventureName) }
  }
  assert.deepEqual(await candidateAdventures(), {
    source: 'neople',
    names: [adventureName, '합성길드원모험단', null]
  })
  await recordCharacter(client, {
    serverId: 'hilder',
    characterId: 'guild-no-fame',
    characterName: '합성guild-no-fame',
    adventureName: '합성새길드원모험단'
  })
  assert.deepEqual(await candidateAdventures(), {
    source: 'cache',
    names: [adventureName, '합성새길드원모험단', null]
  })

  // 일반 검색은 점수가 저장된 캐릭터에만 점수를 붙인다.
  await recordCharacterScore(client, {
    serverId: 'siroco',
    characterId: 'adventure-high',
    job: null,
    kind: 'equipment',
    score: 1234567,
    calculatedAt: new Date(),
    engine: { package: 'dnfscore-native 0.4.2', rulesRev: 'rev14', bundleId: 'phase32-rev14d' }
  })
  assert.deepEqual(
    (await readAdventureCharacters(client, adventureName)).map(({ characterId, score }) => [
      characterId,
      score
    ]),
    [
      ['adventure-high', { kind: 'equipment', value: 1234567, approximateSource: null }],
      ['adventure-low', null],
      ['adventure-no-fame', null],
      ['adventure-no-basic', null]
    ]
  )
  const searched = await candidates.search(
    parseCharacterSearchQuery(`/characters?characterName=${encodeURIComponent('합성후보')}`)
  )
  assert.deepEqual(
    searched.rows.map(({ serverId, characterId, score }) => [serverId, characterId, score]),
    [
      ['siroco', 'adventure-high', { calculator: 'equipment', value: 1234567, approximate: null }],
      ['hilder', 'guild-no-fame', null],
      ['cain', 'candidate-not-stored', null]
    ]
  )
  await candidates.close()
} finally {
  await owned?.close()
  await client.$disconnect()
}

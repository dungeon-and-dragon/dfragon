import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate as nextTurn } from 'node:timers/promises'
import type {
  CharacterTimelineItemCountRow,
  CharacterTimelineItemRow,
  DatabaseClient,
  ItemDictionaryEntry,
  TimelineCharacter,
  TimelineEventRow
} from '@dfragon/database'
import type { HttpAppHandle } from '@dfragon/http-server'
import {
  type ActivitySeasonRange,
  emptySeasonActivity,
  findActivitySeason,
  toActivityDayRange,
  toActivitySeasons
} from '../src/domain/adventure-guild/activity.js'
import {
  type AdventureActivityRead,
  type AdventureGuildRepository
} from '../src/application/adventure-guild/repository.js'
import {
  readAdventureSeasonDays,
  parseActivityDayDetail as toActivityDayDetail,
  parseSeasonActivity
} from '../src/infrastructure/database/adventure-activity.js'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'
import { syncRequestRecorder } from './timeline-request-fixtures.js'

// 합성 타임라인이다. 시즌 구간은 천해천 시작부터 가상의 다음 시즌 시작까지로 둔다.
const at = (time: string) => new Date(`${time}+09:00`)
const season: ActivitySeasonRange = {
  id: 11,
  startsAt: at('2026-03-26T06:00:00'),
  endsAt: at('2026-12-17T06:00:00'),
  timelineStartsAt: at('2026-03-26T06:00:00')
}
// 시즌 5~9는 아이템 사전 없이 등급만 보고 센다. 같은 구간에 시즌 번호만 바꿔 그 기준을 확인한다.
const legacySeason: ActivitySeasonRange = { ...season, id: 9 }
const raid = (time: string, raidName: string): TimelineEventRow => ({
  code: 201,
  occurredAt: at(time),
  name: '레이드',
  raidName,
  data: {}
})
const hardRaid = (time: string, raidName: string): TimelineEventRow => ({
  ...raid(time, raidName),
  data: { hard: true }
})
const legion = (time: string, regionName: string): TimelineEventRow => ({
  code: 209,
  occurredAt: at(time),
  name: '레기온',
  raidName: null,
  data: { regionName }
})
let nextId = 1n
function item(
  code: number,
  time: string,
  itemRarity: string | null,
  data: Record<string, unknown> = {}
): CharacterTimelineItemRow {
  return {
    serverId: 'cain',
    characterId: 'synthetic',
    id: nextId++,
    code,
    occurredAt: at(time),
    name: '합성',
    itemId: null,
    itemName: null,
    itemRarity,
    data
  }
}
const acquisition = (time: string, itemRarity: string | null, code = 505) =>
  item(code, time, itemRarity)
const enhancement = (
  code: 401 | 402 | 403,
  time: string,
  before: number | null,
  after: number,
  result: boolean,
  ticket?: Record<string, unknown> | null
) => item(code, time, '에픽', { before, after, result, safe: false, ticket })
// 운영 DB의 data.ticket은 객체지만 안의 키는 확인하지 못해 합성 키를 쓴다.
const ticketItem = (name: string) => ({ name })
const noRecords = { clears: [], items: [], counts: [], itemDictionary: [] }
const countRow = (
  time: string,
  itemRarity: string,
  count: number,
  code = 505,
  equipmentLevel = 0
): CharacterTimelineItemCountRow => ({
  serverId: 'cain',
  characterId: 'synthetic',
  code,
  occurredAt: at(time),
  itemRarity,
  equipmentLevel,
  count
})
const toSeasonActivity = (
  range: ActivitySeasonRange,
  records: Parameters<typeof parseSeasonActivity>[1],
  firstClears: Parameters<typeof parseSeasonActivity>[2] = []
) => parseSeasonActivity(range, records, firstClears)
const activity = (records: Partial<Parameters<typeof toSeasonActivity>[1]>) =>
  toSeasonActivity(legacySeason, { ...noRecords, ...records })
const day = (date: string) => {
  const range = toActivityDayRange(date)
  assert.ok(range, date)

  return range
}

test('하루는 06:00 KST에 바뀌어 05:59 기록은 전날로 센다', () => {
  const { days } = activity({
    clears: [raid('2026-07-18T05:59:00', '디레지에 레이드')],
    items: [acquisition('2026-07-18T06:00:00', '에픽')]
  })

  assert.deepEqual(
    days.map(({ date, raid, item }) => ({ date, raid, item })),
    [
      { date: '2026-07-17', raid: 1, item: 0 },
      { date: '2026-07-18', raid: 0, item: 1 }
    ]
  )
})

test('시즌 시작 전과 다음 시즌 시작부터의 기록은 세지 않는다', () => {
  const { summary, days } = activity({
    clears: [
      legion('2026-03-26T05:59:00', '아포칼립스'),
      legion('2026-03-26T06:00:00', '아포칼립스'),
      legion('2026-12-17T05:59:00', '아포칼립스'),
      legion('2026-12-17T06:00:00', '아포칼립스')
    ],
    items: [enhancement(401, '2026-12-17T06:00:00', 5, 6, true)]
  })

  assert.deepEqual(summary.legions, [{ name: '아포칼립스', count: 2, releasedAt: null }])
  assert.equal(summary.enhancement.attempts, 0)
  assert.deepEqual(
    days.map(({ date }) => date),
    ['2026-03-26', '2026-12-16']
  )
})

test('지금 시즌은 끝이 없어 시작 뒤 기록을 모두 센다', () => {
  const current = toSeasonActivity(
    { ...season, endsAt: null },
    { ...noRecords, clears: [legion('2027-01-01T12:00:00', '아포칼립스')] }
  )

  assert.deepEqual(current.summary.legions, [{ name: '아포칼립스', count: 1, releasedAt: null }])
})

test('레이드와 레기온은 이름별로 세어 횟수와 관계없이 출시가 최근인 것부터 둔다', () => {
  const { summary } = activity({
    clears: [
      raid('2026-07-18T12:00:00', '프레이-이시스'),
      raid('2026-07-18T13:00:00', '이내 황혼전'),
      raid('2026-07-18T14:00:00', '혼돈의 오즈마'),
      raid('2026-07-19T12:00:00', '혼돈의 오즈마'),
      legion('2026-07-18T14:00:00', '베누스'),
      legion('2026-07-18T15:00:00', '베누스'),
      legion('2026-07-18T16:00:00', '깨어난 숲(일반)'),
      legion('2026-07-18T17:00:00', '깨어난 숲(일반)'),
      legion('2026-07-18T18:00:00', '깨어난 숲(극)'),
      legion('2026-07-18T19:00:00', '아포칼립스'),
      { ...legion('2026-07-18T20:00:00', '아포칼립스'), data: {} }
    ]
  })

  assert.deepEqual(summary.raids, [
    {
      name: '이내 황혼전',
      raid: '이내 황혼전',
      stage: null,
      count: 1,
      hard: 0,
      normal: 1,
      releasedAt: null
    },
    {
      name: '혼돈의 오즈마',
      raid: '혼돈의 오즈마',
      stage: null,
      count: 2,
      hard: 0,
      normal: 2,
      releasedAt: null
    },
    {
      name: '프레이-이시스',
      raid: '프레이-이시스',
      stage: null,
      count: 1,
      hard: 0,
      normal: 1,
      releasedAt: null
    }
  ])
  assert.deepEqual(summary.legions, [
    { name: '아포칼립스', count: 1, releasedAt: null },
    { name: '베누스', count: 2, releasedAt: null },
    { name: '깨어난 숲(극)', count: 1, releasedAt: null },
    { name: '깨어난 숲(일반)', count: 2, releasedAt: null }
  ])
})

test('출시 순서 표에 없는 이름은 표에 있는 이름 뒤에 많은 순, 같으면 이름 순으로 둔다', () => {
  const { summary } = activity({
    clears: [
      raid('2026-07-18T12:00:00', '합성 레이드 가'),
      raid('2026-07-18T13:00:00', '합성 레이드 다'),
      raid('2026-07-18T14:00:00', '합성 레이드 다'),
      raid('2026-07-18T15:00:00', '합성 레이드 나'),
      raid('2026-07-18T16:00:00', '합성 레이드 나'),
      raid('2026-07-18T17:00:00', '프레이-이시스'),
      raid('2026-07-18T17:10:00', '안톤'),
      raid('2026-07-18T17:20:00', '루크'),
      raid('2026-07-18T17:30:00', '루크'),
      legion('2026-07-18T18:00:00', '합성 레기온'),
      legion('2026-07-18T19:00:00', '합성 레기온'),
      legion('2026-07-18T20:00:00', '이스핀즈')
    ]
  })

  assert.deepEqual(
    summary.raids.map(({ name }) => name),
    ['프레이-이시스', '루크', '안톤', '합성 레이드 나', '합성 레이드 다', '합성 레이드 가']
  )
  assert.deepEqual(
    summary.legions.map(({ name }) => name),
    ['이스핀즈', '합성 레기온']
  )
})

test('레이드는 data.hard가 true인 클리어를 하드, 나머지를 노말로 세고 count는 둘의 합이다', () => {
  const { summary } = activity({
    clears: [
      hardRaid('2026-07-18T12:00:00', '혼돈의 오즈마'),
      hardRaid('2026-07-18T13:00:00', '혼돈의 오즈마'),
      raid('2026-07-19T12:00:00', '혼돈의 오즈마'),
      { ...raid('2026-07-19T13:00:00', '이내 황혼전'), data: { hard: false } },
      hardRaid('2026-07-20T12:00:00', '무형의 시로코')
    ]
  })

  assert.deepEqual(summary.raids, [
    {
      name: '이내 황혼전',
      raid: '이내 황혼전',
      stage: null,
      count: 1,
      hard: 0,
      normal: 1,
      releasedAt: null
    },
    {
      name: '혼돈의 오즈마',
      raid: '혼돈의 오즈마',
      stage: null,
      count: 3,
      hard: 2,
      normal: 1,
      releasedAt: null
    },
    {
      name: '무형의 시로코',
      raid: '무형의 시로코',
      stage: null,
      count: 1,
      hard: 1,
      normal: 0,
      releasedAt: null
    }
  ])
})

test('modeName이 있는 레이드는 개전, 매칭 같은 단계와 본 레이드의 하드, 일반으로 나눠 센다', () => {
  const stage = (
    time: string,
    raidName: string,
    data: Record<string, unknown>
  ): TimelineEventRow => ({
    ...raid(time, raidName),
    data
  })
  const { summary } = activity({
    clears: [
      stage('2026-07-18T12:00:00', '기계 혁명', { modeName: '개전' }),
      stage('2026-07-18T13:00:00', '기계 혁명', { modeName: '바칼 레이드', hard: true }),
      stage('2026-07-18T14:00:00', '기계 혁명', { modeName: '바칼 레이드' }),
      stage('2026-07-18T15:00:00', '아스라한', { modeName: '무의 장막', hard: true }),
      stage('2026-07-18T16:00:00', '디레지에 레이드', { modeName: '디레지에 : 서막' }),
      stage('2026-07-18T17:00:00', '디레지에 레이드', { modeName: '디레지에 : 악연', hard: true }),
      stage('2026-07-18T18:00:00', '디레지에 레이드', { modeName: '디레지에 : 종막' }),
      stage('2026-07-18T19:00:00', '무너진 성자 미카엘라', {
        modeName: '미카엘라 : 종언서(하드)',
        hard: true
      }),
      stage('2026-07-18T20:00:00', '무너진 성자 미카엘라', { modeName: '미카엘라 : 종언서' }),
      stage('2026-07-18T21:00:00', '무너진 성자 미카엘라', { modeName: '미카엘라 : 균열서' }),
      hardRaid('2026-07-18T22:00:00', '무형의 시로코'),
      raid('2026-07-18T23:00:00', '무형의 시로코')
    ]
  })

  assert.deepEqual(summary.raids, [
    {
      name: '무너진 성자 미카엘라 (하드)',
      raid: '무너진 성자 미카엘라',
      stage: '하드',
      count: 1,
      hard: 1,
      normal: 0,
      releasedAt: null
    },
    {
      name: '무너진 성자 미카엘라 (일반)',
      raid: '무너진 성자 미카엘라',
      stage: '일반',
      count: 1,
      hard: 0,
      normal: 1,
      releasedAt: null
    },
    {
      name: '무너진 성자 미카엘라 (싱글/매칭)',
      raid: '무너진 성자 미카엘라',
      stage: '싱글/매칭',
      count: 1,
      hard: 0,
      normal: 1,
      releasedAt: null
    },
    {
      name: '디레지에 레이드 (하드)',
      raid: '디레지에 레이드',
      stage: '하드',
      count: 1,
      hard: 1,
      normal: 0,
      releasedAt: null
    },
    {
      name: '디레지에 레이드 (일반)',
      raid: '디레지에 레이드',
      stage: '일반',
      count: 1,
      hard: 0,
      normal: 1,
      releasedAt: null
    },
    {
      name: '디레지에 레이드 (매칭)',
      raid: '디레지에 레이드',
      stage: '매칭',
      count: 1,
      hard: 0,
      normal: 1,
      releasedAt: null
    },
    {
      name: '아스라한 (개전)',
      raid: '아스라한',
      stage: '개전',
      count: 1,
      hard: 1,
      normal: 0,
      releasedAt: null
    },
    {
      name: '기계 혁명 (하드)',
      raid: '기계 혁명',
      stage: '하드',
      count: 1,
      hard: 1,
      normal: 0,
      releasedAt: null
    },
    {
      name: '기계 혁명 (일반)',
      raid: '기계 혁명',
      stage: '일반',
      count: 1,
      hard: 0,
      normal: 1,
      releasedAt: null
    },
    {
      name: '기계 혁명 (개전)',
      raid: '기계 혁명',
      stage: '개전',
      count: 1,
      hard: 0,
      normal: 1,
      releasedAt: null
    },
    {
      name: '무형의 시로코',
      raid: '무형의 시로코',
      stage: null,
      count: 2,
      hard: 1,
      normal: 1,
      releasedAt: null
    }
  ])
})

test('레이드는 단계와 관계없이 레이드 이름, 레기온은 이름의 처음 본 클리어 시각을 releasedAt에 담고 표에 없으면 null이다', () => {
  const firstClear = (kind: string, name: string, time: string) => {
    const firstClearedAt = at(time)

    return { kind, name, firstClearedAt }
  }

  const { summary } = toSeasonActivity(
    legacySeason,
    {
      ...noRecords,
      clears: [
        {
          ...hardRaid('2026-07-18T12:00:00', '무너진 성자 미카엘라'),
          data: { modeName: '미카엘라 : 종언서(하드)', hard: true }
        },
        {
          ...raid('2026-07-18T13:00:00', '무너진 성자 미카엘라'),
          data: { modeName: '미카엘라 : 종언서' }
        },
        raid('2026-07-18T14:00:00', '합성 표 밖 레이드'),
        legion('2026-07-18T15:00:00', '아포칼립스'),
        legion('2026-07-18T16:00:00', '합성 표 밖 레기온')
      ]
    },
    [
      firstClear('raid', '무너진 성자 미카엘라', '2026-08-06T12:10:00'),
      firstClear('legion', '아포칼립스', '2026-04-23T10:03:00'),
      firstClear('legion', '합성 표 밖 레이드', '2020-01-01T00:00:00'),
      firstClear('raid', '합성 표 밖 레기온', '2020-01-01T00:00:00')
    ]
  )

  assert.deepEqual(
    summary.raids.map(({ name, releasedAt }) => [name, releasedAt]),
    [
      ['무너진 성자 미카엘라 (하드)', at('2026-08-06T12:10:00')],
      ['무너진 성자 미카엘라 (일반)', at('2026-08-06T12:10:00')],
      ['합성 표 밖 레이드', null]
    ]
  )
  assert.deepEqual(
    summary.legions.map(({ name, releasedAt }) => [name, releasedAt]),
    [
      ['아포칼립스', at('2026-04-23T10:03:00')],
      ['합성 표 밖 레기온', null]
    ]
  )
})

test('시즌 5~9의 아이템은 획득 코드의 레전더리, 에픽, 태초, 신화만 등급별로 세고 태초, 신화를 얻은 날을 표시한다', () => {
  const { summary, days } = activity({
    items: [
      acquisition('2026-07-18T12:00:00', '레전더리'),
      acquisition('2026-07-18T12:01:00', '에픽'),
      acquisition('2026-07-18T12:02:00', '태초'),
      acquisition('2026-07-19T12:00:00', '신화', 513),
      acquisition('2026-07-19T12:01:00', '레어', 554),
      acquisition('2026-07-19T12:02:00', null, 501),
      acquisition('2026-07-20T12:00:00', '레전더리', 557)
    ]
  })

  assert.deepEqual(summary.items, { legendary: 2, epic: 1, primeval: 1, mythic: 1 })
  assert.deepEqual(
    days.map(({ date, item, primeval, mythic }) => ({ date, item, primeval, mythic })),
    [
      { date: '2026-07-18', item: 3, primeval: true, mythic: false },
      { date: '2026-07-19', item: 1, primeval: false, mythic: true },
      { date: '2026-07-20', item: 1, primeval: false, mythic: false }
    ]
  )
})

// 합성 아이템 사전이다. 칭호는 실제 응답처럼 액세서리, 레벨 1로 둔다(ADR 0074).
const zhongtian: ActivitySeasonRange = { ...season, id: 10 }
const dictionaryEntry = (
  itemId: string,
  availableLevel: number | null,
  itemType: string | null
): ItemDictionaryEntry => ({
  itemId,
  availableLevel,
  itemType,
  itemTypeDetail: null,
  itemRarity: null,
  setItemId: null,
  setItemName: null
})
const splitDictionary = [
  dictionaryEntry('armor-115', 115, '방어구'),
  dictionaryEntry('weapon-115', 115, '무기'),
  dictionaryEntry('armor-105', 105, '방어구'),
  dictionaryEntry('fusion-115', 115, '융합석'),
  dictionaryEntry('title', 1, '액세서리'),
  dictionaryEntry('title-level-0', 0, '액세서리'),
  dictionaryEntry('unknown-row', null, null)
]
const acquired = (time: string, itemId: string, itemRarity: string, code = 505) => ({
  ...item(code, time, itemRarity),
  itemId,
  itemName: itemId
})
const splitRows = [
  acquired('2026-07-18T12:00:00', 'armor-115', '에픽'),
  acquired('2026-07-18T12:01:00', 'weapon-115', '태초', 513),
  acquired('2026-07-18T12:02:00', 'armor-105', '에픽'),
  acquired('2026-07-18T12:03:00', 'fusion-115', '레전더리'),
  acquired('2026-07-18T12:04:00', 'title', '레전더리'),
  acquired('2026-07-18T12:04:30', 'title-level-0', '에픽'),
  acquired('2026-07-18T12:05:00', 'unknown-row', '에픽'),
  acquired('2026-07-18T12:06:00', 'not-in-dictionary', '태초'),
  acquired('2026-07-18T12:07:00', 'armor-115', '레어'),
  acquired('2026-07-19T12:00:00', 'oath-primeval', '태초', 557),
  acquired('2026-07-19T12:01:00', 'oath-legendary', '레전더리', 556),
  acquired('2026-07-19T12:02:00', 'oath-rare', '레어', 554),
  acquired('2026-07-19T12:03:00', 'oath-uncommon', '언커먼', 555),
  acquired('2026-07-19T12:04:00', 'oath-epic', '에픽', 553),
  acquired('2026-07-19T12:05:00', 'armor-115', '에픽', 601),
  acquired('2026-07-20T12:00:00', 'armor-115', '레전더리')
]
const splitRecords = { ...noRecords, items: splitRows, itemDictionary: splitDictionary }

test('시즌 10은 아이템 사전의 115레벨 장비만 아이템으로, 레전더리 이상 서약을 따로 센다', () => {
  const { summary, days } = toSeasonActivity(zhongtian, splitRecords)
  const sum = (values: Record<string, number>) => Object.values(values).reduce((a, b) => a + b, 0)

  assert.deepEqual(summary.items, { legendary: 1, epic: 1, primeval: 1, mythic: 0 })
  assert.deepEqual(summary.oaths, { legendary: 1, epic: 1, primeval: 1 })
  assert.deepEqual(
    days.map(({ date, item, primeval, oath, oathPrimeval }) => ({
      date,
      item,
      primeval,
      oath,
      oathPrimeval
    })),
    [
      { date: '2026-07-18', item: 2, primeval: true, oath: 0, oathPrimeval: false },
      { date: '2026-07-19', item: 0, primeval: false, oath: 3, oathPrimeval: true },
      { date: '2026-07-20', item: 1, primeval: false, oath: 0, oathPrimeval: false }
    ]
  )
  assert.equal(
    days.reduce((total, { item }) => total + item, 0),
    sum(summary.items)
  )
  assert.equal(
    days.reduce((total, { oath }) => total + oath, 0),
    sum(summary.oaths)
  )
})

const countTotal = (counts: readonly { count: number }[]) =>
  counts.reduce((total, { count }) => total + count, 0)

test('시즌 10 하루 상세는 115레벨 장비를 items에, 레전더리 이상 서약을 oaths에 두고 갯수 줄과 합치면 그날의 수와 같다', () => {
  const { days } = toSeasonActivity(zhongtian, splitRecords)

  for (const { date, item, oath } of days) {
    const detail = toActivityDayDetail(zhongtian.id, day(date), splitRecords)

    assert.equal(detail.items.length + countTotal(detail.itemCounts), item, date)
    assert.equal(detail.oaths.length + countTotal(detail.oathCounts), oath, date)
  }

  const itemDay = toActivityDayDetail(zhongtian.id, day('2026-07-18'), splitRecords)
  assert.deepEqual(itemDay.items, [
    { at: '2026-07-18T12:00:00+09:00', name: 'armor-115', rarity: '에픽' },
    { at: '2026-07-18T12:01:00+09:00', name: 'weapon-115', rarity: '태초' }
  ])
  const oathDay = toActivityDayDetail(zhongtian.id, day('2026-07-19'), splitRecords)
  assert.deepEqual(oathDay.oaths, [
    { at: '2026-07-19T12:00:00+09:00', name: 'oath-primeval', rarity: '태초' },
    { at: '2026-07-19T12:04:00+09:00', name: 'oath-epic', rarity: '에픽' }
  ])
  assert.deepEqual(oathDay.oathCounts, [{ rarity: '레전더리', count: 1 }])
})

test('저장한 갯수도 시즌 10은 장비 레벨이 115인 장비와 서약만, 시즌 9는 등급만 보고 세어 그날의 수에 더한다', () => {
  const counts = [
    countRow('2026-07-18T12:00:00', '레전더리', 3, 505, 115),
    countRow('2026-07-18T12:01:00', '레전더리', 2, 505, 105),
    countRow('2026-07-18T12:02:00', '레전더리', 4, 556),
    countRow('2026-07-18T12:03:00', '레어', 5, 505, 115)
  ]
  const zhongtianDays = toSeasonActivity(zhongtian, { ...noRecords, counts })
  const legacyDays = toSeasonActivity(legacySeason, { ...noRecords, counts })

  assert.deepEqual(zhongtianDays.summary.items, { legendary: 3, epic: 0, primeval: 0, mythic: 0 })
  assert.deepEqual(zhongtianDays.summary.oaths, { legendary: 4, epic: 0, primeval: 0 })
  assert.deepEqual(
    zhongtianDays.days.map(({ date, item, oath }) => ({ date, item, oath })),
    [{ date: '2026-07-18', item: 3, oath: 4 }]
  )
  assert.deepEqual(legacyDays.summary.items, { legendary: 9, epic: 0, primeval: 0, mythic: 0 })
})

test('시즌 9는 같은 행을 등급만 보고 세고 서약 필드는 0, false, 빈 목록이다', () => {
  const { summary, days } = toSeasonActivity(legacySeason, splitRecords)
  const oathDay = toActivityDayDetail(legacySeason.id, day('2026-07-19'), splitRecords)

  assert.deepEqual(summary.items, { legendary: 4, epic: 5, primeval: 3, mythic: 0 })
  assert.deepEqual(summary.oaths, { legendary: 0, epic: 0, primeval: 0 })
  assert.ok(days.every(({ oath, oathPrimeval }) => oath === 0 && !oathPrimeval))
  assert.deepEqual(oathDay.oaths, [])
})

test('강화 단계는 before + 1이 아니라 after로 세고 성공을 따로 센다', () => {
  const { summary } = activity({
    items: [
      enhancement(402, '2026-07-18T12:00:00', 12, 13, false),
      enhancement(402, '2026-07-18T12:01:00', 0, 12, false),
      enhancement(402, '2026-07-18T12:02:00', 11, 12, true),
      enhancement(401, '2026-07-18T12:03:00', 0, 13, true),
      enhancement(401, '2026-07-18T12:04:00', 14, 15, false)
    ]
  })

  assert.deepEqual(summary.enhancement.amplify, [
    { target: 12, attempts: 2, successes: 1 },
    { target: 13, attempts: 1, successes: 0 }
  ])
  assert.deepEqual(summary.enhancement.reinforce, [
    { target: 13, attempts: 1, successes: 1 },
    { target: 15, attempts: 1, successes: 0 }
  ])
})

test('강화권, 증폭권 기록은 단계별 시도와 성공에서 빼고 전체 횟수와 날짜별 값에는 센다', () => {
  const items = [
    enhancement(402, '2026-07-18T12:00:00', 0, 12, false, ticketItem('1프로 +12 장비 증폭권')),
    enhancement(402, '2026-07-18T12:01:00', 3, 12, true, ticketItem('+12 장비 증폭권[골고라이언]')),
    enhancement(401, '2026-07-18T12:02:00', 0, 13, true, ticketItem('100프로 +13 무기 강화권')),
    enhancement(402, '2026-07-19T12:00:00', 11, 12, true),
    enhancement(402, '2026-07-19T12:01:00', 11, 12, false, null)
  ]
  const { summary, days } = activity({ items })
  const detail = toActivityDayDetail(legacySeason.id, day('2026-07-18'), { ...noRecords, items })

  assert.deepEqual(summary.enhancement, {
    attempts: 5,
    amplify: [{ target: 12, attempts: 2, successes: 1 }],
    reinforce: [],
    amplifyBelow10: 0,
    reinforceBelow12: 0,
    refine: 0
  })
  assert.deepEqual(
    days.map(({ date, enhance, highEnhancement }) => ({ date, enhance, highEnhancement })),
    [
      { date: '2026-07-18', enhance: 3, highEnhancement: true },
      { date: '2026-07-19', enhance: 2, highEnhancement: true }
    ]
  )
  assert.equal(detail.enhancements.length, 3)
})

test('10증폭, 12강부터 단계별로 넣고 그 아래와 재련은 횟수만 센다', () => {
  const { summary, days } = activity({
    items: [
      enhancement(402, '2026-07-18T12:00:00', 8, 9, true),
      enhancement(401, '2026-07-18T12:01:00', 10, 11, true),
      enhancement(403, '2026-07-18T12:02:00', null, 8, true),
      enhancement(402, '2026-07-19T12:00:00', 9, 10, false),
      enhancement(401, '2026-07-20T12:00:00', 11, 12, false)
    ]
  })

  assert.deepEqual(summary.enhancement, {
    attempts: 5,
    amplify: [{ target: 10, attempts: 1, successes: 0 }],
    reinforce: [{ target: 12, attempts: 1, successes: 0 }],
    amplifyBelow10: 1,
    reinforceBelow12: 1,
    refine: 1
  })
  assert.deepEqual(
    days.map(({ date, enhance, highEnhancement }) => ({ date, enhance, highEnhancement })),
    [
      { date: '2026-07-18', enhance: 3, highEnhancement: false },
      { date: '2026-07-19', enhance: 1, highEnhancement: true },
      { date: '2026-07-20', enhance: 1, highEnhancement: true }
    ]
  )
})

test('활동 시즌 목록은 시작한 시즌 이름을 유지하고 중천과 천해천만 활성화한다', () => {
  const storedSeasons = [
    { id: 9, name: '선계', startsAt: at('2023-09-14T06:00:00') },
    { id: 10, name: '중천', startsAt: at('2025-01-09T06:00:00') },
    { id: 11, name: '천해천', startsAt: at('2026-03-26T06:00:00') },
    { id: 12, name: '합성 다음 시즌', startsAt: at('2026-12-17T06:00:00') }
  ]
  const seasons = toActivitySeasons(storedSeasons, at('2026-11-07T12:00:00'))

  assert.deepEqual(
    seasons.map(({ id, name, available }) => [id, name, available]),
    [
      [9, '선계', false],
      [10, '중천', true],
      [11, '천해천', true]
    ]
  )
  assert.deepEqual(findActivitySeason(seasons, undefined), {
    id: 11,
    startsAt: at('2026-03-26T06:00:00'),
    endsAt: null,
    timelineStartsAt: at('2026-03-26T06:00:00')
  })
  assert.deepEqual(findActivitySeason(seasons, 10), {
    id: 10,
    startsAt: at('2025-01-09T06:00:00'),
    endsAt: at('2026-03-26T06:00:00'),
    timelineStartsAt: at('2025-01-09T06:00:00')
  })
  assert.equal(findActivitySeason(seasons, 9), undefined)
  assert.equal(findActivitySeason(seasons, 12), undefined)
  assert.equal(
    findActivitySeason(toActivitySeasons(storedSeasons, at('2024-07-18T06:00:00')), undefined),
    undefined
  )
  assert.equal(findActivitySeason([], undefined), undefined)

  const afterNextSeason = toActivitySeasons(storedSeasons, at('2026-12-17T06:00:00'))
  assert.deepEqual(afterNextSeason.at(-1), {
    id: 12,
    name: '합성 다음 시즌',
    startsAt: at('2026-12-17T06:00:00'),
    available: false
  })
  assert.deepEqual(findActivitySeason(afterNextSeason, undefined), season)
  assert.equal(findActivitySeason(afterNextSeason, 12), undefined)
})

const dayDetail = (records: Partial<Parameters<typeof toActivityDayDetail>[2]>) =>
  toActivityDayDetail(legacySeason.id, day('2026-07-18'), { ...noRecords, ...records })

test('하루 상세는 그날 06:00부터 다음 날 06:00 전까지의 기록만 준다', () => {
  assert.deepEqual(day('2026-07-18'), {
    date: '2026-07-18',
    startsAt: at('2026-07-18T06:00:00'),
    endsAt: at('2026-07-19T06:00:00')
  })
  const detail = dayDetail({
    clears: [
      legion('2026-07-18T05:59:00', '아포칼립스'),
      legion('2026-07-18T06:00:00', '아포칼립스'),
      legion('2026-07-19T05:59:00', '아포칼립스'),
      legion('2026-07-19T06:00:00', '아포칼립스')
    ],
    items: [
      acquisition('2026-07-18T05:59:00', '에픽'),
      acquisition('2026-07-19T05:59:00', '에픽'),
      enhancement(402, '2026-07-19T06:00:00', 9, 10, true)
    ]
  })

  assert.deepEqual(detail.legions, [{ name: '아포칼립스', count: 2 }])
  assert.deepEqual(
    detail.items.map(({ at }) => at),
    ['2026-07-19T05:59:00+09:00']
  )
  assert.deepEqual(detail.enhancements, [])
})

test('YYYY-MM-DD가 아니거나 없는 날짜면 하루 구간을 만들지 않는다', () => {
  for (const date of ['2026-7-18', '20260718', '2026-07-18T06', '2026-02-30', '2026-13-01', '']) {
    assert.equal(toActivityDayRange(date), undefined, date)
  }
})

test('하루 상세도 레이드를 하드, 노말로 나누고 출시가 최근인 것부터, 표에 없는 이름은 뒤에 둔다', () => {
  const { raids, legions } = dayDetail({
    clears: [
      raid('2026-07-18T11:00:00', '합성 레이드'),
      raid('2026-07-18T11:30:00', '합성 레이드'),
      raid('2026-07-18T12:00:00', '이내 황혼전'),
      hardRaid('2026-07-18T13:00:00', '혼돈의 오즈마'),
      raid('2026-07-18T14:00:00', '혼돈의 오즈마'),
      legion('2026-07-18T15:00:00', '합성 레기온'),
      legion('2026-07-18T15:30:00', '합성 레기온'),
      legion('2026-07-18T16:00:00', '베누스'),
      legion('2026-07-18T17:00:00', '아포칼립스')
    ]
  })

  assert.deepEqual(raids, [
    { name: '이내 황혼전', raid: '이내 황혼전', stage: null, count: 1, hard: 0, normal: 1 },
    { name: '혼돈의 오즈마', raid: '혼돈의 오즈마', stage: null, count: 2, hard: 1, normal: 1 },
    { name: '합성 레이드', raid: '합성 레이드', stage: null, count: 2, hard: 0, normal: 2 }
  ])
  assert.deepEqual(legions, [
    { name: '아포칼립스', count: 1 },
    { name: '베누스', count: 1 },
    { name: '합성 레기온', count: 2 }
  ])
})

test('하루 상세의 아이템과 강화는 캐릭터와 들어온 순서에 상관없이 시각 순이다', () => {
  const { items, enhancements } = dayDetail({
    items: [
      { ...acquisition('2026-07-18T21:00:00', '에픽'), characterId: 'b' },
      enhancement(401, '2026-07-19T01:30:00', 11, 12, false),
      acquisition('2026-07-18T09:58:00', '태초'),
      { ...enhancement(402, '2026-07-18T10:00:00', 9, 10, true), characterId: 'b' },
      acquisition('2026-07-19T02:00:00', '에픽')
    ]
  })

  assert.deepEqual(
    items.map(({ at }) => at),
    ['2026-07-18T09:58:00+09:00', '2026-07-18T21:00:00+09:00', '2026-07-19T02:00:00+09:00']
  )
  assert.deepEqual(
    enhancements.map(({ at }) => at),
    ['2026-07-18T10:00:00+09:00', '2026-07-19T01:30:00+09:00']
  )
})

test('시즌 5~9의 하루 상세는 획득 코드의 에픽, 태초, 신화를 등급 이름과 함께, 레전더리를 갯수로 주고 서약은 빈 목록이다', () => {
  const { items, itemCounts, oaths, oathCounts } = dayDetail({
    items: [
      { ...acquisition('2026-07-18T12:00:00', '레전더리'), itemName: '한계 : 선명한 광휘 결정' },
      acquisition('2026-07-18T12:01:00', '에픽'),
      acquisition('2026-07-18T12:02:00', '태초', 513),
      acquisition('2026-07-18T12:03:00', '신화', 557),
      acquisition('2026-07-18T12:04:00', '레어', 554),
      acquisition('2026-07-18T12:05:00', null, 501),
      enhancement(401, '2026-07-18T12:06:00', 5, 6, true)
    ]
  })

  assert.deepEqual(oaths, [])
  assert.deepEqual(oathCounts, [])
  assert.deepEqual(items, [
    { at: '2026-07-18T12:01:00+09:00', name: null, rarity: '에픽' },
    { at: '2026-07-18T12:02:00+09:00', name: null, rarity: '태초' },
    { at: '2026-07-18T12:03:00+09:00', name: null, rarity: '신화' }
  ])
  assert.deepEqual(itemCounts, [{ rarity: '레전더리', count: 1 }])
})

test('선계 에픽은 아이템별 행이 남아 있어도 저장한 갯수와 합쳐 하루 상세의 갯수로 준다', () => {
  const selected = toActivityDayDetail(legacySeason.id, day('2024-07-18'), {
    ...noRecords,
    items: [acquisition('2024-07-18T12:00:00', '에픽'), acquisition('2024-07-18T12:01:00', '태초')],
    counts: [
      countRow('2024-07-18T12:02:00', '에픽', 2),
      countRow('2024-07-18T12:03:00', '레전더리', 3)
    ]
  })

  assert.deepEqual(selected.items, [
    { at: '2024-07-18T12:01:00+09:00', name: null, rarity: '태초' }
  ])
  assert.deepEqual(selected.itemCounts, [
    { rarity: '레전더리', count: 3 },
    { rarity: '에픽', count: 3 }
  ])
})

test('하루 상세의 강화는 종류, 도전한 단계 after와 성공 여부를 준다', () => {
  const { enhancements } = dayDetail({
    items: [
      enhancement(401, '2026-07-18T12:00:00', 14, 15, false),
      enhancement(401, '2026-07-18T12:01:00', 0, 13, true),
      enhancement(402, '2026-07-18T12:02:00', 0, 12, false),
      enhancement(403, '2026-07-18T12:03:00', null, 8, true),
      acquisition('2026-07-18T12:04:00', '에픽')
    ]
  })

  assert.deepEqual(enhancements, [
    { at: '2026-07-18T12:00:00+09:00', kind: 'reinforce', target: 15, success: false },
    { at: '2026-07-18T12:01:00+09:00', kind: 'reinforce', target: 13, success: true },
    { at: '2026-07-18T12:02:00+09:00', kind: 'amplify', target: 12, success: false },
    { at: '2026-07-18T12:03:00+09:00', kind: 'refine', target: 8, success: true }
  ])
})

test('시즌 하루 상세는 06시 경계와 시즌 구간을 지키고 하루 상세와 같으며 기록을 한 번씩 읽는다', async () => {
  const now = at('2026-07-21T12:00:00')
  const clears = [
    raid('2026-07-18T05:59:00', '디레지에 레이드'),
    legion('2026-07-18T06:00:00', '아포칼립스'),
    legion('2025-01-09T06:00:00', '베누스'),
    legion('2023-09-14T06:00:00', '이스핀즈'),
    raid('2026-03-26T05:59:00', '안톤'),
    raid('2026-07-21T12:00:00', '안톤')
  ]
  const items = [
    acquisition('2026-07-20T10:00:00', '레어'),
    enhancement(402, '2026-07-18T06:01:00', 9, 10, true),
    { ...acquisition('2026-07-18T05:58:00', '에픽'), itemId: 'armor', itemName: '합성 아이템' }
  ]
  const counts = [countRow('2026-07-18T07:00:00', '레전더리', 2, 505, 115)]
  const dictionary = [dictionaryEntry('armor', 115, '방어구')]
  let eventQueries = 0
  let itemQueries = 0
  let countQueries = 0
  let dictionaryQueries = 0
  const filter = <T extends { occurredAt: Date }>(
    rows: T[],
    args: { where: { occurredAt: { gte: Date; lt?: Date } } }
  ) =>
    rows.filter(
      ({ occurredAt }) =>
        occurredAt >= args.where.occurredAt.gte &&
        (args.where.occurredAt.lt === undefined || occurredAt < args.where.occurredAt.lt)
    )
  const client = {
    season: {
      findMany: async () => [
        { id: 9, name: '선계', startsAt: at('2023-09-14T06:00:00') },
        { id: 10, name: '중천', startsAt: at('2025-01-09T06:00:00') },
        { id: 11, name: '천해천', startsAt: season.startsAt },
        { id: 12, name: '다음 시즌', startsAt: season.endsAt }
      ]
    },
    $queryRaw: async () => [{ serverId: 'cain', characterId: 'synthetic' }],
    timelineSyncState: {
      findMany: async () => [
        {
          serverId: 'cain',
          characterId: 'synthetic',
          syncedFrom: at('2025-01-09T06:00:00'),
          lastSucceededAt: now,
          enhancementBackfilledUntil: null
        }
      ]
    },
    timelineSeasonBackfill: {
      findMany: async ({ where }: { where: { seasonId: number } }) =>
        where.seasonId === 9
          ? [
              {
                serverId: 'cain',
                characterId: 'synthetic',
                backfilledUntil: at('2025-01-09T05:59:00'),
                completedAt: now
              }
            ]
          : []
    },
    timelineEvent: {
      findMany: async (args: Parameters<typeof filter>[1]) => {
        eventQueries++

        return filter(clears, args)
      }
    },
    timelineItem: {
      findMany: async (args: Parameters<typeof filter>[1]) => {
        itemQueries++

        return filter(items, args)
      }
    },
    timelineItemCount: {
      findMany: async (args: Parameters<typeof filter>[1]) => {
        countQueries++

        return filter(counts, args)
      }
    },
    item: {
      findMany: async (args: { where: { itemId: { in: string[] } } }) => {
        dictionaryQueries++

        return dictionary.filter(({ itemId }) => args.where.itemId.in.includes(itemId))
      }
    }
  } as unknown as DatabaseClient

  const result = await readAdventureSeasonDays(client, '합성', 11, now)
  assert.ok(result)
  assert.equal(result.season, 11)
  assert.deepEqual(
    result.days.map(({ date }) => date),
    ['2026-07-17', '2026-07-18']
  )
  assert.deepEqual(result.days[0], {
    date: '2026-07-17',
    raids: [
      {
        name: '디레지에 레이드',
        raid: '디레지에 레이드',
        stage: null,
        count: 1,
        hard: 0,
        normal: 1
      }
    ],
    legions: [],
    items: [{ at: '2026-07-18T05:58:00+09:00', name: '합성 아이템', rarity: '에픽' }],
    itemCounts: [],
    oaths: [],
    oathCounts: [],
    enhancements: []
  })
  assert.deepEqual(result.days[1], {
    date: '2026-07-18',
    raids: [],
    legions: [{ name: '아포칼립스', count: 1 }],
    items: [],
    itemCounts: [{ rarity: '레전더리', count: 2 }],
    oaths: [],
    oathCounts: [],
    enhancements: [{ at: '2026-07-18T06:01:00+09:00', kind: 'amplify', target: 10, success: true }]
  })
  assert.deepEqual([eventQueries, itemQueries, countQueries, dictionaryQueries], [1, 1, 1, 1])
  // 선계는 완료 상태와 활동 기록이 있어도 읽을 수 없다.
  assert.equal(await readAdventureSeasonDays(client, '합성', 9, now), undefined)
  assert.deepEqual(
    (await readAdventureSeasonDays(client, '합성', 10, now))?.days.map(({ date }) => date),
    ['2025-01-09', '2026-03-25']
  )
  assert.equal(await readAdventureSeasonDays(client, '합성', 12, now), undefined)
  assert.equal(await readAdventureSeasonDays(client, '합성', 99, now), undefined)
})

async function listen(
  reader: Partial<
    Pick<
      AdventureGuildRepository,
      'readAdventureActivity' | 'readAdventureSeasonDays' | 'readAdventureSeasonBackfill'
    >
  >,
  syncTimeline: (character: TimelineCharacter) => Promise<void>
): Promise<{ app: HttpAppHandle; origin: string }> {
  const unused = async (): Promise<never> => assert.fail('부르면 안 된다')
  const { app } = await createApiHttpApp({
    search: { searchCharacters: unused },
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    todayGrade: { fetchShopGrade: unused },
    adventureGuild: {
      readAdventureCharacters: unused,
      readGuild: unused,
      readAdventureWeeklyClears: unused,
      readAdventureEquipment: unused,
      readAdventureTimeline: unused,
      readAdventureActivity: unused,
      readAdventureSeasonDays: unused,
      readAdventureSeasonBackfill: unused,
      ...reader
    },
    timeline: {
      requests: syncRequestRecorder(syncTimeline),
      close: async () => undefined
    },
    writeAccessLog: () => undefined
  })
  await app.listen(0, '127.0.0.1')

  return { app, origin: await app.getUrl() }
}

const activityRead: AdventureActivityRead = {
  characters: [
    { serverId: 'cain', characterId: 'a' },
    { serverId: 'siroco', characterId: 'b' }
  ],
  activity: {
    seasons: [{ id: 11, name: '천해천', startsAt: season.startsAt, available: true }],
    season: { ...season, endsAt: null },
    ...emptySeasonActivity()
  }
}

test('시즌 활동 조회는 고른 시즌을 넘기고 캐릭터마다 동기화를 요청하되 끝나기를 기다리지 않는다', async () => {
  const reads: [string, number | undefined][] = []
  const requested: TimelineCharacter[] = []
  let release!: () => void
  const syncing = new Promise<void>((resolve) => {
    release = resolve
  })
  const { app, origin } = await listen(
    {
      readAdventureActivity: async (adventureName, seasonId) => {
        reads.push([adventureName, seasonId])

        return activityRead
      }
    },
    (character) => {
      requested.push(character)

      return syncing
    }
  )
  try {
    const name = encodeURIComponent('합성 모험단')
    const current = await fetch(new URL(`/adventures/${name}/activity`, origin))
    const chosen = await fetch(new URL(`/adventures/${name}/activity?season=10`, origin))

    assert.equal(current.status, 200)
    assert.equal(chosen.status, 200)
    assert.deepEqual(await current.json(), {
      seasons: [{ id: 11, name: '천해천', startsAt: '2026-03-25T21:00:00.000Z', available: true }],
      season: {
        id: 11,
        startsAt: '2026-03-25T21:00:00.000Z',
        endsAt: null,
        timelineStartsAt: '2026-03-25T21:00:00.000Z'
      },
      ...emptySeasonActivity()
    })
    assert.deepEqual(reads, [
      ['합성 모험단', undefined],
      ['합성 모험단', 10]
    ])
    release()
    while (requested.length < 2) {
      await nextTurn()
    }
    assert.deepEqual(requested.slice(0, 2), activityRead.characters)
  } finally {
    release()
    await app.close()
  }
})

test('시즌 활동 조회는 잘못된 시즌 번호와 비활성 시즌을 repository 호출 전에 거절한다', async () => {
  const reads: (number | undefined)[] = []
  const { app, origin } = await listen(
    {
      readAdventureActivity: async (_adventureName, seasonId) => {
        reads.push(seasonId)

        return undefined
      }
    },
    async () => undefined
  )
  try {
    for (const query of [
      'season=',
      'season=0',
      'season=1.5',
      'season=abc',
      'season=11&season=10',
      'season=5',
      'season=9',
      'season=12',
      'season=99',
      'season=10'
    ]) {
      const response = await fetch(new URL(`/adventures/a/activity?${query}`, origin))
      const body = await response.json()

      assert.equal(response.status, 400, query)
      assert.equal(body.error.code, 'INVALID_CHARACTER_QUERY', query)
    }
    assert.deepEqual(reads, [10])
  } finally {
    await app.close()
  }
})

test('시즌 하루 상세는 중천과 천해천을 조회하고 잘못된 시즌은 repository 호출 전에 거절한다', async () => {
  const reads: [string, number][] = []
  const requested: TimelineCharacter[] = []
  const results = [
    { season: 10, days: [] },
    { season: 11, days: [dayDetail({ clears: [raid('2026-07-18T12:00:00', '디레지에 레이드')] })] }
  ]
  const { app, origin } = await listen(
    {
      readAdventureSeasonDays: async (name, seasonId) => {
        reads.push([name, seasonId])

        return results.find(({ season }) => season === seasonId)
      }
    },
    async (character) => {
      requested.push(character)
    }
  )
  try {
    const name = encodeURIComponent('합성 모험단')
    for (const result of results) {
      const response = await fetch(
        new URL(`/adventures/${name}/activity/seasons/${result.season}/days`, origin)
      )
      assert.equal(response.status, 200)
      assert.deepEqual(await response.json(), result)
    }
    for (const value of ['0', '1.5', 'abc', '10000', '5', '9', '12', '99']) {
      const invalid = await fetch(
        new URL(`/adventures/${name}/activity/seasons/${value}/days`, origin)
      )
      assert.equal(invalid.status, 400, value)
      assert.equal((await invalid.json()).error.code, 'INVALID_CHARACTER_QUERY', value)
    }
    assert.deepEqual(reads, [
      ['합성 모험단', 10],
      ['합성 모험단', 11]
    ])
    assert.deepEqual(requested, [])
  } finally {
    await app.close()
  }
})

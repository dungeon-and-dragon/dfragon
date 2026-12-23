import { expect, it } from 'vitest'
import type { AdventureRosterRow, RosterColumn } from './AdventureRosterTable'
import {
  EMPTY_ROSTER_FILTER,
  countActiveRosterFilters,
  hasActiveRosterFilters,
  matchesRosterClearStatus,
  matchesRosterFilter,
  matchesRosterMinFame,
  rosterJobOptions,
  rosterRoleOptions,
  summarizeRosterGroup,
  toRosterColumnFilters
} from './roster-filter'

const COLUMNS: readonly RosterColumn[] = [
  { clear: { kind: 'raid', name: '디레지에 레이드' }, label: '디레지에' },
  { clear: { kind: 'legion', name: '아포칼립스' }, label: '아포칼립스' }
]

function rowOf(overrides: Partial<AdventureRosterRow> = {}): AdventureRosterRow {
  return {
    serverId: 'cain',
    characterId: 'char-1',
    characterName: '검사하나',
    level: 115,
    jobName: '귀검사(남)',
    jobGrowName: '眞 웨펀마스터',
    role: 'dealer',
    fame: 65000,
    score: { calculator: 'equipment', value: 10000, approximate: null },
    adventureId: '31',
    adventureName: '모험단1',
    adventureColor: 'bg-chart-1',
    visible: true,
    weeklyClears: [
      { kind: 'raid', name: '디레지에 레이드' },
      { kind: 'legion', name: '아포칼립스' }
    ],
    ...overrides
  }
}

it('클리어 정보 없음은 미완료나 완료 없음으로 세지 않고 정보 없음 필터에서만 고른다', () => {
  const unknown = rowOf({ weeklyClears: null })
  const none = rowOf({ weeklyClears: [] })
  const partial = rowOf({ weeklyClears: [{ kind: 'raid', name: '디레지에 레이드' }] })
  const all = rowOf()

  expect(matchesRosterClearStatus(unknown, COLUMNS, 'all')).toBe(false)
  expect(matchesRosterClearStatus(unknown, COLUMNS, 'pending')).toBe(false)
  expect(matchesRosterClearStatus(unknown, COLUMNS, 'none')).toBe(false)
  expect(matchesRosterClearStatus(unknown, COLUMNS, 'unknown')).toBe(true)

  expect(matchesRosterClearStatus(none, COLUMNS, 'all')).toBe(false)
  expect(matchesRosterClearStatus(none, COLUMNS, 'pending')).toBe(true)
  expect(matchesRosterClearStatus(none, COLUMNS, 'none')).toBe(true)
  expect(matchesRosterClearStatus(none, COLUMNS, 'unknown')).toBe(false)

  expect(matchesRosterClearStatus(partial, COLUMNS, 'all')).toBe(false)
  expect(matchesRosterClearStatus(partial, COLUMNS, 'pending')).toBe(true)
  expect(matchesRosterClearStatus(partial, COLUMNS, 'none')).toBe(false)

  expect(matchesRosterClearStatus(all, COLUMNS, 'all')).toBe(true)
  expect(matchesRosterClearStatus(all, COLUMNS, 'pending')).toBe(false)
  expect(matchesRosterClearStatus(all, COLUMNS, 'none')).toBe(false)

  expect(matchesRosterClearStatus(none, [], 'all')).toBe(false)
  expect(matchesRosterClearStatus(none, [], 'pending')).toBe(false)
  expect(matchesRosterClearStatus(none, [], 'none')).toBe(false)
  expect(matchesRosterClearStatus(unknown, [], 'unknown')).toBe(true)
})

it('최소 명성 필터는 0 이하를 비활성으로 보고, 양수일 때 누락된 명성을 제외한다', () => {
  expect(matchesRosterMinFame(null, null)).toBe(true)
  expect(matchesRosterMinFame(null, 0)).toBe(true)
  expect(matchesRosterMinFame(null, 50000)).toBe(false)
  expect(matchesRosterMinFame(Number.NaN, 50000)).toBe(false)
  expect(matchesRosterMinFame(50000, 50000)).toBe(true)
  expect(matchesRosterMinFame(49999, 50000)).toBe(false)
})

it('검색어와 직업, 역할, 최소 명성, 클리어 필터를 모두 만족할 때만 통과한다', () => {
  const row = rowOf({
    characterName: '검사하나',
    jobName: '귀검사(남)',
    role: 'buffer',
    fame: 70000,
    weeklyClears: [{ kind: 'raid', name: '디레지에 레이드' }]
  })
  const filter = {
    search: '  하나 ',
    job: '귀검사(남)',
    role: 'buffer',
    minFame: 65000,
    clearStatus: 'pending' as const
  }

  expect(matchesRosterFilter(row, COLUMNS, filter)).toBe(true)
  expect(matchesRosterFilter({ ...row, role: 'dealer' }, COLUMNS, filter)).toBe(false)
  expect(matchesRosterFilter({ ...row, fame: 64999 }, COLUMNS, filter)).toBe(false)
  expect(matchesRosterFilter({ ...row, weeklyClears: null }, COLUMNS, filter)).toBe(false)
  expect(toRosterColumnFilters(filter)).toEqual([
    { id: 'job', value: '귀검사(남)' },
    { id: 'role', value: 'buffer' },
    { id: 'fame', value: 65000 },
    { id: 'clears', value: 'pending' }
  ])
  expect(countActiveRosterFilters(filter)).toBe(4)
  expect(hasActiveRosterFilters(EMPTY_ROSTER_FILTER)).toBe(false)
  expect(hasActiveRosterFilters({ ...EMPTY_ROSTER_FILTER, search: '   ' })).toBe(false)
  expect(hasActiveRosterFilters({ ...EMPTY_ROSTER_FILTER, search: '검' })).toBe(true)
})

it('직업과 역할 옵션은 선택된 값과 시너지 존재 여부를 보존한다', () => {
  const jobs = rosterJobOptions(
    [rowOf({ jobName: '마법사(여)' }), rowOf({ jobName: null })],
    '격투가(남)'
  )
  expect(jobs.map((option) => option.value)).toEqual(['격투가(남)', '마법사(여)'])

  expect(rosterRoleOptions([rowOf({ role: 'dealer' })]).map((o) => o.value)).toEqual([
    'dealer',
    'buffer'
  ])
  expect(rosterRoleOptions([rowOf({ role: 'synergy' })]).map((o) => o.value)).toEqual([
    'dealer',
    'buffer',
    'synergy'
  ])
})

it('그룹 집계는 필터된 인원 기준으로 평균 명성을 계산하고 누락은 제외하며 0은 포함한다', () => {
  expect(
    summarizeRosterGroup(
      [
        rowOf({ fame: 60000 }),
        rowOf({ fame: 0 }),
        rowOf({ fame: null }),
        rowOf({ fame: Number.NaN })
      ],
      5
    )
  ).toEqual({ count: 4, totalCount: 5, averageFame: 30000 })

  expect(summarizeRosterGroup([rowOf({ fame: null })], 2)).toEqual({
    count: 1,
    totalCount: 2,
    averageFame: null
  })
  expect(summarizeRosterGroup([], 3)).toEqual({ count: 0, totalCount: 3, averageFame: null })
})

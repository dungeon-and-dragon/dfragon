import { expect, it } from 'vitest'
import type { AdventureRosterRow, RosterColumn } from './AdventureRosterTable'
import {
  EMPTY_ROSTER_FILTER,
  countActiveRosterFilters,
  hasActiveRosterFilters,
  matchesRosterClearStatus,
  matchesRosterFilter,
  matchesRosterMinFame,
  rosterRoleOptions,
  rosterSorting,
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
    visibility: 'public',
    setupWarnings: [],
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

it('검색어와 역할, 최소 명성, 클리어 필터를 모두 만족할 때만 통과한다', () => {
  const row = rowOf({
    characterName: '검사하나',
    jobName: '귀검사(남)',
    role: 'buffer',
    fame: 70000,
    weeklyClears: [{ kind: 'raid', name: '디레지에 레이드' }]
  })
  const filter = {
    search: '  하나 ',
    role: 'buffer',
    minFame: 65000,
    clearStatus: 'pending' as const
  }

  expect(matchesRosterFilter(row, COLUMNS, filter)).toBe(true)
  expect(matchesRosterFilter({ ...row, role: 'dealer' }, COLUMNS, filter)).toBe(false)
  expect(matchesRosterFilter({ ...row, fame: 64999 }, COLUMNS, filter)).toBe(false)
  expect(matchesRosterFilter({ ...row, weeklyClears: null }, COLUMNS, filter)).toBe(false)
  expect(toRosterColumnFilters(filter)).toEqual([
    { id: 'role', value: 'buffer' },
    { id: 'fame', value: 65000 },
    { id: 'clears', value: 'pending' }
  ])
  expect(countActiveRosterFilters(filter)).toBe(3)
  expect(hasActiveRosterFilters(EMPTY_ROSTER_FILTER)).toBe(false)
  expect(hasActiveRosterFilters({ ...EMPTY_ROSTER_FILTER, search: '   ' })).toBe(false)
  expect(hasActiveRosterFilters({ ...EMPTY_ROSTER_FILTER, search: '검' })).toBe(true)
})

it('역할 옵션은 선택된 값과 시너지 존재 여부를 보존한다', () => {
  expect(rosterRoleOptions([], 'synergy').map((o) => o.value)).toContain('synergy')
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

it('명성과 점수는 높은 순으로 정렬하고 기본순은 저장한 순서로 돌아간다', () => {
  expect(rosterSorting('fame')).toEqual([{ id: 'fame', desc: true }])
  expect(rosterSorting('score')).toEqual([{ id: 'score', desc: true }])
  expect(rosterSorting('default')).toEqual([])
})

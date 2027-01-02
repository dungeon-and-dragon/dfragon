import type { TableColumnFilter, TableSort } from '@dfragon/ui'
import type { ClearName } from '#entities/adventure-guild'
import type { AdventureRosterRow, RosterColumn } from './AdventureRosterTable'

type RosterRole = NonNullable<AdventureRosterRow['role']>

export type RosterClearStatus = '' | 'all' | 'pending' | 'none' | 'unknown'

export type RosterFilterState = Readonly<{
  search: string
  role: string
  minFame: number | null
  clearStatus: RosterClearStatus
}>

export const EMPTY_ROSTER_FILTER: RosterFilterState = {
  search: '',
  role: '',
  minFame: null,
  clearStatus: ''
}

export const ROSTER_ROLE_LABELS: Readonly<Record<RosterRole, string>> = {
  dealer: '딜러',
  buffer: '버퍼',
  synergy: '시너지'
}

export const ROSTER_SORT_OPTIONS = [
  { value: 'default', label: '기본순' },
  { value: 'fame', label: '명성순' },
  { value: 'score', label: '점수순' }
] as const

export function rosterSorting(value: (typeof ROSTER_SORT_OPTIONS)[number]['value']): TableSort[] {
  if (value === 'default') {
    return []
  }

  return [{ id: value, desc: true }]
}

export const ROSTER_CLEAR_OPTIONS = [
  { value: 'all', label: '모두 완료' },
  { value: 'pending', label: '미완료 있음' },
  { value: 'none', label: '완료 없음' },
  { value: 'unknown', label: '정보 없음' }
] as const satisfies readonly { value: Exclude<RosterClearStatus, ''>; label: string }[]

export type FilterOption = Readonly<{ value: string; label: string }>

const SHORT_CLEAR_NAMES: Readonly<Record<string, string | undefined>> = {
  '무너진 성자 미카엘라': '미카엘라',
  '디레지에 레이드': '디레지에',
  '만들어진 신 나벨': '나벨',
  '미의 여신 베누스': '베누스'
}
const DEFAULT_HIDDEN_CLEAR_KEYS = new Set(['raid/만들어진 신 나벨', 'legion/베누스'])

export function clearKey(clear: RosterColumn['clear']): string {
  return `${clear.kind}/${clear.name}`
}

export function rosterClearColumns(clearNames: readonly ClearName[]): RosterColumn[] {
  const indexed = new Map(clearNames.map((clear) => [clearKey(clear), clear]))

  return Array.from(indexed.values(), (clear) => ({
    clear,
    label: SHORT_CLEAR_NAMES[clear.name] ?? clear.name
  }))
}

export function isRosterColumnVisible(
  id: string,
  visibility?: Readonly<Record<string, boolean>>
): boolean {
  const saved = visibility?.[id]
  if (saved !== undefined) {
    return saved
  }

  return !DEFAULT_HIDDEN_CLEAR_KEYS.has(id)
}

export function visibleRosterColumns(
  columns: readonly RosterColumn[],
  visibility: Readonly<Record<string, boolean>> | undefined
): readonly RosterColumn[] {
  return columns.filter(({ clear }) => isRosterColumnVisible(clearKey(clear), visibility))
}

export function hiddenRosterClearColumnsKey(
  status: RosterClearStatus,
  columns: readonly RosterColumn[],
  visibility: Readonly<Record<string, boolean>> | undefined
): string {
  if (status === '' || status === 'unknown') {
    return ''
  }

  const hiddenKeys = columns
    .map(({ clear }) => clearKey(clear))
    .filter((id) => !isRosterColumnVisible(id, visibility))

  if (hiddenKeys.length === 0) {
    return ''
  }

  return JSON.stringify(hiddenKeys.sort())
}

export function parseRosterClearStatus(value: unknown): RosterClearStatus {
  if (value === 'all' || value === 'pending' || value === 'none' || value === 'unknown') {
    return value
  }

  return ''
}

export function matchesRosterSearch(characterName: string, query: string): boolean {
  const trimmed = query.trim().toLowerCase()

  if (trimmed.length === 0) {
    return true
  }

  return characterName.toLowerCase().includes(trimmed)
}

export function matchesRosterRole(role: RosterRole | null, roleFilter: string): boolean {
  return roleFilter === '' || role === roleFilter
}

export function matchesRosterMinFame(fame: number | null, minFame: number | null): boolean {
  if (minFame === null || !Number.isFinite(minFame) || minFame <= 0) {
    return true
  }

  return fame !== null && !Number.isNaN(fame) && fame >= minFame
}

export function matchesRosterClearStatus(
  row: Pick<AdventureRosterRow, 'weeklyClears'>,
  columns: readonly RosterColumn[],
  status: RosterClearStatus
): boolean {
  if (status === '') {
    return true
  }

  if (status === 'unknown') {
    return row.weeklyClears === null
  }

  if (row.weeklyClears === null || columns.length === 0) {
    return false
  }

  const clears = row.weeklyClears
  const clearedCount = columns.filter(({ clear }) =>
    clears.some(({ kind, name }) => kind === clear.kind && name === clear.name)
  ).length

  if (status === 'all') {
    return clearedCount === columns.length
  }

  if (status === 'none') {
    return clearedCount === 0
  }

  return clearedCount < columns.length
}

export function matchesRosterFilter(
  row: Pick<AdventureRosterRow, 'characterName' | 'role' | 'fame' | 'weeklyClears'>,
  columns: readonly RosterColumn[],
  filter: RosterFilterState
): boolean {
  return (
    matchesRosterSearch(row.characterName, filter.search) &&
    matchesRosterRole(row.role, filter.role) &&
    matchesRosterMinFame(row.fame, filter.minFame) &&
    matchesRosterClearStatus(row, columns, filter.clearStatus)
  )
}

export function toRosterColumnFilters(filter: RosterFilterState): TableColumnFilter[] {
  const filters: TableColumnFilter[] = []

  if (filter.role !== '') {
    filters.push({ id: 'role', value: filter.role })
  }

  if (filter.minFame !== null && Number.isFinite(filter.minFame) && filter.minFame > 0) {
    filters.push({ id: 'fame', value: filter.minFame })
  }

  if (filter.clearStatus !== '') {
    filters.push({ id: 'clears', value: filter.clearStatus })
  }

  return filters
}

export function countActiveRosterFilters(filter: RosterFilterState): number {
  return toRosterColumnFilters(filter).length
}

export function hasActiveRosterFilters(filter: RosterFilterState): boolean {
  return filter.search.trim().length > 0 || countActiveRosterFilters(filter) > 0
}

export function rosterRoleOptions(
  rows: readonly Pick<AdventureRosterRow, 'role'>[],
  selectedRole = ''
): FilterOption[] {
  const includeSynergy = selectedRole === 'synergy' || rows.some((row) => row.role === 'synergy')
  const roles: RosterRole[] = includeSynergy
    ? ['dealer', 'buffer', 'synergy']
    : ['dealer', 'buffer']

  return roles.map((role) => ({ value: role, label: ROSTER_ROLE_LABELS[role] }))
}

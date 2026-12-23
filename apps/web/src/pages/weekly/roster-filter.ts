import type { TableColumnFilter } from '@dfragon/ui'
import type { AdventureRosterRow, RosterColumn } from './AdventureRosterTable'

type RosterRole = NonNullable<AdventureRosterRow['role']>

export type RosterClearStatus = '' | 'all' | 'pending' | 'none' | 'unknown'

export type RosterFilterState = Readonly<{
  search: string
  job: string
  role: string
  minFame: number | null
  clearStatus: RosterClearStatus
}>

export const EMPTY_ROSTER_FILTER: RosterFilterState = {
  search: '',
  job: '',
  role: '',
  minFame: null,
  clearStatus: ''
}

export const ROSTER_ROLE_LABELS: Readonly<Record<RosterRole, string>> = {
  dealer: '딜러',
  buffer: '버퍼',
  synergy: '시너지'
}

export const ROSTER_CLEAR_OPTIONS = [
  { value: 'all', label: '모두 완료' },
  { value: 'pending', label: '미완료 있음' },
  { value: 'none', label: '완료 없음' },
  { value: 'unknown', label: '정보 없음' }
] as const satisfies readonly { value: Exclude<RosterClearStatus, ''>; label: string }[]

export type FilterOption = Readonly<{ value: string; label: string }>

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

export function matchesRosterJob(jobName: string | null, job: string): boolean {
  return job === '' || jobName === job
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
  row: Pick<AdventureRosterRow, 'characterName' | 'jobName' | 'role' | 'fame' | 'weeklyClears'>,
  columns: readonly RosterColumn[],
  filter: RosterFilterState
): boolean {
  return (
    matchesRosterSearch(row.characterName, filter.search) &&
    matchesRosterJob(row.jobName, filter.job) &&
    matchesRosterRole(row.role, filter.role) &&
    matchesRosterMinFame(row.fame, filter.minFame) &&
    matchesRosterClearStatus(row, columns, filter.clearStatus)
  )
}

export function toRosterColumnFilters(filter: RosterFilterState): TableColumnFilter[] {
  const filters: TableColumnFilter[] = []

  if (filter.job !== '') {
    filters.push({ id: 'job', value: filter.job })
  }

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

export function rosterJobOptions(
  rows: readonly Pick<AdventureRosterRow, 'jobName'>[],
  selectedJob = ''
): FilterOption[] {
  const jobs = new Set<string>()

  for (const row of rows) {
    if (row.jobName !== null) {
      jobs.add(row.jobName)
    }
  }

  if (selectedJob !== '') {
    jobs.add(selectedJob)
  }

  return [...jobs]
    .toSorted((left, right) => left.localeCompare(right, 'ko-KR'))
    .map((job) => ({ value: job, label: job }))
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

export type RosterGroupSummary = Readonly<{
  count: number
  totalCount: number
  averageFame: number | null
}>

export function summarizeRosterGroup(
  matchedRows: readonly Pick<AdventureRosterRow, 'fame'>[],
  totalCount: number
): RosterGroupSummary {
  let fameSum = 0
  let fameCount = 0

  for (const row of matchedRows) {
    if (row.fame !== null && Number.isFinite(row.fame)) {
      fameSum += row.fame
      fameCount += 1
    }
  }

  const averageFame = fameCount > 0 ? Math.round(fameSum / fameCount) : null

  return { count: matchedRows.length, totalCount, averageFame }
}

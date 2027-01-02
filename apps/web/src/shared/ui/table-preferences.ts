import { useMemo, useSyncExternalStore } from 'react'
import { z } from 'zod'

const STORAGE_KEY = 'dfragon:table-preferences'
const LEGACY_ROSTER_VISIBILITY_COLUMN_ID = 'visibility'
const rosterColumnsSchema = z.object({
  columnOrder: z.array(z.string()).catch([]),
  columnVisibility: z.record(z.string(), z.boolean()).catch({}),
  columnSizing: z.record(z.string(), z.number().positive()).catch({}),
  pinned: z.array(z.string()).catch([])
})
export type RosterColumns = z.infer<typeof rosterColumnsSchema>

function normalizeRosterColumns(columns: RosterColumns): RosterColumns | undefined {
  const columnOrder = columns.columnOrder.filter((id) => id !== LEGACY_ROSTER_VISIBILITY_COLUMN_ID)
  const pinned = columns.pinned.filter((id) => id !== LEGACY_ROSTER_VISIBILITY_COLUMN_ID)
  const columnVisibility = { ...columns.columnVisibility }
  const columnSizing = { ...columns.columnSizing }
  delete columnVisibility[LEGACY_ROSTER_VISIBILITY_COLUMN_ID]
  delete columnSizing[LEGACY_ROSTER_VISIBILITY_COLUMN_ID]

  if (
    columnOrder.length === 0 &&
    pinned.length === 0 &&
    Object.keys(columnVisibility).length === 0 &&
    Object.keys(columnSizing).length === 0
  ) {
    return undefined
  }

  return { columnOrder, columnVisibility, columnSizing, pinned }
}

export const ROSTER_PAGE_SIZES = [8, 16, 24] as const

const rosterFiltersSchema = z
  .object({
    role: z.enum(['', 'dealer', 'buffer', 'synergy']).catch(''),
    minFame: z.number().positive().nullable().catch(null),
    clearStatus: z.enum(['', 'all', 'pending', 'none', 'unknown']).catch('')
  })
  .transform((filters) =>
    filters.role === '' && filters.minFame === null && filters.clearStatus === ''
      ? undefined
      : filters
  )

const rosterSchema = z.object({
  columns: rosterColumnsSchema.transform(normalizeRosterColumns).optional().catch(undefined),
  filters: rosterFiltersSchema.optional().catch(undefined),
  pinned: z.boolean().catch(true),
  pageSize: z.literal(ROSTER_PAGE_SIZES).catch(16),
  groupPageSize: z.literal([1, 2, 3]).catch(2)
})
export const DEFAULT_ROSTER_PREFERENCES = rosterSchema.parse({})

const columnSchema = z.object({
  columnOrder: z.array(z.unknown()).optional().catch(undefined),
  columnVisibility: z.record(z.string(), z.unknown()).optional().catch(undefined),
  columnSizing: z.record(z.string(), z.unknown()).optional().catch(undefined),
  columnPinning: z
    .object({
      left: z.array(z.unknown()).readonly(),
      right: z.array(z.unknown()).readonly().catch([])
    })
    .optional()
    .catch(undefined)
})
const preferencesSchema = z.object({
  version: z.literal(1),
  equipment: columnSchema.optional().catch(undefined),
  rankings: columnSchema.optional().catch(undefined),
  ownedRoster: rosterSchema.optional().catch(undefined)
})
type Preferences = z.infer<typeof preferencesSchema>
type TableKey = Exclude<keyof Preferences, 'version'>
type ColumnKey = Exclude<TableKey, 'ownedRoster'>
type SavedColumns = z.infer<typeof columnSchema>
const EMPTY: Preferences = { version: 1 }
const listeners = new Set<() => void>()
const memoryOverrides = new Map<TableKey, Preferences[TableKey]>()
let cachedRaw: string | null = null
let lastStorageSnapshot = EMPTY
let cachedSnapshot = EMPTY
let readable = true

function normalizePreferences(preferences: Preferences): Preferences {
  const next = { ...preferences }
  const roster = next.ownedRoster
  if (
    roster?.pinned &&
    roster.columns === undefined &&
    roster.filters === undefined &&
    roster.pageSize === DEFAULT_ROSTER_PREFERENCES.pageSize &&
    roster.groupPageSize === DEFAULT_ROSTER_PREFERENCES.groupPageSize
  ) {
    next.ownedRoster = undefined
  }
  next.equipment = equipment.normalizeSaved(next.equipment)
  next.rankings = rankings.normalizeSaved(next.rankings)
  if (
    next.ownedRoster === undefined &&
    next.equipment === undefined &&
    next.rankings === undefined
  ) {
    return EMPTY
  }

  return next
}

function parsePreferences(raw: string): Preferences {
  let parsed: Preferences
  try {
    parsed = preferencesSchema.parse(JSON.parse(raw))
  } catch {
    return EMPTY
  }

  return normalizePreferences(parsed)
}

function syncStorage(raw: string | null): void {
  cachedRaw = raw
  if (raw === null) {
    memoryOverrides.clear()
    lastStorageSnapshot = EMPTY
    cachedSnapshot = EMPTY

    return
  }
  const nextStorage = parsePreferences(raw)
  for (const key of memoryOverrides.keys()) {
    if (JSON.stringify(nextStorage[key]) !== JSON.stringify(lastStorageSnapshot[key])) {
      memoryOverrides.delete(key)
    }
  }
  lastStorageSnapshot = nextStorage
  if (memoryOverrides.size === 0) {
    cachedSnapshot = nextStorage

    return
  }
  const overrides = Object.fromEntries(memoryOverrides)
  cachedSnapshot = normalizePreferences({ ...nextStorage, ...overrides })
}

function readStorage(): string | null | undefined {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    readable = true

    return raw
  } catch {
    // 기존 설정을 읽지 못한 채 다른 표의 설정까지 덮어쓰지 않는다.
    readable = false

    return undefined
  }
}

function getSnapshot(): Preferences {
  const raw = readStorage()
  if (raw !== undefined && raw !== cachedRaw) {
    syncStorage(raw)
  }

  return cachedSnapshot
}

function getServerSnapshot(): Preferences {
  return EMPTY
}

function notify(): void {
  for (const listener of listeners) {
    listener()
  }
}

function handleStorage(event: StorageEvent): void {
  if (event.key !== STORAGE_KEY && event.key !== null) {
    return
  }
  const raw = readStorage()
  if (event.key === null || raw === null) {
    syncStorage(null)
  } else if (raw !== undefined && raw !== cachedRaw) {
    syncStorage(raw)
  }
  notify()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1) {
    window.addEventListener('storage', handleStorage)
  }

  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      window.removeEventListener('storage', handleStorage)
    }
  }
}

function writePreferences(next: Preferences): boolean {
  const raw = next === EMPTY ? null : JSON.stringify(next)
  try {
    if (raw === null) {
      localStorage.removeItem(STORAGE_KEY)
    } else {
      localStorage.setItem(STORAGE_KEY, raw)
    }
  } catch {
    return false
  }
  cachedRaw = raw

  return true
}

function savePreferences<K extends TableKey>(key: K, value: Preferences[K]): void {
  const next = normalizePreferences({ ...getSnapshot(), [key]: value })
  if (readable && writePreferences(next)) {
    memoryOverrides.clear()
    lastStorageSnapshot = next
  } else {
    memoryOverrides.set(key, next[key])
  }
  cachedSnapshot = next
  notify()
}

export function updateRosterPreferences(
  patch: Partial<{
    columns: RosterColumns | undefined
    filters: z.output<typeof rosterFiltersSchema>
    pinned: boolean
    pageSize: number
    groupPageSize: number
  }>
): void {
  const current = getSnapshot().ownedRoster
  const next = rosterSchema.parse({ ...current, ...patch })
  savePreferences('ownedRoster', next)
}

export function updateRosterFilters(filters: {
  role: string
  minFame: number | null
  clearStatus: string
}): void {
  const current = getSnapshot().ownedRoster?.filters
  const next = rosterFiltersSchema.parse(filters)
  if (
    current?.role === next?.role &&
    current?.minFame === next?.minFame &&
    current?.clearStatus === next?.clearStatus
  ) {
    return
  }

  updateRosterPreferences({ filters: next })
}

export function resetRosterPreferences({ filters = false }: { filters?: boolean } = {}): void {
  updateRosterPreferences({
    columns: undefined,
    ...(filters ? { filters: undefined } : {}),
    pinned: DEFAULT_ROSTER_PREFERENCES.pinned,
    groupPageSize: DEFAULT_ROSTER_PREFERENCES.groupPageSize
  })
}

export function useRosterPreferences() {
  const { ownedRoster } = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  if (ownedRoster === undefined) {
    return DEFAULT_ROSTER_PREFERENCES
  }

  return ownedRoster
}

type ColumnSize = { minSize: number; maxSize: number }
export type ColumnLayout = {
  columnOrder: string[]
  columnVisibility: Record<string, boolean>
  columnSizing: Record<string, number>
  columnPinning: { left: readonly string[]; right: readonly string[] }
}

export const EQUIPMENT_CHARACTER_SIZE = { minSize: 168, maxSize: 280 }
export const EQUIPMENT_SLOT_SIZE = { minSize: 48, maxSize: 160 }
export const EQUIPMENT_COLUMN_ORDER = [
  'character',
  '상의',
  '머리어깨',
  '하의',
  '신발',
  '벨트',
  '목걸이',
  '팔찌',
  '반지',
  '보조장비',
  '마법석',
  '귀걸이'
] as const

export const RANKING_COLUMN_SIZES = {
  // 캐릭터 열의 상한은 표가 놓인 패널 폭에 따라 달라져 화면에서 적용한다.
  character: { size: 260, minSize: 180, maxSize: Number.MAX_SAFE_INTEGER },
  detail: { size: 160, minSize: 100, maxSize: 280 },
  fame: { size: 96, minSize: 80, maxSize: 180 },
  score: { size: 136, minSize: 96, maxSize: 220 },
  adventure: { size: 128, minSize: 88, maxSize: 220 }
}

export const RANKING_COLUMN_ORDER = Object.keys(RANKING_COLUMN_SIZES)

const equipment = createColumnPreferences('equipment', EQUIPMENT_COLUMN_ORDER, {
  ...Object.fromEntries(EQUIPMENT_COLUMN_ORDER.slice(1).map((id) => [id, EQUIPMENT_SLOT_SIZE])),
  character: EQUIPMENT_CHARACTER_SIZE
})
const rankings = createColumnPreferences('rankings', RANKING_COLUMN_ORDER, RANKING_COLUMN_SIZES)

export const useEquipmentPreferences = equipment.useColumnPreferences
export const hasEquipmentLayoutChanges = equipment.hasChanges
export const useRankingPreferences = rankings.useColumnPreferences

function createColumnPreferences(
  key: ColumnKey,
  defaultOrder: readonly string[],
  sizes: Readonly<Record<string, ColumnSize>>
) {
  function normalize(saved: SavedColumns | undefined) {
    const order = new Set(['character'])
    const columnVisibility: Record<string, boolean> = {}
    const columnSizing: Record<string, number> = {}
    for (const id of saved?.columnOrder ?? []) {
      if (typeof id === 'string' && defaultOrder.includes(id)) {
        order.add(id)
      }
    }
    for (const id of defaultOrder) {
      order.add(id)
      if (id !== 'character' && saved?.columnVisibility?.[id] === false) {
        columnVisibility[id] = false
      }
      const width = saved?.columnSizing?.[id]
      const range = sizes[id]
      if (range && typeof width === 'number' && Number.isFinite(width) && width > 0) {
        const rounded = Math.round(width)
        columnSizing[id] = Math.max(range.minSize, Math.min(range.maxSize, rounded))
      }
    }
    const left = saved?.columnPinning?.left.length === 0 ? [] : ['character']

    return {
      columnOrder: [...order],
      columnVisibility,
      columnSizing,
      columnPinning: { left, right: [] }
    }
  }

  const defaults = normalize(undefined)

  function hasChanges(layout: ColumnLayout): boolean {
    const hasHidden = Object.values(layout.columnVisibility).some((visible) => !visible)
    const hasMoved = layout.columnOrder.some((id, index) => id !== defaultOrder[index])
    const hasResized = Object.keys(layout.columnSizing).length > 0
    const hasPinChange =
      layout.columnPinning.left.length !== 1 ||
      layout.columnPinning.left[0] !== 'character' ||
      layout.columnPinning.right.length > 0

    return hasHidden || hasMoved || hasResized || hasPinChange
  }

  function normalizeSaved(saved: SavedColumns | undefined): SavedColumns | undefined {
    if (saved === undefined) {
      return undefined
    }

    const layout = normalize(saved)
    if (!hasChanges(layout)) {
      return undefined
    }

    const next: SavedColumns = layout
    for (const field of [
      'columnOrder',
      'columnVisibility',
      'columnSizing',
      'columnPinning'
    ] as const) {
      if (saved[field] === undefined) {
        delete next[field]
      }
    }

    return next
  }

  function setLayout(layout: ColumnLayout): void {
    savePreferences(key, layout)
  }

  function useColumnPreferences() {
    const saved = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)[key]
    const layout = useMemo(() => (saved !== undefined ? normalize(saved) : defaults), [saved])

    return [layout, setLayout] as const
  }

  return { normalizeSaved, hasChanges, useColumnPreferences }
}

import {
  DEFAULT_CHARACTER_MAX_WIDTH,
  defaultColumnWidths,
  reorderColumnIds
} from '#shared/ui/table-column-layout'
import {
  DEFAULT_ROSTER_PREFERENCES,
  type RosterColumns,
  updateRosterPreferences,
  useRosterPreferences
} from '#shared/ui/table-preferences'
import type { RosterColumn } from './AdventureRosterTable'
import { clearKey, isRosterColumnVisible } from './roster-filter'

const COMPACT_METRICS = ['fame', 'score']
const COMPACT_STATS = ['adventure', ...COMPACT_METRICS]
const SCROLL_SPACE = 48
const CHARACTER_MIN_WIDTH = 168
// 390px 화면에서 좌우 여백을 제외하고 콘텐츠 열 3개(각 60px)를 함께 보여 준다.
const CHARACTER_INLINE_STATS_MIN_WIDTH = 176
const LABELS: Record<string, string> = {
  character: '캐릭터',
  adventure: '모험단',
  fame: '명성',
  score: '점수'
}
const EMPTY: RosterColumns = {
  columnOrder: [],
  columnVisibility: {},
  columnSizing: {},
  pinned: []
}

function columnSize(id: string, compact: boolean, characterMin: number, characterMax: number) {
  switch (id) {
    case 'character': {
      const size = compact ? characterMin : 260

      return { size, minSize: characterMin, maxSize: characterMax }
    }
    case 'score':
      return { size: 108, minSize: 96, maxSize: 220 }
    case 'fame':
    case 'adventure':
      return { size: 96, minSize: 88, maxSize: 220 }
    default: {
      const size = compact ? 60 : 64

      return { size, minSize: 48, maxSize: 160 }
    }
  }
}

export function hasRosterChanges(preferences: ReturnType<typeof useRosterPreferences>): boolean {
  return (
    !preferences.pinned ||
    preferences.columns !== undefined ||
    preferences.groupPageSize !== DEFAULT_ROSTER_PREFERENCES.groupPageSize
  )
}

export function useRosterLayout(
  columns: readonly RosterColumn[],
  showAdventure: boolean,
  width: number
) {
  const { columns: saved = EMPTY, pinned } = useRosterPreferences()
  const compact = width > 0 && width < 980

  const labels = { ...LABELS }
  const defaults = [...COMPACT_STATS]
  for (const { clear, label } of columns) {
    const id = clearKey(clear)
    defaults.push(id)
    labels[id] = label
  }
  // 주간 응답이 늦거나 모험단별 콘텐츠가 다를 때 다른 표의 열 순서를 지우지 않는다.
  const order = [...new Set([...saved.columnOrder, ...defaults])]
  const inline = compact && COMPACT_STATS.every((id, index) => order[index] === id)
  const active = order.filter(
    (id) => defaults.includes(id) && (showAdventure || id !== 'adventure')
  )
  const visible = active.filter((id) => isRosterColumnVisible(id, saved.columnVisibility))
  const widths: Record<string, number> = compact
    ? {}
    : defaultColumnWidths(
        width,
        ['character', ...visible].map((id) => ({
          id,
          ...columnSize(id, compact, CHARACTER_MIN_WIDTH, DEFAULT_CHARACTER_MAX_WIDTH)
        }))
      )

  function resolveColumnLayout(characterMin: number) {
    const characterMax = pinned && width > 0 ? Math.max(characterMin, width - SCROLL_SPACE) : 960

    function sizeOf(id: string) {
      const column = columnSize(id, compact, characterMin, characterMax)
      const size = widths[id] ?? column.size

      return { ...column, size }
    }

    const columnSizing: Record<string, number> = {}
    const columnVisibility: Record<string, boolean> = { role: false, clears: false }
    const left: string[] = []
    // 표 오른쪽 열을 스크롤해서 볼 공간은 남긴다.
    let remaining = width > 0 ? width - SCROLL_SPACE : Infinity
    for (const id of ['character', ...active]) {
      const { size, minSize, maxSize } = sizeOf(id)
      const value = saved.columnSizing[id]
      if (value !== undefined) {
        const rounded = Math.round(value)
        columnSizing[id] = Math.max(minSize, Math.min(maxSize, rounded))
      }

      const fixed = id === 'character'
      if (!fixed) {
        const visible = isRosterColumnVisible(id, saved.columnVisibility)
        columnVisibility[id] = visible
        if (!visible) {
          continue
        }
      }

      const columnWidth = columnSizing[id] ?? size
      const applyPin = fixed ? pinned : saved.pinned.includes(id) && columnWidth <= remaining
      if (applyPin) {
        left.push(id)
        remaining -= columnWidth
      }
    }

    return { sizeOf, columnSizing, columnVisibility, left, remaining }
  }

  const base = resolveColumnLayout(CHARACTER_MIN_WIDTH)
  const bothStatsInline =
    inline &&
    COMPACT_METRICS.every((id) => base.columnVisibility[id] !== false && !base.left.includes(id))
  const { sizeOf, columnSizing, columnVisibility, left, remaining } = bothStatsInline
    ? resolveColumnLayout(CHARACTER_INLINE_STATS_MIN_WIDTH)
    : base
  const pinnedIds = new Set(left)
  const ordered = active.toSorted((a, b) => Number(pinnedIds.has(b)) - Number(pinnedIds.has(a)))
  const columnOrder = ['character', ...ordered]

  function showInline(id: string): boolean {
    return inline && !pinnedIds.has(id) && isRosterColumnVisible(id, saved.columnVisibility)
  }

  const items = columnOrder.map((id) => {
    const fixed = id === 'character'
    const label = labels[id] ?? id
    const visible = columnVisibility[id] !== false
    const isPinned = pinnedIds.has(id)
    const columnWidth = columnSizing[id] ?? sizeOf(id).size
    const pinSpace = bothStatsInline && COMPACT_METRICS.includes(id) ? base.remaining : remaining
    const canPin = isPinned || (visible && columnWidth <= pinSpace)

    return {
      id,
      label,
      visible,
      pinned: isPinned,
      canPin,
      canHide: !fixed,
      canReorder: !fixed
    }
  })

  for (const id of COMPACT_STATS) {
    if (showInline(id)) {
      columnVisibility[id] = false
    }
  }

  function save(patch: Partial<RosterColumns>): void {
    const next = { ...saved, ...patch }
    const changed =
      next.columnOrder.length > 0 ||
      next.pinned.length > 0 ||
      Object.keys(next.columnSizing).length > 0 ||
      Object.keys(next.columnVisibility).length > 0
    updateRosterPreferences({ columns: changed ? next : undefined })
  }

  function toggleVisibility(id: string, visible: boolean): void {
    const columnVisibility = { ...saved.columnVisibility }
    if (visible === isRosterColumnVisible(id)) {
      delete columnVisibility[id]
    } else {
      columnVisibility[id] = visible
    }
    save({ columnVisibility })
  }

  function moveColumn(from: string, to: string): void {
    if (
      !active.includes(from) ||
      !active.includes(to) ||
      pinnedIds.has(from) !== pinnedIds.has(to)
    ) {
      return
    }
    const next = reorderColumnIds(order, defaults, from, to)
    const restored =
      next.length === defaults.length && next.every((id, index) => id === defaults[index])
    save({ columnOrder: restored ? [] : next })
  }

  function togglePin(id: string): void {
    const pinned = pinnedIds.has(id)
      ? saved.pinned.filter((key) => key !== id)
      : [...saved.pinned, id]
    save({ pinned })
  }

  function resize(next: Record<string, number>): void {
    const sizes = { ...saved.columnSizing }
    for (const id of columnOrder) {
      const size = next[id]
      if (size === columnSizing[id]) {
        continue
      }

      if (size === undefined) {
        delete sizes[id]
      } else {
        sizes[id] = size
      }
    }
    save({ columnSizing: sizes })
  }

  return {
    items,
    sizeOf,
    showInline,
    compact,
    pinned,
    columnOrder,
    columnSizing,
    columnVisibility,
    columnPinning: { left },
    toggleVisibility,
    moveColumn,
    togglePin,
    resize
  }
}

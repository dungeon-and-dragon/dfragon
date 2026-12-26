import { useCallback, useState } from 'react'
import {
  DEFAULT_CHARACTER_MAX_WIDTH,
  defaultColumnWidths,
  reorderColumnIds
} from '#shared/ui/table-column-layout'
import {
  type RosterColumns,
  updateRosterPreferences,
  useRosterPreferences
} from '#shared/ui/table-preferences'
import type { RosterColumn } from './AdventureRosterTable'

const FIXED = ['select', 'character']
const COMPACT_STATS = ['adventure', 'fame', 'score']
const SCROLL_SPACE = 48
const SELECT_WIDTH = 40
const CHARACTER_MIN_WIDTH = 168
const LABELS: Record<string, string> = {
  select: '선택',
  character: '캐릭터',
  adventure: '모험단',
  fame: '명성',
  score: '점수',
  visibility: '공개'
}
const EMPTY: RosterColumns = {
  columnOrder: [],
  columnVisibility: {},
  columnSizing: {},
  pinned: []
}

export function clearKey(clear: RosterColumn['clear']): string {
  return `${clear.kind}/${clear.name}`
}

function columnSize(id: string, compact: boolean, characterMax: number) {
  switch (id) {
    case 'select':
      return { size: SELECT_WIDTH, minSize: SELECT_WIDTH, maxSize: SELECT_WIDTH }
    case 'character': {
      const size = compact ? CHARACTER_MIN_WIDTH : 260

      return { size, minSize: CHARACTER_MIN_WIDTH, maxSize: characterMax }
    }
    case 'score':
      return { size: 108, minSize: 96, maxSize: 220 }
    case 'fame':
    case 'adventure':
      return { size: 96, minSize: 88, maxSize: 220 }
    case 'visibility':
      if (compact) {
        return { size: 52, minSize: 48, maxSize: 160 }
      }

      return { size: 88, minSize: 80, maxSize: 160 }
    default: {
      const size = compact ? 60 : 64

      return { size, minSize: 48, maxSize: 160 }
    }
  }
}

export function useRosterWidth() {
  const [width, setWidth] = useState(0)
  const observe = useCallback((element: HTMLDivElement | null) => {
    if (!element) {
      return
    }

    function measure(): void {
      setWidth(element?.clientWidth ?? 0)
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)

    return () => observer.disconnect()
  }, [])

  return [observe, width] as const
}

export function useRosterLayout(
  columns: readonly RosterColumn[],
  showAdventure: boolean,
  width: number
) {
  const { columns: saved = EMPTY, pinned } = useRosterPreferences()
  const compact = width > 0 && width < 980
  const characterMax =
    pinned && width > 0 ? Math.max(CHARACTER_MIN_WIDTH, width - SELECT_WIDTH - SCROLL_SPACE) : 960

  const labels = { ...LABELS }
  const defaults = [...COMPACT_STATS]
  for (const { clear, label } of columns) {
    const id = clearKey(clear)
    defaults.push(id)
    labels[id] = label
  }
  defaults.push('visibility')
  // 주간 응답이 늦거나 모험단별 콘텐츠가 다를 때 다른 표의 열 순서를 지우지 않는다.
  const order = [...new Set([...saved.columnOrder, ...defaults])]
  const active = order.filter(
    (id) => defaults.includes(id) && (showAdventure || id !== 'adventure')
  )
  const visible = active.filter((id) => saved.columnVisibility[id] !== false)
  const widths: Record<string, number> = compact
    ? {}
    : defaultColumnWidths(
        width - SELECT_WIDTH,
        ['character', ...visible].map((id) => ({
          id,
          ...columnSize(id, compact, DEFAULT_CHARACTER_MAX_WIDTH)
        }))
      )

  function sizeOf(id: string) {
    const column = columnSize(id, compact, characterMax)
    const size = widths[id] ?? column.size

    return { ...column, size }
  }

  const columnSizing: Record<string, number> = {}
  const columnVisibility: Record<string, boolean> = { role: false, clears: false }
  const left: string[] = []
  // 표 오른쪽 열을 스크롤해서 볼 공간은 남긴다.
  let remaining = width > 0 ? width - SCROLL_SPACE : Infinity
  for (const id of [...FIXED, ...active]) {
    const { size, minSize, maxSize } = sizeOf(id)
    const value = saved.columnSizing[id]
    if (value !== undefined && id !== 'select') {
      const rounded = Math.round(value)
      columnSizing[id] = Math.max(minSize, Math.min(maxSize, rounded))
    }

    const fixed = FIXED.includes(id)
    if (!fixed && saved.columnVisibility[id] === false) {
      columnVisibility[id] = false
      continue
    }

    const columnWidth = columnSizing[id] ?? size
    const applyPin = fixed ? pinned : saved.pinned.includes(id) && columnWidth <= remaining
    if (applyPin) {
      left.push(id)
      remaining -= columnWidth
    }
  }

  const pinnedIds = new Set(left)
  const ordered = active.toSorted((a, b) => Number(pinnedIds.has(b)) - Number(pinnedIds.has(a)))
  const columnOrder = [...FIXED, ...ordered]
  const inline = compact && COMPACT_STATS.every((id, index) => order[index] === id)

  function showInline(id: string): boolean {
    return inline && !pinnedIds.has(id) && saved.columnVisibility[id] !== false
  }

  const items = columnOrder.map((id) => {
    const fixed = FIXED.includes(id)
    const label = labels[id] ?? id
    const visible = columnVisibility[id] !== false
    const isPinned = pinnedIds.has(id)
    const columnWidth = columnSizing[id] ?? sizeOf(id).size
    const canPin = isPinned || (visible && columnWidth <= remaining)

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
    if (visible) {
      delete columnVisibility[id]
    } else {
      columnVisibility[id] = false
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

  function reset(): void {
    updateRosterPreferences({ columns: undefined, pinned: true })
  }

  const hasChanges = saved !== EMPTY || !pinned

  return {
    items,
    sizeOf,
    showInline,
    compact,
    pinned,
    hasChanges,
    columnOrder,
    columnSizing,
    columnVisibility,
    columnPinning: { left },
    toggleVisibility,
    moveColumn,
    togglePin,
    resize,
    reset
  }
}

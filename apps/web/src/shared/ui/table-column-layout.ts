export const DEFAULT_CHARACTER_MAX_WIDTH = 320

export type ColumnSettingItem = {
  id: string
  label: string
  visible: boolean
  canHide: boolean
  canReorder: boolean
  pinned: boolean
}

// 드래그한 열의 증감분을 다른 열이 상쇄하지 않도록 저장한 너비는 기본 폭 배분에서 제외한다.
export function defaultColumnWidths(
  width: number,
  columns: readonly { id: string; size: number; maxSize: number }[]
): Record<string, number> {
  const base = columns.reduce((sum, column) => sum + column.size, 0)
  const capacity = columns.reduce((sum, column) => sum + column.maxSize - column.size, 0)
  if (width <= base || capacity <= 0) {
    return {}
  }

  const ratio = Math.min(1, (width - base) / capacity)
  const widths: Record<string, number> = {}
  let cumulative = 0
  for (const { id, size, maxSize } of columns) {
    const before = Math.round(cumulative)
    cumulative += (maxSize - size) * ratio
    widths[id] = size + Math.round(cumulative) - before
  }

  return widths
}

export function reorderColumnIds(
  order: readonly string[],
  defaultOrder: readonly string[],
  fromId: string,
  toId: string
): string[] {
  const base = order.length > 0 ? [...order] : [...defaultOrder]
  const targetIndex = base.indexOf(toId)

  if (fromId === toId || !base.includes(fromId) || targetIndex < 0) {
    return base
  }

  const moved = base.filter((id) => id !== fromId)
  moved.splice(targetIndex, 0, fromId)

  return moved
}

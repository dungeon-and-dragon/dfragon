export type ColumnSettingItem = {
  id: string
  label: string
  visible: boolean
  canHide: boolean
  canReorder: boolean
  pinned: boolean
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

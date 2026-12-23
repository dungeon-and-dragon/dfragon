import type { TableColumnPinning } from '@dfragon/ui'
import { EQUIPMENT_SLOTS } from '#entities/adventure-guild'

export const DEFAULT_EQUIPMENT_ORDER: readonly string[] = ['character', ...EQUIPMENT_SLOTS]

export type EquipmentColumnLayout = {
  columnVisibility: Record<string, boolean>
  columnOrder: string[]
  columnSizing: Record<string, number>
  columnPinning: Required<TableColumnPinning>
}

export function defaultEquipmentColumnLayout(): EquipmentColumnLayout {
  return {
    columnVisibility: {},
    columnOrder: [...DEFAULT_EQUIPMENT_ORDER],
    columnSizing: {},
    columnPinning: { left: ['character'], right: [] }
  }
}

export function hasEquipmentLayoutChanges(layout: EquipmentColumnLayout): boolean {
  const hasHidden = Object.values(layout.columnVisibility).some((visible) => !visible)
  const hasMoved = layout.columnOrder.some((id, index) => id !== DEFAULT_EQUIPMENT_ORDER[index])
  const hasResized = Object.keys(layout.columnSizing).length > 0
  const hasPinChange =
    layout.columnPinning.left.length !== 1 ||
    layout.columnPinning.left[0] !== 'character' ||
    layout.columnPinning.right.length > 0

  return hasHidden || hasMoved || hasResized || hasPinChange
}

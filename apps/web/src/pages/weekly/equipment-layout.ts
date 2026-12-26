import { type ColumnLayout, EQUIPMENT_COLUMN_ORDER } from '#shared/ui/table-preferences'

export {
  EQUIPMENT_CHARACTER_SIZE,
  EQUIPMENT_SLOT_SIZE,
  hasEquipmentLayoutChanges,
  useEquipmentPreferences
} from '#shared/ui/table-preferences'

export const DEFAULT_EQUIPMENT_ORDER: readonly string[] = EQUIPMENT_COLUMN_ORDER

export type EquipmentColumnLayout = ColumnLayout

export function defaultEquipmentColumnLayout(): EquipmentColumnLayout {
  return {
    columnVisibility: {},
    columnOrder: [...DEFAULT_EQUIPMENT_ORDER],
    columnSizing: {},
    columnPinning: { left: ['character'], right: [] }
  }
}

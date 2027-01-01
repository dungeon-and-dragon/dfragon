import type {
  SimulatorEquipmentSet,
  SimulatorRow,
  SimulatorSlot,
  SimulatorSlotItem
} from './simulator-draft'

/** 장비창에서 골라 조작 패널에 여는 한 줄이다. key는 화면 안에서 줄마다 다르다. */
export type SimulatorTarget =
  | Readonly<{ kind: 'equipmentSet'; key: string; equipmentSet: SimulatorEquipmentSet }>
  | Readonly<{ kind: 'equipment'; key: string; slot: SimulatorSlot }>
  | Readonly<{ kind: 'slotItem'; key: string; slotItem: SimulatorSlotItem }>

function rowTarget(row: SimulatorRow): SimulatorTarget {
  if (row.kind === 'slotItem') {
    const { slotItem } = row

    return { kind: 'slotItem', key: `slotItem:${slotItem.category}`, slotItem }
  }

  const { slot } = row

  return { kind: 'equipment', key: `equipment:${slot.slotId}`, slot }
}

export function toSimulatorTargets(
  equipmentSet: SimulatorEquipmentSet,
  rows: readonly SimulatorRow[]
): SimulatorTarget[] {
  return [{ kind: 'equipmentSet', key: 'equipmentSet', equipmentSet }, ...rows.map(rowTarget)]
}

export function targetTitleOf(target: SimulatorTarget): string {
  switch (target.kind) {
    case 'equipmentSet':
      return '장비 세트'
    case 'equipment': {
      const { slotName, slotId } = target.slot

      if (slotName === null) {
        return slotId
      }

      return slotName
    }
    case 'slotItem':
      return target.slotItem.slotName
  }
}

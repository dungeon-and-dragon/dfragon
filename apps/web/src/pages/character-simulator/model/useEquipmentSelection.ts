import { useRef, useState } from 'react'
import {
  draftOf,
  type SimulatorChanges,
  type SimulatorSlot,
  variantChoiceOf
} from './simulator-draft'
import type { SimulatorTarget } from './simulator-target'

export function availableSlot(slot: SimulatorSlot, changes: SimulatorChanges) {
  return !slot.empty || variantChoiceOf(slot, draftOf(slot, changes).variantId) !== undefined
}

export function useEquipmentSelection(
  targets: readonly SimulatorTarget[],
  changes: SimulatorChanges
) {
  const [selection, setSelection] = useState<readonly string[]>([])
  const anchor = useRef<number | null>(null)
  const equipment = targets.filter((target) => target.kind === 'equipment')
  const available = equipment
    .filter(({ slot }) => availableSlot(slot, changes))
    .map(({ slot }) => slot.slotId)
  const selected = available.filter((id) => selection.includes(id))
  const selectedRows = equipment.filter(({ slot }) => selected.includes(slot.slotId))

  function replaceSelection(ids: readonly string[]) {
    anchor.current = null
    setSelection(available.filter((id) => ids.includes(id)))
  }
  function selectRange(index: number, checked: boolean, shift: boolean) {
    const start = shift ? (anchor.current ?? index) : index
    const group = equipment
      .slice(Math.min(start, index), Math.max(start, index) + 1)
      .map(({ slot }) => slot.slotId)
    setSelection(available.filter((id) => (group.includes(id) ? checked : selected.includes(id))))
    anchor.current = index
  }

  return { equipment, available, selected, selectedRows, replaceSelection, selectRange }
}

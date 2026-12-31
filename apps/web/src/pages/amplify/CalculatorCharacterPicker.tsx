import { useQueryClient } from '@tanstack/react-query'
import { type RefObject, useState } from 'react'
import type { CharacterDetailView, CharacterIdentity } from '#entities/character'
import { characterDetailQuery } from '#entities/character-detail'
import { CharacterPickerDialog, CharacterPickerTrigger } from '#widgets/character-table'
import { CharacterSearchBox } from '#widgets/global-bar'
import { equipmentOf, type Equipment } from './settings'

type CharacterEquipment = { detail: CharacterDetailView; equipment: Equipment }

export function CalculatorCharacterPicker({
  trigger,
  onLoad
}: {
  trigger: RefObject<HTMLButtonElement | null>
  onLoad: (detail: CharacterDetailView, equipment: Equipment) => void
}) {
  const client = useQueryClient()
  const [open, setOpen] = useState(false)

  function openPicker(): void {
    setOpen(true)
  }

  function returnFocus() {
    if (trigger.current === null) {
      return false
    }

    return trigger.current
  }

  async function loadEquipment(identity: CharacterIdentity): Promise<CharacterEquipment | null> {
    const detail = await client.fetchQuery(characterDetailQuery(identity))
    const equipment = equipmentOf(detail)

    if (equipment.length === 0) {
      return null
    }

    return { detail, equipment }
  }

  function applyEquipment({ detail, equipment }: CharacterEquipment): void {
    onLoad(detail, equipment)
  }

  return (
    <>
      <CharacterPickerTrigger ref={trigger} onClick={openPicker} />
      <CharacterPickerDialog
        open={open}
        onOpenChange={setOpen}
        finalFocus={returnFocus}
        SearchBox={CharacterSearchBox}
        loadCharacter={loadEquipment}
        onCharacterLoaded={applyEquipment}
      />
    </>
  )
}

import {
  type PlatinumCategory,
  type PlatinumItem,
  platinumLevelOf,
  platinumSlotItemsOf,
  platinumWeaponAvatarsOf
} from '@dfragon/lib/platinum-items'
import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import type { ScoreEngineInput } from '@dfragon/server-core/domain/score/index.js'
import { z } from 'zod'
import { EquipmentSimulationFailure, records } from '#domain/equipment-simulation/index.js'

/** null이면 그 아이템의 레벨을 그대로 둔다. */
export type PlatinumLevels = Readonly<Record<PlatinumCategory, number | null>>

/** null이면 바꿀 아이템이 없다. */
export type PlatinumItems = Readonly<Record<PlatinumCategory, PlatinumItem | null>>

const TITLE_SLOT_ID = 'TITLE'
const WEAPON_AVATAR_SLOT_ID = 'WEAPON'
const RARE = '레어'

const titleItem = z.object({ itemId: z.string(), itemName: z.string() })

function selectableItems(
  category: PlatinumCategory,
  worn: CharacterPayload,
  jobId: string
): PlatinumItem[] {
  if (category === 'weaponAvatar') {
    if (worn.itemRarity !== RARE) {
      return []
    }

    return platinumWeaponAvatarsOf(jobId)
  }

  const itemName = String(worn.itemName)

  if (platinumLevelOf(itemName) === null) {
    return []
  }

  return platinumSlotItemsOf(category, itemName)
}

function changedItem(
  category: PlatinumCategory,
  worn: CharacterPayload | undefined,
  jobId: string,
  level: number | null
): PlatinumItem | null {
  if (level === null) {
    return null
  }

  if (worn === undefined) {
    throw new EquipmentSimulationFailure('request')
  }

  const item = selectableItems(category, worn, jobId).find((candidate) => candidate.level === level)

  if (item === undefined) {
    throw new EquipmentSimulationFailure('request')
  }

  // 종결 아바타로 새로 더한 무기 아바타는 이름에 레벨이 있어도 itemId가 없어 레벨 효과를 받지 않으므로 같은 레벨이어도 바꾼다.
  if (typeof worn.itemId === 'string' && platinumLevelOf(String(worn.itemName)) === level) {
    return null
  }

  return item
}

function slotOf(slots: unknown, slotId: string): CharacterPayload | undefined {
  return records(slots).find((slot) => slot.slotId === slotId)
}

export function platinumItemsOf(
  character: ScoreEngineInput,
  jobId: string,
  levels: PlatinumLevels
): PlatinumItems {
  const wornTitle = slotOf(character.equipment.equipment, TITLE_SLOT_ID)
  const [wornCreature] = records([character.creature.creature])
  const wornWeaponAvatar = slotOf(character.avatar.avatar, WEAPON_AVATAR_SLOT_ID)
  const title = changedItem('title', wornTitle, jobId, levels.title)
  const creature = changedItem('creature', wornCreature, jobId, levels.creature)
  const weaponAvatar = changedItem('weaponAvatar', wornWeaponAvatar, jobId, levels.weaponAvatar)

  return { title, creature, weaponAvatar }
}

function withItem(worn: CharacterPayload, { itemId, itemName }: PlatinumItem): CharacterPayload {
  return { ...worn, itemId, itemName }
}

function withSlotItem(
  slots: unknown,
  slotId: string,
  item: PlatinumItem | null
): CharacterPayload[] {
  return records(slots).map((slot) =>
    item !== null && slot.slotId === slotId ? withItem(slot, item) : slot
  )
}

// 이름, 레벨, 옵션이 같은데 itemId만 다른 칭호가 있고, 계산은 그중 목록에 있는 itemId의 레벨 효과만 안다.
export function withListedTitle(character: ScoreEngineInput): ScoreEngineInput {
  const { equipment, items } = character
  const worn = titleItem.safeParse(slotOf(equipment.equipment, TITLE_SLOT_ID))

  if (!worn.success) {
    return character
  }

  const { itemId, itemName } = worn.data
  const level = platinumLevelOf(itemName)
  const titles = platinumSlotItemsOf('title', itemName)
  const listed = titles.find((title) => title.level === level)

  if (listed === undefined || listed.itemId === itemId) {
    return character
  }

  const slots = withSlotItem(equipment.equipment, TITLE_SLOT_ID, listed)
  const detail = items[itemId]
  const details = detail !== undefined ? { [listed.itemId]: detail } : {}

  return {
    ...character,
    equipment: { ...equipment, equipment: slots },
    items: { ...items, ...details }
  }
}

export function withPlatinumItems(
  character: ScoreEngineInput,
  { title, creature, weaponAvatar }: PlatinumItems,
  details: Readonly<Record<string, CharacterPayload>>
): ScoreEngineInput {
  const equipment = withSlotItem(character.equipment.equipment, TITLE_SLOT_ID, title)
  const avatar = withSlotItem(character.avatar.avatar, WEAPON_AVATAR_SLOT_ID, weaponAvatar)
  const [wornCreature] = records([character.creature.creature])
  let changedCreature = character.creature

  if (creature !== null && wornCreature !== undefined) {
    const creatureItem = withItem(wornCreature, creature)
    changedCreature = { ...character.creature, creature: creatureItem }
  }

  return {
    ...character,
    equipment: { ...character.equipment, equipment },
    avatar: { ...character.avatar, avatar },
    creature: changedCreature,
    items: { ...character.items, ...details }
  }
}

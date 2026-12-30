import { type ItemRarity, itemRarityOfGrade } from '#entities/character'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'

export type MaterialIconItem = Readonly<{
  key: string
  name: string
  itemId: string
  rarity: ItemRarity
  defaultPrice: string
}>

export const MATERIAL_ITEMS = {
  contradiction: {
    key: 'contradiction',
    name: '모순의 결정체',
    itemId: 'f1afc13118b2b07ec1e3b8c2f1958b03',
    rarity: 'rare',
    defaultPrice: '82,000'
  },
  harmony: {
    key: 'harmony',
    name: '조화의 결정체',
    itemId: '1f575027600618cabf8a3516601dfd29',
    rarity: 'unique',
    defaultPrice: '24,000'
  },
  clearCube: {
    key: 'clearCube',
    name: '무색 큐브 조각',
    itemId: '785e56a0ed4e3efd573da1f56a45217d',
    rarity: 'uncommon',
    defaultPrice: '98'
  },
  ryanCore: {
    key: 'ryanCore',
    name: '라이언 코어',
    itemId: '01a0ba48b5af060379a11fe43cc2b517',
    rarity: 'unique',
    defaultPrice: '120'
  },
  amplifyProtection: {
    key: 'amplifyProtection',
    name: '증폭 보호권',
    itemId: '55be75a1c024aac3ef84ed3bed5b8db9',
    rarity: 'uncommon',
    defaultPrice: '32,000,000'
  },
  equipmentProtection: {
    key: 'equipmentProtection',
    name: '장비 보호권',
    itemId: '8bc063c2b80179bc002f7dfb8203c4ab',
    rarity: 'uncommon',
    defaultPrice: '4,200,000'
  },
  purification: {
    key: 'purification',
    name: '이계 기운의 정화서',
    itemId: '0507e1440ba4d8b69652c7229b6b156a',
    rarity: 'rare',
    defaultPrice: '1,850,000'
  },
  amplifyTicket: {
    key: 'amplifyTicket',
    name: '증폭권',
    itemId: 'fac4ce61d490d3a006025c797abb5950',
    rarity: 'unique',
    defaultPrice: '78,000,000'
  },
  reinforceTicket: {
    key: 'reinforceTicket',
    name: '강화권',
    itemId: '15ba5152a73bcc878eb6c8d5cd35e60a',
    rarity: 'unique',
    defaultPrice: '89,000,000'
  }
} as const satisfies Record<string, MaterialIconItem>

export type CharacterSlot = Readonly<{
  slotId: string
  slot: string
  itemId: string | null
  rarity: ItemRarity | null
  current: number
}>

export const CHARACTER_EQUIPMENT: readonly CharacterSlot[] = storyCharacterDetail(
  'buffer'
).equipment.equipment.flatMap((item) => {
  if (item.slotId === null || item.slotId === 'TITLE') {
    return []
  }

  return [
    {
      slotId: item.slotId,
      slot: item.slotName ?? item.slotId,
      itemId: item.itemId,
      rarity: itemRarityOfGrade(item.itemRarity),
      current: item.reinforce ?? 0
    }
  ]
})

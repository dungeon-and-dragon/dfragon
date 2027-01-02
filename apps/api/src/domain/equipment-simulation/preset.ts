import { BUFFER_BUFF_LEVELS, isValidSwitchingEquipmentTotal } from '@dfragon/lib/buff-switching'
import { ENCHANT_GRADE_SLOTS } from '@dfragon/lib/enchant-grades'
import {
  equipmentSets,
  findEquipmentVariant,
  findOathCrystalVariant,
  findOathVariant,
  findWeaponVariant,
  isValidOathUpgrade,
  oathSets,
  PRIMEVAL_OATH_CRYSTAL_LIMIT,
  SWITCHING_EQUIPMENT_MAX,
  WEAPON_RELEASE_MAX
} from '@dfragon/lib/equipment-variants'
import { SLOT_ITEM_CATEGORIES } from '@dfragon/lib/lab-items'
import { isOathSetOption } from '@dfragon/lib/oath-set-options'
import { z } from 'zod'
import { simulatorCatalogChanges } from './catalog-changes.js'
import { type EquipmentChange } from './equipment.js'
import { CRYSTAL_SLOTS } from './oath.js'

// 현재 착용 장비가 20강을 넘으면 기존 수치를 유지하므로 저장 상한을 99로 둔다.
const PRESET_REINFORCE_LIMIT = 99
// 착용 정보가 없어도 확인할 수 있는 장비와 결정의 최대 조율 단계다.
const tune = z.int().min(0).max(3)
const enchantPattern = /^lab:[A-Z_]+:(dealer|buffer):[a-f0-9]{16}$/
const slotItemPattern = /^lab:(title|creature|aura):[a-f0-9]{16}$/
const skillKeyPattern = /^(0|[1-9][0-9]{0,9})$/
const crystalKey = z.enum(Array.from({ length: CRYSTAL_SLOTS }, (_, index) => String(index)))

const draft = z.strictObject({
  reinforce: z.int().min(0).max(PRESET_REINFORCE_LIMIT),
  amplified: z.boolean(),
  enchantId: z.string().regex(enchantPattern).nullable(),
  variantId: z.string().nullable(),
  tune,
  potency: z.int().min(0).max(100).nullable(),
  release: z.int().min(0).max(WEAPON_RELEASE_MAX).nullable()
}) satisfies z.ZodType<Omit<EquipmentChange, 'slotId'>>

const equipment = z.partialRecord(z.enum(ENCHANT_GRADE_SLOTS), draft).refine((slots) =>
  Object.entries(slots).every(([slot, change]) => {
    const { enchantId, variantId, potency, release } = change
    if (enchantId !== null && !enchantId.startsWith(`lab:${slot}:`)) {
      return false
    }

    if (variantId === null) {
      return potency === null && release === null
    }

    if (slot === 'WEAPON') {
      const weapon = findWeaponVariant(variantId)?.variant

      return (
        weapon !== undefined &&
        weapon.id === variantId &&
        change.tune <= weapon.maxTuneLevel &&
        potency === null &&
        (release === null || weapon.line === '해방')
      )
    }
    const item = findEquipmentVariant(variantId)

    return (
      item?.slotId === slot &&
      item.variant.id === variantId &&
      change.tune < item.variant.tuneSetPoints.length &&
      release === null &&
      (potency === null || item.variant.kind === '유일')
    )
  })
)

const slotItems = z
  .partialRecord(z.enum(SLOT_ITEM_CATEGORIES), z.string().regex(slotItemPattern))
  .refine((items) => Object.entries(items).every(([slot, id]) => id.startsWith(`lab:${slot}:`)))

const crystal = z.strictObject({ variantId: z.string().nullable(), tune })
const crystals = z.partialRecord(crystalKey, crystal).refine((slots) => {
  let primeval = 0
  for (const slot of Object.values(slots)) {
    if (slot?.variantId == null) {
      continue
    }
    const variant = findOathCrystalVariant(slot.variantId)?.variant
    if (variant?.id !== slot.variantId || slot.tune >= variant.tuneSetPoints.length) {
      return false
    }

    if (variant.rarity === '태초') {
      primeval += 1
    }
  }

  return primeval <= PRIMEVAL_OATH_CRYSTAL_LIMIT
})
const oath = z
  .strictObject({
    set: z
      .int()
      .refine((id) => oathSets().some(({ setId }) => setId === id))
      .nullable(),
    body: z
      .string()
      .refine((id) => findOathVariant(id)?.variant.id === id)
      .nullable(),
    crystals,
    upgrade: z
      .array(z.strictObject({ step: z.int(), option: z.string() }))
      .refine(isValidOathUpgrade)
      .nullable()
  })
  .refine((value) => {
    let targetSetId = value.set
    if (value.body !== null) {
      const bodyMatch = findOathVariant(value.body)
      if (bodyMatch === null) {
        return false
      }

      if (bodyMatch.setId !== null) {
        if (targetSetId !== null && bodyMatch.setId !== targetSetId) {
          return false
        }
        targetSetId = bodyMatch.setId
      }
    }

    for (const slot of Object.values(value.crystals)) {
      if (slot?.variantId == null) {
        continue
      }
      const crystalMatch = findOathCrystalVariant(slot.variantId)
      if (crystalMatch === null) {
        return false
      }

      if (targetSetId !== null && crystalMatch.setId !== targetSetId) {
        return false
      }
      targetSetId = crystalMatch.setId
    }

    return true
  })

const skillKey = z.string().regex(skillKeyPattern)
const upgrades = z.record(skillKey, z.literal([0, 1, 2]))
const platinum = z.literal([30, 35, 40, 45, 50, 60, 70, 75, 80, 85, 95, 100]).nullable()

// 공유 주소와 같은 편집 상태를 저장한다. 스킬 레벨 상한도 공유 주소 복원 규칙을 따른다.
export const simulatorPresetChanges = z
  .strictObject({
    version: z.literal(1),
    ...simulatorCatalogChanges,
    equipmentSet: z
      .string()
      .refine((id) => equipmentSets().some(({ setItemId }) => setItemId === id))
      .nullable(),
    equipment,
    slotItems,
    avatarPreset: z.literal('best').nullable(),
    buffLevel: z.int().min(0).max(BUFFER_BUFF_LEVELS.max).nullable(),
    switchingEquipment: z.int().min(0).max(SWITCHING_EQUIPMENT_MAX).nullable(),
    oath,
    oathSetOption: z.string().refine(isOathSetOption).nullable(),
    platinumLevels: z.strictObject({
      title: platinum,
      creature: platinum,
      weaponAvatar: z.literal([40, 45, 60, 70, 75, 80]).nullable()
    }),
    skillLevels: z.record(skillKey, z.int().min(0).max(999)),
    skillUpgrades: z.strictObject({ evolution: upgrades, enhancement: upgrades })
  })
  .refine(({ switchingEquipment, legendarySwitching }) => {
    return (
      switchingEquipment === null ||
      legendarySwitching === undefined ||
      isValidSwitchingEquipmentTotal(switchingEquipment, legendarySwitching)
    )
  })

export type SimulatorPresetChanges = z.output<typeof simulatorPresetChanges>

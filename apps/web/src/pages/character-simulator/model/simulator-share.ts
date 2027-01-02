import { type BuffSwitching, isSelectableSwitchingEquipment } from '@dfragon/lib/buff-switching'
import { z } from 'zod'
import { simulationCatalogChangesSchema } from '#entities/character-detail'
import { fromBase64Url, toBase64Url } from '#shared/lib/base64url'
import { BEST_AVATAR_PRESET } from './simulator-avatar'
import {
  catalogRequestOf,
  type SimulatorCatalogSource,
  simulatorCatalogView
} from './simulator-catalog'
import {
  draftOf,
  hasChanges,
  NO_CHANGES,
  NO_PLATINUM_LEVELS,
  NO_SKILL_UPGRADES,
  rowsInEquipmentSet,
  type SimulatorChanges,
  type SimulatorEquipmentSet,
  type SimulatorRow,
  type SimulatorSlot,
  simulatorReducer,
  slotItemChoiceOf,
  variantChoiceOf
} from './simulator-draft'
import {
  crystalChoiceOf,
  oathInSet,
  type SimulatorOath,
  type SimulatorOathCrystal
} from './simulator-oath'
import { oathSetOptionChangeOf, simulatorOathOptionOf } from './simulator-oath-option'
import { restoredUpgradeOf } from './simulator-oath-upgrade'

const slotDraftSchema = z.object({
  reinforce: z.number(),
  amplified: z.boolean(),
  enchantId: z.string().nullable(),
  variantId: z.string().nullable(),
  tune: z.number(),
  potency: z.number().nullable(),
  release: z.number().nullable()
})

// 레벨만큼 SP를 더해 가며 계산하므로, 주소창에서 고친 아주 큰 레벨로 화면이 멈추지 않게 게임 상한보다 넉넉한 값까지만 받는다.
const MAX_SAVED_SKILL_LEVEL = 999

const savedSkillLevelSchema = z.number().int().min(0).max(MAX_SAVED_SKILL_LEVEL)

function isSkillLevel(entry: [string, unknown]): entry is [string, number] {
  const [, level] = entry

  return savedSkillLevelSchema.safeParse(level).success
}

// 스킬 레벨은 시뮬레이션이라 상한과 선행 조건을 다시 보지 않고, 주소창에서 고친 값처럼 0 이상 정수가 아니거나 너무 큰 레벨만 버린다.
// 스킬 레벨을 더하기 전의 주소에는 키가 없다.
const savedSkillLevelsSchema = z
  .record(z.string(), z.unknown())
  .catch({})
  .transform((saved) => Object.fromEntries(Object.entries(saved).filter(isSkillLevel)))

const savedSkillUpgradeSchema = z.union([z.literal(0), z.literal(1), z.literal(2)])

type SavedSkillUpgrade = z.output<typeof savedSkillUpgradeSchema>

function isSkillUpgrade(entry: [string, unknown]): entry is [string, SavedSkillUpgrade] {
  const [, type] = entry

  return savedSkillUpgradeSchema.safeParse(type).success
}

const savedSkillUpgradesSchema = z
  .record(z.string(), z.unknown())
  .catch({})
  .transform((saved) => Object.fromEntries(Object.entries(saved).filter(isSkillUpgrade)))

// SimulatorChanges에 필드가 늘면 z.object가 그 키를 버려 공유한 주소에서 값만 빠지므로, 출력 타입이 맞는지 컴파일 때 확인한다.
export const savedChangesSchema = z.object({
  ...simulationCatalogChangesSchema.shape,
  equipmentSet: z.string().nullable(),
  equipment: z.record(z.string(), slotDraftSchema),
  slotItems: z.record(z.string(), z.string()),
  avatarPreset: z.literal(BEST_AVATAR_PRESET).nullable(),
  buffLevel: z.number().nullable(),
  switchingEquipment: z.number().nullable(),
  oath: z.object({
    set: z.number().nullable(),
    body: z.string().nullable(),
    crystals: z.record(
      z.string(),
      z.object({ variantId: z.string().nullable(), tune: z.number() })
    ),
    upgrade: z.array(z.object({ step: z.number(), option: z.string() })).nullable()
  }),
  // 서약 세트 선택지를 더하기 전의 주소에는 키가 없다.
  oathSetOption: z.string().nullable().catch(null),
  // 플래티넘 레벨을 더하기 전의 주소에는 키가 없다.
  platinumLevels: z
    .object({
      title: z.number().nullable(),
      creature: z.number().nullable(),
      weaponAvatar: z.number().nullable()
    })
    .catch(NO_PLATINUM_LEVELS),
  skillLevels: savedSkillLevelsSchema,
  // 스킬 개화와 강화를 더하기 전의 주소에는 키가 없다.
  skillUpgrades: z
    .object({ evolution: savedSkillUpgradesSchema, enhancement: savedSkillUpgradesSchema })
    .catch(NO_SKILL_UPGRADES)
}) satisfies z.ZodType<SimulatorChanges>

const searchSchema = z.object({
  changes: z.string().optional().catch(undefined)
})

type SavedSlotDraft = z.infer<typeof slotDraftSchema>
type SavedUpgrade = NonNullable<SimulatorChanges['oath']['upgrade']>

export type SimulatorSearch = Readonly<{ changes?: string | undefined }>

export type RestoreContext = Readonly<{
  wornRows: readonly SimulatorRow[]
  equipmentSet: SimulatorEquipmentSet
  wornOath: SimulatorOath
  avatarPresetAvailable: boolean
  switching: BuffSwitching | null
  catalog?: SimulatorCatalogSource | null
}>

// 라우터는 상위 route가 받은 원래 search 위에 이 결과를 덮으므로, 문자열이 아닌 값도 undefined로 덮어 버린다.
export function parseSimulatorSearch(search: Record<string, unknown>): SimulatorSearch {
  const { changes } = searchSchema.parse(search)

  return { changes }
}

export function encodeChanges(changes: SimulatorChanges): string | undefined {
  if (!hasChanges(changes)) {
    return undefined
  }

  return toBase64Url(JSON.stringify(changes))
}

function decodeChanges(saved: string): SimulatorChanges | null {
  let json: unknown

  // 주소창에서 고친 값처럼 읽을 수 없는 값은 버리고 착용한 상태로 연다.
  try {
    json = JSON.parse(fromBase64Url(saved))
  } catch {
    return null
  }

  const parsed = savedChangesSchema.safeParse(json)

  if (!parsed.success) {
    return null
  }

  return parsed.data
}

// 마법부여 선택지는 따로 받아 아직 없을 수 있다. 고른 id는 그대로 두고, 받은 선택지에 없으면 draftOf가 착용한 마법부여로 되돌린다.
function withEnchant(
  changes: SimulatorChanges,
  slot: SimulatorSlot,
  enchantId: string
): SimulatorChanges {
  const draft = draftOf(slot, changes)

  if (slot.empty && variantChoiceOf(slot, draft.variantId) === undefined) {
    return changes
  }

  return { ...changes, equipment: { ...changes.equipment, [slot.slotId]: { ...draft, enchantId } } }
}

function restoreSlot(
  changes: SimulatorChanges,
  slot: SimulatorSlot,
  saved: SavedSlotDraft | undefined
): SimulatorChanges {
  if (saved === undefined) {
    return changes
  }

  const { enchantId, ...draft } = saved
  const restored = simulatorReducer(changes, { type: 'change', slot, draft })

  if (enchantId === null) {
    return restored
  }

  if (slot.enchantChoicesStatus === 'success') {
    return simulatorReducer(restored, { type: 'change', slot, draft: { enchantId } })
  }

  return withEnchant(restored, slot, enchantId)
}

function restoreRows(
  changes: SimulatorChanges,
  rows: readonly SimulatorRow[],
  saved: SimulatorChanges
): SimulatorChanges {
  return rows.reduce((restored, row) => {
    if (row.kind === 'equipment') {
      return restoreSlot(restored, row.slot, saved.equipment[row.slot.slotId])
    }

    const id = saved.slotItems[row.slotItem.category]

    if (id === undefined) {
      return restored
    }

    if (row.slotItem.choicesStatus === 'success') {
      return simulatorReducer(restored, { type: 'slotItem', slotItem: row.slotItem, id })
    }

    // 칭호, 크리쳐, 오라 선택지도 실험실 목록에서 따로 받아 아직 없을 수 있어, 고른 id를 그대로 두고 slotItemChoiceOf가 거른다.
    const slotItems = { ...restored.slotItems, [row.slotItem.category]: id }

    return { ...restored, slotItems }
  }, changes)
}

function restoreUpgrade(
  changes: SimulatorChanges,
  oath: SimulatorOath,
  saved: SavedUpgrade | null
): SimulatorChanges {
  if (saved === null || oath.upgrade === null) {
    return changes
  }

  const upgrade = restoredUpgradeOf(oath.upgrade, saved)

  return { ...changes, oath: { ...changes.oath, upgrade } }
}

function restoresPrimeval(
  crystal: SimulatorOathCrystal,
  saved: SimulatorChanges['oath']['crystals']
): boolean {
  const variantId = saved[crystal.slotNo]?.variantId ?? null

  return crystalChoiceOf(crystal, variantId)?.rarity === 'primordial'
}

function restoreOath(
  changes: SimulatorChanges,
  wornOath: SimulatorOath,
  saved: SimulatorChanges['oath']
): SimulatorChanges {
  const withSet =
    saved.set !== null
      ? simulatorReducer(changes, { type: 'oathSet', oath: wornOath, setId: saved.set })
      : changes

  const body = oathInSet(wornOath, withSet.oath.set).body
  const withBody =
    saved.body !== null && body !== null
      ? simulatorReducer(withSet, { type: 'oathBody', body, id: saved.body })
      : withSet

  // 서약이 없는 캐릭터는 본체를 고르면 서약 세트도 바뀌므로, 결정은 본체까지 고른 세트에서 찾는다.
  const oath = oathInSet(wornOath, withBody.oath.set)
  // 태초 결정 상한에 걸리지 않게 태초가 아닌 결정을 먼저 바꾼다.
  const crystals = oath.crystals.toSorted(
    (left, right) =>
      Number(restoresPrimeval(left, saved.crystals)) -
      Number(restoresPrimeval(right, saved.crystals))
  )

  const withCrystals = crystals.reduce((restored, crystal) => {
    const draft = saved.crystals[crystal.slotNo]

    if (draft === undefined) {
      return restored
    }

    return simulatorReducer(restored, { type: 'crystal', oath, crystal, draft })
  }, withBody)

  return restoreUpgrade(withCrystals, oath, saved.upgrade)
}

function restoreEtc(
  changes: SimulatorChanges,
  context: RestoreContext,
  saved: SimulatorChanges
): SimulatorChanges {
  const { avatarPresetAvailable, switching } = context
  const withAvatar =
    saved.avatarPreset !== null && avatarPresetAvailable
      ? simulatorReducer(changes, { type: 'avatarPreset', preset: saved.avatarPreset })
      : changes

  if (switching === null) {
    return withAvatar
  }

  const withBuffLevel =
    saved.buffLevel !== null
      ? simulatorReducer(withAvatar, { type: 'buffLevel', switching, level: saved.buffLevel })
      : withAvatar

  const withUnique =
    saved.switchingEquipment === null ||
    !isSelectableSwitchingEquipment(switching, saved.switchingEquipment)
      ? withBuffLevel
      : simulatorReducer(withBuffLevel, {
          type: 'switchingEquipment',
          switching,
          count: saved.switchingEquipment
        })

  if (saved.legendarySwitching === undefined) {
    return withUnique
  }

  return simulatorReducer(withUnique, {
    type: 'legendarySwitching',
    switching,
    count: saved.legendarySwitching
  })
}

export function simulatorCatalogFor(context: RestoreContext, changes: SimulatorChanges) {
  if (!context.catalog) {
    return undefined
  }

  const addsCreature = context.wornRows.some(
    (row) =>
      row.kind === 'slotItem' &&
      row.slotItem.category === 'creature' &&
      slotItemChoiceOf(row.slotItem, changes) !== null
  )

  return simulatorCatalogView(context.catalog, changes.avatarPreset, addsCreature)
}

export function simulatorCatalogRequest(context: RestoreContext, changes: SimulatorChanges) {
  return catalogRequestOf(changes, simulatorCatalogFor(context, changes) ?? null)
}

/**
 * 주소에 남긴 변경을 화면에서 고르는 것과 같은 순서로 다시 적용한다. 그 캐릭터가 장비를 바꿨거나 선택 목록이 바뀌어 고를 수 없게 된
 * 값은 버려 착용한 값으로 둔다.
 */
export function restoreChanges(
  context: RestoreContext,
  saved: string | undefined
): SimulatorChanges {
  const decoded = saved !== undefined ? decodeChanges(saved) : null

  if (decoded === null) {
    return NO_CHANGES
  }

  return revalidateChanges(context, decoded)
}

export function revalidateChanges(
  context: RestoreContext,
  decoded: SimulatorChanges
): SimulatorChanges {
  const { wornRows, equipmentSet, wornOath } = context
  const withSet =
    decoded.equipmentSet !== null
      ? simulatorReducer(NO_CHANGES, {
          type: 'equipmentSet',
          rows: wornRows,
          equipmentSet,
          setItemId: decoded.equipmentSet
        })
      : NO_CHANGES

  const rows = rowsInEquipmentSet(wornRows, withSet.equipmentSet)
  const withRows = restoreRows(withSet, rows, decoded)
  const withOath = restoreOath(withRows, wornOath, decoded.oath)
  const oath = oathInSet(wornOath, withOath.oath.set)
  const oathOption = simulatorOathOptionOf(rows, oath, withOath)
  const option = oathSetOptionChangeOf(oathOption, decoded.oathSetOption)
  const withOption = simulatorReducer(withOath, { type: 'oathSetOption', option })
  const withEtc = restoreEtc(withOption, context, decoded)

  const { platinumLevels, skillLevels, skillUpgrades, avatarEmblems, buffPlatinum, artifacts } =
    decoded
  // 목록을 받기 전에 불러온 프리셋은 선택을 보관하고, 요청을 만들 때 목록과 대조한다.
  const catalog = catalogRequestOf(
    { avatarEmblems, buffPlatinum, artifacts },
    simulatorCatalogFor(context, withEtc)
  )
  // 칭호와 크리쳐 선택지를 아직 받지 못했을 수 있어 고른 레벨을 그대로 두고, 고를 수 없는 레벨은 simulatorPlatinumsOf가 거른다.
  const withPlatinum = { ...withEtc, ...catalog, platinumLevels }
  const withLevels = simulatorReducer(withPlatinum, { type: 'skillLevels', skillLevels })

  return simulatorReducer(withLevels, { type: 'skillUpgrades', skillUpgrades })
}

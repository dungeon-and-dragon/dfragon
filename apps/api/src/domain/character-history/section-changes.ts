import { z } from 'zod'
import {
  byKey,
  type ChangedItem,
  itemSchema,
  namedItem,
  orderedKeys,
  parseEach
} from './change-items.js'

type Difference<T> = { before: T | null; after: T | null }
type CrystalItem = ChangedItem & { tune: number | null }
type AvatarChange = { slotId: string; slotName: string } & (
  | ({ kind: 'avatar' | 'clone' } & Difference<ChangedItem>)
  | ({ kind: 'emblem'; slotNo: number } & Difference<ChangedItem>)
  | ({ kind: 'option' } & Difference<string>)
)

type OathChange =
  | ({ kind: 'info' } & Difference<ChangedItem>)
  | ({ kind: 'crystal'; slotNo: number } & Difference<CrystalItem>)
  | ({ kind: 'tune'; slotNo: number; item: ChangedItem } & Difference<number>)
  | ({ kind: 'setName' | 'setOptionName' | 'setRarityName' } & Difference<string>)
  | ({ kind: 'point' } & Difference<number>)
  | ({ kind: 'upgrade'; stepName: string } & Difference<string>)

const text = z.string().nullable().catch(null)
const entries = z.array(z.unknown()).catch([])
const emblemSchema = itemSchema.extend({ slotNo: z.int() })
const avatarSchema = itemSchema.extend({
  slotId: z.string(),
  slotName: z.string(),
  clone: itemSchema.nullable().catch(null),
  optionAbility: text,
  emblems: entries
})

function itemDifference(
  before: ChangedItem | null,
  after: ChangedItem | null
): Difference<ChangedItem> | null {
  if (
    before?.itemId === after?.itemId &&
    before?.itemName === after?.itemName &&
    before?.itemRarity === after?.itemRarity
  ) {
    return null
  }

  const previous = before && namedItem(before)
  const current = after && namedItem(after)

  return { before: previous, after: current }
}

export function readAvatar(data: unknown) {
  return byKey(parseEach(avatarSchema, entries.parse(data)), (item) => item.slotId)
}

type Avatar = ReturnType<typeof readAvatar>

export function avatarChangesBetween(previous: Avatar, current: Avatar): AvatarChange[] {
  const changes: AvatarChange[] = []
  for (const slotId of orderedKeys(current, previous)) {
    const before = previous.get(slotId)
    const after = current.get(slotId)
    const slot = { slotId, slotName: after?.slotName ?? before?.slotName ?? slotId }
    const avatar = itemDifference(before ?? null, after ?? null)
    if (avatar) {
      changes.push({ ...slot, kind: 'avatar', ...avatar })
    }

    if (!before || !after || before.itemId !== after.itemId) {
      continue
    }
    const clone = itemDifference(before.clone, after.clone)
    if (clone) {
      changes.push({ ...slot, kind: 'clone', ...clone })
    }

    if (before.optionAbility !== after.optionAbility) {
      changes.push({
        ...slot,
        kind: 'option',
        before: before.optionAbility,
        after: after.optionAbility
      })
    }
    const oldEmblems = byKey(parseEach(emblemSchema, before.emblems), (item) => item.slotNo)
    const newEmblems = byKey(parseEach(emblemSchema, after.emblems), (item) => item.slotNo)
    for (const slotNo of orderedKeys(newEmblems, oldEmblems)) {
      const emblem = itemDifference(oldEmblems.get(slotNo) ?? null, newEmblems.get(slotNo) ?? null)
      if (emblem) {
        changes.push({ ...slot, kind: 'emblem', slotNo, ...emblem })
      }
    }
  }

  return changes
}

const crystalSchema = itemSchema.extend({
  slotNo: z.int().min(0).max(10),
  tune: z.object({ level: z.number() }).nullable().catch(null)
})
const optionSchema = z.object({ stepName: z.string(), optionName: text })
const oathSchema = z.object({
  info: itemSchema
    .extend({
      oathUpgrade: z.object({ options: entries }).nullable().catch(null)
    })
    .nullable()
    .catch(null),
  setInfo: z
    .object({
      setName: text,
      setOptionName: text,
      setRarityName: text,
      active: z
        .object({ setPoint: z.object({ current: z.number() }) })
        .nullable()
        .catch(null)
    })
    .nullable()
    .catch(null),
  crystal: entries
})

export function readOath(data: unknown) {
  const { info, setInfo, crystal } = oathSchema.safeParse(data).data ?? {
    info: null,
    setInfo: null,
    crystal: []
  }

  return {
    info,
    setInfo,
    crystals: byKey(parseEach(crystalSchema, crystal), (item) => item.slotNo),
    options: byKey(
      parseEach(optionSchema, info?.oathUpgrade?.options ?? []),
      (option) => option.stepName
    )
  }
}

type Oath = ReturnType<typeof readOath>

function crystalItem(item: z.output<typeof crystalSchema>): CrystalItem {
  const tune = item.tune?.level ?? null

  return { ...namedItem(item), tune }
}

export function oathChangesBetween(previous: Oath, current: Oath): OathChange[] {
  const changes: OathChange[] = []
  const info = itemDifference(previous.info, current.info)
  if (info) {
    changes.push({ kind: 'info', ...info })
  }

  for (const kind of ['setName', 'setOptionName', 'setRarityName'] as const) {
    const before = previous.setInfo?.[kind] ?? null
    const after = current.setInfo?.[kind] ?? null
    if (before !== after) {
      changes.push({ kind, before, after })
    }
  }
  const beforePoint = previous.setInfo?.active?.setPoint.current ?? null
  const afterPoint = current.setInfo?.active?.setPoint.current ?? null
  if (beforePoint !== afterPoint) {
    changes.push({ kind: 'point', before: beforePoint, after: afterPoint })
  }

  for (const slotNo of orderedKeys(current.crystals, previous.crystals).sort((a, b) => a - b)) {
    const before = previous.crystals.get(slotNo)
    const after = current.crystals.get(slotNo)
    const crystal = itemDifference(before ?? null, after ?? null)
    if (crystal) {
      changes.push({
        kind: 'crystal',
        slotNo,
        before: before ? crystalItem(before) : null,
        after: after ? crystalItem(after) : null
      })
    } else if (after && before?.tune?.level !== after.tune?.level) {
      changes.push({
        kind: 'tune',
        slotNo,
        item: namedItem(after),
        before: before?.tune?.level ?? null,
        after: after.tune?.level ?? null
      })
    }
  }

  for (const stepName of orderedKeys(current.options, previous.options)) {
    const before = previous.options.get(stepName)?.optionName ?? null
    const after = current.options.get(stepName)?.optionName ?? null
    if (before !== after) {
      changes.push({ kind: 'upgrade', stepName, before, after })
    }
  }

  return changes
}

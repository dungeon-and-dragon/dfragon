import type { StoredCharacterSection } from '@dfragon/database'
import { z } from 'zod'
import {
  byKey,
  type ChangedItem,
  itemSchema,
  namedItem,
  orderedKeys,
  parseEach
} from './change-items.js'
import {
  avatarChangesBetween,
  readAvatar,
  oathChangesBetween,
  readOath
} from './section-changes.js'

// 안개 융화는 각 시점의 레벨만 채우고 변경점을 만들지 않는다.
export const CHANGE_SECTIONS = [
  'equipment',
  'creature',
  'mist_assimilation',
  'avatar',
  'oath',
  'skill_style'
] as const

type ChangeValue = number | string | null

export type CharacterFieldChange = {
  field: 'reinforce' | 'amplify' | 'refine' | 'tune' | 'enchant' | 'rarity' | 'point'
  name: string | null
  before: ChangeValue
  after: ChangeValue
}

export type CharacterChangeItem =
  | ({
      kind: 'equipment'
      slotId: string
      slotName: string
      replaced: ChangedItem | null
      fields: CharacterFieldChange[]
    } & NullableItem)
  | ({ kind: 'artifact'; slotColor: string; replaced: ChangedItem | null } & NullableItem)
  | { kind: 'set'; setItemId: string; setItemName: string; fields: CharacterFieldChange[] }

type NullableItem = { itemId: string | null; itemName: string | null; itemRarity: string | null }

export type CharacterChangePoint = {
  observedAt: string
  first: boolean
  setPoint: number | null
  mistLevel: number | null
  items: CharacterChangeItem[]
  skillCode: string | null
  avatarChanges: ReturnType<typeof avatarChangesBetween>
  oathChanges: ReturnType<typeof oathChangesBetween>
}

const valueSchema = z.union([z.number(), z.string()]).nullable().catch(null)

const equipmentItemSchema = z.looseObject({
  slotId: z.string(),
  slotName: z.string(),
  itemId: z.string(),
  itemName: z.string(),
  itemRarity: z.string().nullable().catch(null),
  reinforce: z.number().nullable().catch(null),
  amplificationName: z.string().nullable().catch(null),
  refine: z.number().nullable().catch(null),
  tune: z.array(z.looseObject({ level: z.number().nullable().catch(null) })).catch([]),
  enchant: z
    .looseObject({ status: z.array(z.unknown()).catch([]) })
    .nullable()
    .catch(null)
})

const enchantStatusSchema = z.looseObject({ name: z.string(), value: valueSchema })

const setSchema = z.looseObject({
  setItemId: z.string(),
  setItemName: z.string(),
  setItemRarityName: z.string().nullable().catch(null),
  active: z
    .looseObject({
      setPoint: z
        .looseObject({ current: z.number().nullable().catch(null) })
        .nullable()
        .catch(null)
    })
    .nullable()
    .catch(null)
})

const setPointSchema = setSchema.pick({ active: true })
const mistSchema = z.object({ level: z.number().nullable() }).catch({ level: null })

const artifactSchema = itemSchema.extend({ slotColor: z.string() })
const skillSchema = z.object({ hash: z.string().trim().min(1) })

const equipmentBodySchema = z.looseObject({
  equipment: z.array(z.unknown()).catch([]),
  setItemInfo: z.array(z.unknown()).catch([])
})

const creatureBodySchema = z.looseObject({
  creature: z
    .looseObject({ artifact: z.array(z.unknown()).catch([]) })
    .nullable()
    .catch(null)
})

type EquipmentItem = z.output<typeof equipmentItemSchema>
type SetInfo = z.output<typeof setSchema>
type Artifact = z.output<typeof artifactSchema>

function changed(
  field: CharacterFieldChange['field'],
  before: ChangeValue,
  after: ChangeValue,
  name: string | null = null
): CharacterFieldChange[] {
  if (before === after) {
    return []
  }

  return [{ field, name, before, after }]
}

function tuneLevel(item: EquipmentItem): number | null {
  const [tune] = item.tune

  if (tune === undefined) {
    return null
  }

  return tune.level
}

function enchantValues(item: EquipmentItem): Map<string, ChangeValue> {
  const statuses = parseEach(enchantStatusSchema, item.enchant?.status ?? [])

  return new Map(statuses.map(({ name, value }) => [name, value]))
}

// 강화와 증폭은 같은 `reinforce` 칸이고, 증폭 속성 이름이 있으면 증폭이다.
function reinforceChanges(before: EquipmentItem, after: EquipmentItem): CharacterFieldChange[] {
  const amplified = after.amplificationName !== null
  const sameKind = (before.amplificationName !== null) === amplified

  if (sameKind && before.reinforce === after.reinforce) {
    return []
  }

  const field = amplified ? 'amplify' : 'reinforce'

  return [{ field, name: null, before: before.reinforce, after: after.reinforce }]
}

function enchantChanges(before: EquipmentItem, after: EquipmentItem): CharacterFieldChange[] {
  const previous = enchantValues(before)
  const current = enchantValues(after)

  return orderedKeys(current, previous).flatMap((name) =>
    changed('enchant', previous.get(name) ?? null, current.get(name) ?? null, name)
  )
}

function itemFieldChanges(before: EquipmentItem, after: EquipmentItem): CharacterFieldChange[] {
  return [
    ...reinforceChanges(before, after),
    ...changed('refine', before.refine, after.refine),
    ...changed('tune', tuneLevel(before), tuneLevel(after)),
    ...enchantChanges(before, after)
  ]
}

function currentItem(item: ChangedItem | undefined): NullableItem {
  if (item === undefined) {
    return { itemId: null, itemName: null, itemRarity: null }
  }

  return namedItem(item)
}

function equipmentItemChange(
  before: EquipmentItem | undefined,
  after: EquipmentItem | undefined
): CharacterChangeItem[] {
  const slot = after ?? before

  if (slot === undefined) {
    return []
  }

  const { slotId, slotName } = slot
  const item = currentItem(after)

  if (before === undefined || after === undefined || before.itemId !== after.itemId) {
    const replaced = before !== undefined ? namedItem(before) : null

    return [{ kind: 'equipment', slotId, slotName, ...item, replaced, fields: [] }]
  }

  const fields = itemFieldChanges(before, after)

  if (fields.length === 0) {
    return []
  }

  return [{ kind: 'equipment', slotId, slotName, ...item, replaced: null, fields }]
}

function setChange(before: SetInfo | undefined, after: SetInfo | undefined): CharacterChangeItem[] {
  const set = after ?? before

  if (set === undefined) {
    return []
  }

  const fields = [
    ...changed('rarity', before?.setItemRarityName ?? null, after?.setItemRarityName ?? null),
    ...changed(
      'point',
      before?.active?.setPoint?.current ?? null,
      after?.active?.setPoint?.current ?? null
    )
  ]

  if (fields.length === 0) {
    return []
  }

  return [{ kind: 'set', setItemId: set.setItemId, setItemName: set.setItemName, fields }]
}

type EquipmentBody = z.output<typeof equipmentBodySchema>

function currentSetPoint({ setItemInfo }: EquipmentBody): number | null {
  for (const set of setItemInfo) {
    const point = setPointSchema.safeParse(set).data?.active?.setPoint?.current

    if (point != null) {
      return point
    }
  }

  return null
}

function equipmentChanges(previous: EquipmentBody, current: EquipmentBody): CharacterChangeItem[] {
  const previousItems = byKey(
    parseEach(equipmentItemSchema, previous.equipment),
    (item) => item.slotId
  )
  const currentItems = byKey(
    parseEach(equipmentItemSchema, current.equipment),
    (item) => item.slotId
  )
  const previousSets = byKey(parseEach(setSchema, previous.setItemInfo), (set) => set.setItemId)
  const currentSets = byKey(parseEach(setSchema, current.setItemInfo), (set) => set.setItemId)
  const items = orderedKeys(currentItems, previousItems).flatMap((slotId) =>
    equipmentItemChange(previousItems.get(slotId), currentItems.get(slotId))
  )
  const sets = orderedKeys(currentSets, previousSets).flatMap((setItemId) =>
    setChange(previousSets.get(setItemId), currentSets.get(setItemId))
  )

  return [...items, ...sets]
}

function artifactChange(
  before: Artifact | undefined,
  after: Artifact | undefined
): CharacterChangeItem[] {
  const slot = after ?? before

  if (slot === undefined || before?.itemId === after?.itemId) {
    return []
  }

  const replaced = before !== undefined ? namedItem(before) : null
  const item = currentItem(after)

  return [{ kind: 'artifact', slotColor: slot.slotColor, ...item, replaced }]
}

function creatureChanges(before: unknown, after: unknown): CharacterChangeItem[] {
  const previous = creatureBodySchema.parse(before).creature?.artifact ?? []
  const current = creatureBodySchema.parse(after).creature?.artifact ?? []
  const previousArtifacts = byKey(parseEach(artifactSchema, previous), (item) => item.slotColor)
  const currentArtifacts = byKey(parseEach(artifactSchema, current), (item) => item.slotColor)

  return orderedKeys(currentArtifacts, previousArtifacts).flatMap((slotColor) =>
    artifactChange(previousArtifacts.get(slotColor), currentArtifacts.get(slotColor))
  )
}

type SectionBody = StoredCharacterSection['data']

function groupSections(first: number, rows: readonly StoredCharacterSection[]) {
  const groups = new Map<number, Map<string, StoredCharacterSection>>([[first, new Map()]])

  for (const row of rows) {
    const at = row.observedAt.getTime()
    const sections = groups.get(at) ?? new Map<string, StoredCharacterSection>()

    sections.set(row.section, row)
    groups.set(at, sections)
  }

  return [...groups].sort(([left], [right]) => left - right)
}

export function projectCharacterChanges(
  firstObservedAt: Date | null,
  rows: readonly StoredCharacterSection[]
): CharacterChangePoint[] {
  if (firstObservedAt === null) {
    return []
  }

  const firstAt = firstObservedAt.getTime()
  const changes: CharacterChangePoint[] = []
  let previousEquipment: EquipmentBody | undefined
  let previousCreature: SectionBody | undefined
  let previousAvatar: ReturnType<typeof readAvatar> | undefined
  let previousOath: ReturnType<typeof readOath> | undefined
  let skillCode: string | null = null
  let setPoint: number | null = null
  let mistLevel: number | null = null

  for (const [at, sections] of groupSections(firstAt, rows)) {
    const items: CharacterChangeItem[] = []
    const equipment = sections.get('equipment')?.data
    const creature = sections.get('creature')?.data
    const mist = sections.get('mist_assimilation')?.data
    const avatar = sections.get('avatar')?.data
    const oath = sections.get('oath')?.data
    const skill = sections.get('skill_style')
    const avatarChanges: CharacterChangePoint['avatarChanges'] = []
    const oathChanges: CharacterChangePoint['oathChanges'] = []

    if (equipment !== undefined) {
      const current = equipmentBodySchema.parse(equipment)

      if (previousEquipment !== undefined && at > firstAt) {
        items.push(...equipmentChanges(previousEquipment, current))
      }

      previousEquipment = current
      setPoint = currentSetPoint(current)
    }

    if (creature !== undefined) {
      if (previousCreature !== undefined && at > firstAt) {
        items.push(...creatureChanges(previousCreature, creature))
      }

      previousCreature = creature
    }

    if (mist !== undefined) {
      mistLevel = mistSchema.parse(mist.mistAssimilation).level
    }

    if (avatar !== undefined) {
      const current = readAvatar(avatar.avatar)
      if (previousAvatar !== undefined && at > firstAt) {
        avatarChanges.push(...avatarChangesBetween(previousAvatar, current))
      }
      previousAvatar = current
    }

    if (oath !== undefined) {
      const current = readOath(oath.oath)
      if (previousOath !== undefined && at > firstAt) {
        oathChanges.push(...oathChangesBetween(previousOath, current))
      }
      previousOath = current
    }

    if (skill !== undefined) {
      skillCode = skillSchema.safeParse(skill.data.skill).data?.hash ?? null
    }

    const first = at === firstAt

    if (
      first ||
      items.length > 0 ||
      avatarChanges.length > 0 ||
      oathChanges.length > 0 ||
      (at > firstAt && skill !== undefined && !skill.skillCodeOnly)
    ) {
      const observedAt = new Date(at).toISOString()
      changes.push({
        observedAt,
        first,
        setPoint,
        mistLevel,
        items,
        skillCode,
        avatarChanges,
        oathChanges
      })
    }
  }

  return changes
}

import type { AVATAR_LOOK_SLOTS } from '@dfragon/lib/avatar-look'
import type { EnchantGradeSlot } from '@dfragon/lib/enchant-grades'
import type { SlotItemCategory } from '@dfragon/lib/lab-items'
import {
  ARTIFACT_SLOT_COLORS,
  PLATINUM_AVATAR_SLOTS,
  type ArtifactSlotColor,
  type PlatinumAvatarSlot
} from '@dfragon/lib/simulator-catalog'
import type { EnchantOption, ItemView } from '#entities/character'
import type { LabEnchantCard } from '#entities/item'
import type { ConversionPrice } from '#pages/character-simulator/api/useConversionPrices'
import { type CatalogChoice, catalogRequestOf, findCatalogOption } from './simulator-catalog'
import {
  blackFangConversionOf,
  draftOf,
  NO_CHANGES,
  resolvedItemsOf,
  rowsInEquipmentSet,
  sameEnchantLabels,
  type SimulatorChanges,
  type SimulatorSlot,
  slotItemChoiceOf,
  variantChoiceOf,
  type WeaponTuneStage
} from './simulator-draft'
import {
  crystalDraftOf,
  crystalItemOf,
  crystalsInDisplayOrder,
  oathBodyItemOf,
  oathInSet,
  type OathChanges
} from './simulator-oath'
import { type RestoreContext, simulatorCatalogFor } from './simulator-share'

type Difference<T> = Readonly<{ before: T; after: T }>
type EquipmentChange = Readonly<{ slotId: EnchantGradeSlot }> &
  (
    | ({ kind: 'item' } & Difference<ItemView>)
    | ({ kind: 'reinforce' } & Difference<{ reinforce: number; amplified: boolean }>)
    | ({ kind: 'enchant' } & Difference<readonly EnchantOption[]>)
    | ({ kind: 'tune' } & Difference<WeaponTuneStage>)
    | ({ kind: 'potency' | 'release' } & Difference<number | null>)
  )
type CrystalChange = Readonly<{ displayNo: number }> &
  (({ kind: 'crystal' } & Difference<ItemView>) | ({ kind: 'crystalTune' } & Difference<number>))
type Price = Pick<LabEnchantCard, 'unitPrice' | 'cost'>
type Currency = NonNullable<Price['cost']>
type CatalogChange = (
  | {
      kind: 'avatarEmblem'
      avatarSlotId: (typeof AVATAR_LOOK_SLOTS)[number]
      socketNo: number
      platinum: boolean
    }
  | { kind: 'buffPlatinum'; avatarSlotId: PlatinumAvatarSlot }
  | { kind: 'artifact'; color: ArtifactSlotColor }
) &
  Difference<string | null> & { pending: boolean }

export type SimulatorDifference = (
  | EquipmentChange
  | CrystalChange
  | ({ kind: 'slotItem'; category: SlotItemCategory } & Difference<ItemView>)
  | ({ kind: 'oathBody' } & Difference<ItemView>)
  | ({ kind: 'oathUpgrade' } & Difference<OathChanges['upgrade']>)
  | ({ kind: 'equipmentSet' | 'avatarPreset' | 'oathSetOption' } & Difference<string | null>)
  | ({ kind: 'oathSet' | 'buffLevel' | 'switchingEquipment' } & Difference<number | null>)
  | ({ kind: 'legendarySwitching'; pending: true } & Difference<number>)
  | CatalogChange
) & { price?: Price }

function costOf(entries: readonly SimulatorDifference[]) {
  let gold = 0
  let unknown = 0
  const currencies = new Map<string, Currency>()
  for (const { price } of entries) {
    if (price === undefined) {
      continue
    }
    const { cost, unitPrice } = price
    if (cost !== null) {
      const previous = currencies.get(cost.currencyName)?.count ?? 0
      currencies.set(cost.currencyName, { ...cost, count: previous + cost.count })
    } else if (unitPrice !== null) {
      gold += unitPrice
    } else {
      unknown++
    }
  }

  return { gold, currencies: [...currencies.values()], unknown }
}

// 같은 옵션의 카드는 대체 구매 수단이다. 가격이 있는 대표 카드 하나만 집계한다.
function cardPrice(cards: readonly LabEnchantCard[]): Price {
  const card =
    cards.find(({ unitPrice }) => unitPrice !== null) ?? cards.find(({ cost }) => cost !== null)

  const unitPrice = card?.unitPrice ?? null
  const cost = card?.cost ?? null

  return { unitPrice, cost }
}

function conversionPrice(
  slot: SimulatorSlot,
  variantId: string | null,
  conversions: readonly ConversionPrice[]
): Price | undefined {
  const name = blackFangConversionOf(slot, variantId)
  if (name === null) {
    return undefined
  }

  const unitPrice = conversions.find(({ itemName }) => itemName === name)?.unitPrice ?? null

  return { unitPrice, cost: null }
}

type Entries = {
  direct: SimulatorDifference[]
  automatic: (SimulatorDifference & { reason: 'set' | 'consecration' })[]
}

function equipmentDifferences(
  { direct, automatic }: Entries,
  { wornRows }: RestoreContext,
  changes: SimulatorChanges,
  conversions: readonly ConversionPrice[]
) {
  const rows = rowsInEquipmentSet(wornRows, changes.equipmentSet)
  const wornItems = resolvedItemsOf(wornRows, NO_CHANGES)
  const items = resolvedItemsOf(rows, changes)

  for (const [index, row] of rows.entries()) {
    if (row.kind === 'slotItem') {
      const { slotItem } = row
      const id = slotItemChoiceOf(slotItem, changes)
      const choice = slotItem.choices.find((candidate) => candidate.id === id)
      if (choice !== undefined && id !== slotItem.wornChoiceId) {
        const after = { itemId: choice.itemId, itemName: choice.name, rarity: choice.rarity }
        direct.push({
          kind: 'slotItem',
          category: slotItem.category,
          before: slotItem,
          after,
          price: cardPrice(choice.cards)
        })
      }
      continue
    }

    const worn = wornRows[index]
    if (worn?.kind !== 'equipment') {
      continue
    }

    const { slot } = row
    const { slotId } = slot
    const original = draftOf(worn.slot, NO_CHANGES)
    const projected = draftOf(slot, NO_CHANGES)
    const draft = draftOf(slot, changes)
    const before = wornItems[slotId] ?? worn.slot
    const after = items[slotId] ?? slot
    if (before.itemId !== after.itemId) {
      const entry = { kind: 'item', slotId, before, after } as const
      if (draft.variantId !== projected.variantId || draft.release !== projected.release) {
        direct.push({ ...entry, price: conversionPrice(slot, draft.variantId, conversions) })
      } else {
        const reason = projected.variantId !== original.variantId ? 'set' : 'consecration'
        automatic.push({ ...entry, reason })
      }
    }

    if (original.reinforce !== draft.reinforce || original.amplified !== draft.amplified) {
      direct.push({
        kind: 'reinforce',
        slotId,
        before: { reinforce: original.reinforce, amplified: original.amplified },
        after: { reinforce: draft.reinforce, amplified: draft.amplified }
      })
    }
    const wornTune = variantChoiceOf(worn.slot, original.variantId)?.weapon?.tuned
      ? 'complete'
      : original.tune
    const nextTune = variantChoiceOf(slot, draft.variantId)?.weapon?.tuned ? 'complete' : draft.tune
    if (wornTune !== nextTune) {
      const entry = { kind: 'tune', slotId, before: wornTune, after: nextTune } as const
      const projectedTune = variantChoiceOf(slot, projected.variantId)?.weapon?.tuned
        ? 'complete'
        : projected.tune
      if (nextTune === projectedTune) {
        automatic.push({ ...entry, reason: 'set' })
      } else {
        direct.push(entry)
      }
    }

    for (const kind of ['potency', 'release'] as const) {
      if (original[kind] === draft[kind]) {
        continue
      }
      const entry = { kind, slotId, before: original[kind], after: draft[kind] }
      if (draft[kind] === projected[kind]) {
        automatic.push({ ...entry, reason: 'set' })
      } else {
        direct.push(entry)
      }
    }

    const enchant = slot.enchantChoices.find(({ id }) => id === draft.enchantId)
    if (enchant !== undefined && !sameEnchantLabels(slot.enchants, enchant.options)) {
      direct.push({
        kind: 'enchant',
        slotId,
        before: slot.enchants,
        after: enchant.options,
        price: cardPrice(enchant.cards)
      })
    }
  }
}

function catalogSelection(choice: CatalogChoice | undefined, optionId: string | null) {
  const option = findCatalogOption(choice, optionId)
  const before = choice?.wornItemName ?? null
  const after = option?.itemName ?? option?.itemRarity ?? optionId

  return { before, after, pending: option?.status === 'pending' }
}

function catalogDifferences(context: RestoreContext, changes: SimulatorChanges): CatalogChange[] {
  const view = simulatorCatalogFor(context, changes)
  const catalog = catalogRequestOf(changes, view ?? null)

  return [
    ...(catalog.avatarEmblems ?? []).map(({ slotId, slotNo, optionId }) => {
      const socket = view?.sockets.find(
        (entry) => entry.slotId === slotId && entry.slotNo === slotNo
      )

      return {
        kind: 'avatarEmblem' as const,
        avatarSlotId: slotId,
        socketNo: slotNo,
        platinum: socket?.color === '플래티넘',
        ...catalogSelection(socket, optionId)
      }
    }),
    ...PLATINUM_AVATAR_SLOTS.flatMap((slotId) => {
      const id = catalog.buffPlatinum?.[slotId]

      if (id === undefined) {
        return []
      }

      return [
        {
          kind: 'buffPlatinum' as const,
          avatarSlotId: slotId,
          ...catalogSelection(view?.buffPlatinum[slotId], id)
        }
      ]
    }),
    ...ARTIFACT_SLOT_COLORS.flatMap((color) => {
      const id = catalog.artifacts?.[color]

      if (id === undefined) {
        return []
      }

      return [{ kind: 'artifact' as const, color, ...catalogSelection(view?.artifacts[color], id) }]
    })
  ]
}

function oathDifferences(
  { direct, automatic }: Entries,
  { wornOath }: RestoreContext,
  changes: OathChanges
) {
  const oath = oathInSet(wornOath, changes.set)
  if (oath.body?.empty && changes.body === null) {
    return
  }

  if (changes.set !== null && changes.set !== wornOath.setId) {
    direct.push({ kind: 'oathSet', before: wornOath.setId, after: changes.set })
  }

  if (oath.body !== null && wornOath.body !== null) {
    const before = oathBodyItemOf(wornOath.body, NO_CHANGES.oath)
    const after = oathBodyItemOf(oath.body, changes)
    if (before.itemId !== after.itemId) {
      const entry = { kind: 'oathBody', before, after } as const
      if (changes.body === null) {
        automatic.push({ ...entry, reason: 'set' })
      } else {
        direct.push(entry)
      }
    }
  }
  for (const [index, crystal] of crystalsInDisplayOrder(oath, changes).entries()) {
    const displayNo = index + 1
    const worn = wornOath.crystals[crystal.slotNo]
    const before = crystalItemOf(worn, NO_CHANGES.oath)
    const after = crystalItemOf(crystal, changes)
    const draft = crystalDraftOf(crystal, changes)
    if (before.itemId !== after.itemId) {
      const entry = { kind: 'crystal', displayNo, before, after } as const
      if (draft.variantId === crystal.wornVariantId) {
        automatic.push({ ...entry, reason: 'set' })
      } else {
        direct.push(entry)
      }
    }

    if (worn.wornTune !== draft.tune) {
      const entry = {
        kind: 'crystalTune',
        displayNo,
        before: worn.wornTune,
        after: draft.tune
      } as const
      if (draft.tune === crystal.wornTune) {
        automatic.push({ ...entry, reason: 'set' })
      } else {
        direct.push(entry)
      }
    }
  }

  if (changes.upgrade !== null && oath.upgrade !== null) {
    direct.push({ kind: 'oathUpgrade', before: oath.upgrade.worn, after: changes.upgrade })
  }
}

export function simulatorDiffOf(
  context: RestoreContext,
  changes: SimulatorChanges,
  conversions: readonly ConversionPrice[] = []
) {
  const entries: Entries = { direct: [], automatic: [] }
  const { direct } = entries
  if (changes.equipmentSet !== null && changes.equipmentSet !== context.equipmentSet.mainSetId) {
    direct.push({
      kind: 'equipmentSet',
      before: context.equipmentSet.mainSetId,
      after: changes.equipmentSet
    })
  }

  equipmentDifferences(entries, context, changes, conversions)
  oathDifferences(entries, context, changes.oath)
  if (changes.avatarPreset !== null) {
    direct.push({ kind: 'avatarPreset', before: null, after: changes.avatarPreset })
  }
  direct.push(...catalogDifferences(context, changes))

  if (changes.buffLevel !== null && context.switching !== null) {
    direct.push({ kind: 'buffLevel', before: context.switching.level, after: changes.buffLevel })
  }

  if (changes.switchingEquipment !== null && context.switching?.equipment != null) {
    direct.push({
      kind: 'switchingEquipment',
      before: context.switching.equipment.count,
      after: changes.switchingEquipment
    })
  }

  if (changes.legendarySwitching !== undefined && context.switching?.equipment != null) {
    direct.push({
      kind: 'legendarySwitching',
      before: 0,
      after: changes.legendarySwitching,
      pending: true
    })
  }

  if (changes.oathSetOption !== null) {
    direct.push({
      kind: 'oathSetOption',
      before: context.wornOath.option,
      after: changes.oathSetOption
    })
  }

  return { ...entries, cost: costOf(direct) }
}

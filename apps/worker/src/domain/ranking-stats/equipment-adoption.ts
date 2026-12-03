import type {
  CharacterSets,
  EquipmentAdoption,
  EquipmentAdoptionSlot,
  EquipmentSetCount,
  OathSetCount,
  OathUpgradeStepCounts
} from '@dfragon/database'

// item-adoption처럼 오라는 직업 통계가 보이지 않아 세지 않는다.
const AURA_SLOT_ID = 'AURORA'

type CountKey = string | number | null

class Tally<Key extends CountKey> {
  private readonly counts = new Map<Key, number>()

  add(key: Key): void {
    this.counts.set(key, (this.counts.get(key) ?? 0) + 1)
  }

  get total(): number {
    let total = 0

    for (const count of this.counts.values()) {
      total += count
    }

    return total
  }

  entries(): [Key, number][] {
    return [...this.counts.entries()]
  }

  // item-adoption, set-adoption처럼 같은 id의 값이 여럿이면 캐릭터가 가장 많은 값을, 수가 같으면 앞서는 값을 준다.
  mostCommon(): Key {
    const [first] = this.entries().toSorted(byCountThenKey)

    if (first === undefined) {
      throw new Error('Empty tally has no most common value')
    }

    return first[0]
  }
}

function compareKeys(left: CountKey, right: CountKey): number {
  if (left === right) {
    return 0
  }

  // PostgreSQL 오름차순처럼 null을 뒤에 둔다.
  if (left === null) {
    return 1
  }

  if (right === null) {
    return -1
  }

  if (left < right) {
    return -1
  }

  return 1
}

function byCountThenKey<Key extends CountKey>(
  [leftKey, left]: [Key, number],
  [rightKey, right]: [Key, number]
) {
  const byCount = right - left

  if (byCount !== 0) {
    return byCount
  }

  return compareKeys(leftKey, rightKey)
}

function grouped<Key, Value>(map: Map<Key, Value>, key: Key, create: () => Value): Value {
  const existing = map.get(key)

  if (existing !== undefined) {
    return existing
  }

  const created = create()
  map.set(key, created)

  return created
}

type ItemGroup = { names: Tally<string>; typeDetails: Tally<string> }

function countItems(characters: readonly CharacterSets[]): EquipmentAdoptionSlot[] {
  const slots = new Map<string, Map<string, ItemGroup>>()

  for (const { items } of characters) {
    for (const { slotId, itemId, itemName, typeDetail } of items) {
      if (slotId === AURA_SLOT_ID) {
        continue
      }

      const slot = grouped(slots, slotId, () => new Map<string, ItemGroup>())
      const item = grouped(slot, itemId, () => ({ names: new Tally(), typeDetails: new Tally() }))

      item.names.add(itemName)

      if (typeDetail !== null) {
        item.typeDetails.add(typeDetail)
      }
    }
  }

  return [...slots.entries()]
    .toSorted(([left], [right]) => compareKeys(left, right))
    .map(([slotId, items]) => {
      const itemCounts = [...items.entries()]
        .map(([itemId, { names, typeDetails }]) => {
          const name = names.mostCommon()
          const typeDetail = typeDetails.total > 0 ? typeDetails.mostCommon() : null

          return { itemId, name, typeDetail, count: names.total }
        })
        .toSorted((left, right) =>
          byCountThenKey([left.itemId, left.count], [right.itemId, right.count])
        )

      return { slotId, items: itemCounts }
    })
}

function countEquipmentSets(characters: readonly CharacterSets[]): EquipmentSetCount[] {
  const sets = new Map<string | null, Tally<string | null>>()

  for (const { equipmentSet } of characters) {
    grouped(sets, equipmentSet?.id ?? null, () => new Tally()).add(equipmentSet?.name ?? null)
  }

  return [...sets.entries()]
    .map(([setId, names]) => {
      const name = names.mostCommon()

      return { setId, name, count: names.total }
    })
    .toSorted((left, right) => byCountThenKey([left.setId, left.count], [right.setId, right.count]))
}

type OathSetGroup = { names: Tally<string | null>; options: Tally<string | null> }

function countOathSets(characters: readonly CharacterSets[]): OathSetCount[] {
  const sets = new Map<number | null, OathSetGroup>()

  for (const { oathSet } of characters) {
    const set = grouped(sets, oathSet?.id ?? null, () => ({
      names: new Tally(),
      options: new Tally()
    }))

    set.names.add(oathSet?.name ?? null)
    set.options.add(oathSet?.option ?? null)
  }

  return [...sets.entries()]
    .map(([setId, { names, options }]) => {
      const name = names.mostCommon()
      const optionCounts = options
        .entries()
        .toSorted(byCountThenKey)
        .map(([option, count]) => ({ name: option, count }))

      return { setId, name, count: names.total, options: optionCounts }
    })
    .toSorted((left, right) => byCountThenKey([left.setId, left.count], [right.setId, right.count]))
}

function countOathUpgrades(characters: readonly CharacterSets[]): OathUpgradeStepCounts[] {
  const steps = new Map<number, Tally<string>>()

  for (const { oathUpgrade } of characters) {
    for (const [index, name] of oathUpgrade.entries()) {
      grouped(steps, index + 1, () => new Tally()).add(name)
    }
  }

  return [...steps.entries()]
    .toSorted(([left], [right]) => left - right)
    .map(([step, options]) => {
      const optionCounts = options
        .entries()
        .toSorted(byCountThenKey)
        .map(([name, count]) => ({ name, count }))

      return { step, options: optionCounts }
    })
}

export function countEquipmentAdoption(
  characters: readonly CharacterSets[]
): Omit<EquipmentAdoption, 'minFame'> {
  const items = countItems(characters)
  const equipmentSets = countEquipmentSets(characters)
  const oathSets = countOathSets(characters)
  const oathUpgrades = countOathUpgrades(characters)

  return { sampleSize: characters.length, items, equipmentSets, oathSets, oathUpgrades }
}

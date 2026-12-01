import type { ActivityDayItem, ActivityDayRarityCount } from '#entities/adventure-guild'

export type DayItemRow =
  | Readonly<{ kind: 'item'; item: ActivityDayItem }>
  | Readonly<{ kind: 'count'; rarity: string; count: number }>

export type DayItems = Readonly<{
  items: readonly ActivityDayItem[]
  counts: readonly ActivityDayRarityCount[]
}>

export type DayItemGroups = Readonly<{
  items: readonly DayItemRow[]
  oaths: readonly DayItemRow[]
}>

const MAX_DAY_ITEM_ROWS = 8

const NAMED_RARITIES = ['신화', '태초']
const COUNTED_RARITIES = ['에픽', '레전더리']

function itemRow(item: ActivityDayItem): DayItemRow {
  return { kind: 'item', item }
}

function countOf({ items, counts }: DayItems, rarity: string): number {
  const named = items.filter((item) => item.rarity === rarity).length
  const counted = counts.find((count) => count.rarity === rarity)?.count ?? 0

  return named + counted
}

function countRows(day: DayItems, rarities: readonly string[]): DayItemRow[] {
  return rarities.flatMap((rarity): DayItemRow[] => {
    const count = countOf(day, rarity)
    if (count === 0) {
      return []
    }

    return [{ kind: 'count', rarity, count }]
  })
}

function allRows({ items, counts }: DayItems): DayItemRow[] {
  return [...items.map(itemRow), ...countRows({ items: [], counts }, COUNTED_RARITIES)]
}

function namedRows(day: DayItems): DayItemRow[] {
  const named = NAMED_RARITIES.flatMap((rarity) =>
    day.items.filter((item) => item.rarity === rarity).map(itemRow)
  )

  return [...named, ...countRows(day, COUNTED_RARITIES)]
}

function rowCount({ items, oaths }: DayItemGroups): number {
  return items.length + oaths.length
}

// 장비와 서약은 시간순으로 들어오고, 갯수만 저장한 등급은 늘 개수 줄로 둔다.
// 두 묶음의 줄을 합쳐 8줄을 넘는지 보고, 두 묶음을 같은 단계로 줄인다.
export function dayItemGroups(items: DayItems, oaths: DayItems): DayItemGroups {
  const allItems = allRows(items)
  const allOaths = allRows(oaths)
  const all = { items: allItems, oaths: allOaths }

  if (rowCount(all) <= MAX_DAY_ITEM_ROWS) {
    return all
  }

  const namedItems = namedRows(items)
  const namedOaths = namedRows(oaths)
  const named = { items: namedItems, oaths: namedOaths }

  if (rowCount(named) <= MAX_DAY_ITEM_ROWS) {
    return named
  }

  const rarities = [...NAMED_RARITIES, ...COUNTED_RARITIES]
  const countedItems = countRows(items, rarities)
  const countedOaths = countRows(oaths, rarities)

  return { items: countedItems, oaths: countedOaths }
}

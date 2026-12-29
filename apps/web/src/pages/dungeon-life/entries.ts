import { formatNumber } from '@dfragon/lib/number-format'
import type { DungeonLifeCatalog } from './catalog'

type Material = DungeonLifeCatalog['items'][number]
type Recipe = DungeonLifeCatalog['recipes'][number]
type Pack = DungeonLifeCatalog['packs'][number]
export type SaleItem = Material | Recipe['book'] | Pack

export const TAB_LABELS = [
  '재료',
  '소모품',
  '투척',
  '오브젝트',
  '옷',
  '재료 도감',
  'NPC 상점',
  '작물 효율'
] as const
export const OBJECTS_TAB = 3
export const COSTUMES_TAB = 4
export const MATERIALS_TAB = 5
export const SHOP_TAB = 6
export const CROPS_TAB = 7

export type Offer = {
  item: SaleItem
  seller: string
  group: string
  target: RecipeEntry | MaterialEntry
}
type RecipeEntry = { kind: 'recipe'; tab: Recipe['tab']; item: Recipe }
type MaterialEntry = { kind: 'material'; tab: typeof MATERIALS_TAB; item: Material }
type ShopEntry = { kind: 'offer'; tab: typeof SHOP_TAB; item: SaleItem; offer: Offer }
export type Entry = RecipeEntry | MaterialEntry | ShopEntry

const SEARCH_WHITESPACE = /\s/g

const SELLERS = [
  '데이',
  '전장의 주방장',
  '파일럿 도리스',
  '셀린',
  '비비',
  'Mr.발렌타인',
  '굿맨',
  '비밀상점'
]
export const SOURCE_OPTIONS = [
  '채집',
  '재배',
  '낚시',
  '제작',
  'NPC 상점',
  '비밀상점',
  '씨앗 봉투',
  '낚시 상자, 주머니',
  '장비 해체'
]

function sellerFromSource(source: string): string | undefined {
  if (source.endsWith(' 상점')) {
    return source.slice(0, -' 상점'.length)
  }

  if (source === '비밀상점') {
    return source
  }

  return undefined
}

export function buildEntries(catalog: DungeonLifeCatalog) {
  const materials = catalog.items.map(
    (item): MaterialEntry => ({ kind: 'material', tab: MATERIALS_TAB, item })
  )

  const recipes = catalog.recipes.map(
    (item): RecipeEntry => ({ kind: 'recipe', tab: item.tab, item })
  )

  const materialByName = new Map(materials.map((entry) => [entry.item.name, entry]))
  const recipeByName = new Map(recipes.map((entry) => [entry.item.name, entry]))
  const usedBy = new Map<string, RecipeEntry[]>()
  const offers: ShopEntry[] = []

  function addOffer(offer: Offer) {
    offers.push({ kind: 'offer', tab: SHOP_TAB, item: offer.item, offer })
  }

  for (const entry of materials) {
    for (const source of entry.item.src) {
      const seller = sellerFromSource(source)

      if (seller !== undefined && entry.item.price.length > 0) {
        addOffer({ item: entry.item, seller, group: '재료', target: entry })
      }
    }
  }

  for (const entry of recipes) {
    const { item } = entry

    addOffer({
      item: item.book,
      seller: item.seller,
      group: `${TAB_LABELS[entry.tab]} 제작법`,
      target: entry
    })

    for (const name of Object.keys(item.parts)) {
      const matches = usedBy.get(name) ?? []

      matches.push(entry)
      usedBy.set(name, matches)
    }
  }

  for (const pack of catalog.packs) {
    const target = materialByName.get(pack.seed)

    if (target !== undefined) {
      addOffer({ item: pack, seller: pack.seller, group: pack.group, target })
    }
  }

  const shopsBySeller = Map.groupBy(offers, (entry) => entry.offer.seller)
  const sellerOrder = new Set([...SELLERS, ...shopsBySeller.keys()])
  const shopEntries = [...sellerOrder].flatMap((seller) => shopsBySeller.get(seller) ?? [])
  const offersByTarget = Map.groupBy(shopEntries, ({ offer }) => offer.target)
  const cropsByName = new Map(
    catalog.crops.flatMap((crop) => [
      [crop.name, crop] as const,
      [`${crop.name} 씨앗`, crop] as const
    ])
  )

  const entries = [...recipes, ...materials, ...shopEntries]

  return {
    entries,
    materialByName,
    recipeByName,
    usedBy,
    offersByTarget,
    cropsByName
  }
}

export type Entries = ReturnType<typeof buildEntries>

export function groupOf(entry: Entry): string {
  if (entry.kind === 'offer') {
    return entry.offer.seller
  }

  return entry.item.group
}

function entrySearchName(entry: Entry): string {
  if (entry.kind === 'offer') {
    return `${entry.item.name} ${entry.offer.seller}`
  }

  if (entry.kind === 'recipe') {
    const { name, npc, seller, book } = entry.item

    if (entry.tab === COSTUMES_TAB) {
      return `${name} ${npc} ${book.name}`
    }

    return `${name} ${seller} ${book.name}`
  }

  return entry.item.name
}

export function matchesEntry(entry: Entry, search: string, group: string, source: string): boolean {
  const name = normalizeSearch(entrySearchName(entry))

  if (!name.includes(search) || (group !== '' && groupOf(entry) !== group)) {
    return false
  }

  if (source === '') {
    return true
  }

  if (entry.kind === 'offer') {
    return entry.offer.group === source
  }

  if (entry.kind !== 'material') {
    return false
  }

  const { src } = entry.item

  switch (source) {
    case 'NPC 상점':
      return (
        src.some((location) => sellerFromSource(location) !== undefined) ||
        entry.item.group === '씨앗'
      )
    case '씨앗 봉투':
      return src.some((location) => location.endsWith('씨앗 봉투'))
    case '낚시 상자, 주머니':
      return entry.item.group === '낚시 도구'
    default:
      return src.includes(source)
  }
}

export function normalizeSearch(text: string): string {
  return text.replace(SEARCH_WHITESPACE, '').toLowerCase()
}

export function formatSeal(amount: number): string {
  return `${formatNumber(amount, { maximumFractionDigits: 2 })}씰`
}

const LIMIT_QUANTITY = /[\d,]+(?=\s*(?:개|회))/g

export function formatLimit(limit: string): string {
  if (limit) {
    return `계정당 ${limit.replace(LIMIT_QUANTITY, (quantity) => formatNumber(quantity))}`
  }

  return '—'
}

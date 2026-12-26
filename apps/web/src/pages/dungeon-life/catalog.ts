import { z } from 'zod'

const WEBP_HEADER_LENGTH = 16
const WEBP_PREFIX = 'data:image/webp;base64,'
const WEBP_DATA_URL = /^data:image\/webp;base64,[A-Za-z0-9+/]{16,}={0,2}$/
const text = z.string().trim().min(1)
const nonnegativeInteger = z.number().int().nonnegative()
const positiveInteger = z.number().int().positive()
const rarity = z.enum(['common', 'uncommon', 'rare', 'unique', 'epic'])
const price = z.tuple([nonnegativeInteger, text])
const imageDataUrl = z.string().refine((url) => {
  const encoded = url.slice(WEBP_PREFIX.length)

  if (!WEBP_DATA_URL.test(url) || encoded.length % 4 !== 0) {
    return false
  }

  const header = atob(encoded.slice(0, WEBP_HEADER_LENGTH))

  return header.startsWith('RIFF') && header.endsWith('WEBP')
}, 'WebP 그림 데이터가 필요합니다.')
const item = z.object({
  name: text,
  rarity,
  pic: text.optional(),
  price: z.union([z.tuple([]), price]),
  limit: z.string(),
  src: z.array(text),
  desc: z.string()
})
const material = item.extend({ group: text })
const book = item.extend({ price, level: nonnegativeInteger })
const pack = material.extend({ price, seller: text, seed: text })
const effect = z.object({
  values: z.array(z.tuple([text, text, z.string()])),
  text: text.optional(),
  note: text.optional(),
  cooldown: text.optional(),
  shared: text.optional()
})
const recipe = z.object({
  name: text,
  desc: text.optional(),
  rarity,
  tab: z.literal([0, 1, 2, 3, 4]),
  book,
  npc: z.string(),
  pic: text.optional(),
  effect: effect.nullable(),
  seller: text,
  parts: z.record(text, positiveInteger),
  group: text,
  anim: nonnegativeInteger.optional()
})
const crop = z.object({
  name: text,
  packName: text,
  packPrice: nonnegativeInteger,
  count: z.literal(3),
  seconds: positiveInteger,
  points: positiveInteger,
  sale: nonnegativeInteger,
  visitor: z.object({ npc: text, seals: positiveInteger }).optional()
})
const catalogSchema = z.object({
  items: z.array(material),
  recipes: z.array(recipe),
  crops: z.array(crop),
  packs: z.array(pack),
  pics: z.record(text, imageDataUrl).default({}),
  costumes: z.array(imageDataUrl).default([])
})

export type DungeonLifeCatalog = z.infer<typeof catalogSchema>
export type DungeonLifeMaterial = DungeonLifeCatalog['items'][number]
export type DungeonLifeRecipe = DungeonLifeCatalog['recipes'][number]
export type DungeonLifeCrop = DungeonLifeCatalog['crops'][number]
export type DungeonLifePack = DungeonLifeCatalog['packs'][number]

function validateLinks(catalog: DungeonLifeCatalog): void {
  const materials = new Set(catalog.items.map(({ name }) => name))
  const books = new Set(catalog.recipes.map(({ book }) => book.name))
  const recipes = new Set(catalog.recipes.map(({ name }) => name))
  const crops = new Set(catalog.crops.map(({ name }) => name))
  const packs = new Map(catalog.packs.map((pack) => [pack.name, pack]))

  const hasDuplicateNames =
    materials.size !== catalog.items.length ||
    books.size !== catalog.recipes.length ||
    recipes.size !== catalog.recipes.length ||
    crops.size !== catalog.crops.length ||
    packs.size !== catalog.packs.length

  if (hasDuplicateNames) {
    throw new Error('던전앤라이프 데이터에 중복된 이름이 있습니다.')
  }

  for (const { parts } of catalog.recipes) {
    const ingredients = Object.keys(parts)

    if (ingredients.length === 0 || ingredients.some((name) => !materials.has(name))) {
      throw new Error('던전앤라이프 제작법의 재료를 찾을 수 없습니다.')
    }
  }

  const pricedItems = [
    ...catalog.items,
    ...catalog.recipes.map(({ book }) => book),
    ...catalog.packs
  ]

  for (const item of pricedItems) {
    const currency = item.price[1]

    if (currency !== undefined && currency !== '씰' && !materials.has(currency)) {
      throw new Error('던전앤라이프 상점의 판매 재화를 찾을 수 없습니다.')
    }
  }

  for (const { seed } of catalog.packs) {
    if (!materials.has(seed)) {
      throw new Error('던전앤라이프 씨앗 봉투의 씨앗을 찾을 수 없습니다.')
    }
  }

  for (const { name, packName, packPrice } of catalog.crops) {
    const pack = packs.get(packName)
    const invalidCrop =
      !materials.has(name) ||
      pack?.seed !== `${name} 씨앗` ||
      pack.price[0] !== packPrice ||
      pack.price[1] !== '씰'

    if (invalidCrop) {
      throw new Error('던전앤라이프 작물의 재료나 씨앗 봉투를 찾을 수 없습니다.')
    }
  }
}

export function parseDungeonLifeCatalog(input: unknown): DungeonLifeCatalog {
  const catalog = catalogSchema.parse(input)
  validateLinks(catalog)

  return catalog
}

import { AVATAR_LOOK_SLOTS, avatarLookOf } from '@dfragon/lib/avatar-look'
import type { CharacterCatalog } from '@dfragon/server-core/application/character-catalog/ports.js'
import type { CharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import { LRUCache } from 'lru-cache'
import { chunk } from 'remeda'
import { z } from 'zod'
import type { AvatarPrice, FetchAvatarPrices, ReadAvatar } from './ports.js'

const AUCTION_ITEM_IDS_LIMIT = 10
const PRICE_CACHE_MAX = 4_096
const PRICE_TTL_MS = 5 * 60_000
const PRICE_ERROR_TTL_MS = 30_000
const RARE_RARITY = '레어'
const RARITY_SEPARATOR = /\s+/

const itemText = z.string().nullable().catch(null)
const itemRaritySchema = z
  .string()
  .trim()
  .min(1)
  .transform((rarity) => rarity.split(RARITY_SEPARATOR)[0])
  .nullable()
  .catch(null)
const itemSchema = z.object({
  itemId: itemText,
  itemName: itemText,
  itemRarity: itemRaritySchema,
  itemDetail: z
    .object({ data: z.object({ itemRarity: itemRaritySchema }).nullable() })
    .nullish()
    .catch(null)
})
const avatarSchema = itemSchema.extend({
  slotId: z.string(),
  clone: itemSchema.nullable().catch(null)
})

function wornLookRarities(avatar: unknown): Map<string, string | null> {
  const worn = z.array(z.unknown()).nullable().parse(avatar) ?? []
  const rows = worn.flatMap((entry) => {
    const parsed = avatarSchema.safeParse(entry)
    if (parsed.success) {
      return [parsed.data]
    }

    return []
  })

  const auraSkin = rows.find((row) => row.slotId === 'AURA_SKIN')
  const rarities = new Map<string, string | null>()

  for (const slotId of AVATAR_LOOK_SLOTS) {
    const equipped = rows.find((row) => row.slotId === slotId)
    const look = avatarLookOf(equipped, slotId === 'AURORA' ? auraSkin : undefined)
    if (look === null) {
      continue
    }

    const { itemId, itemRarity, itemDetail } = look.item
    const detailRarity = itemDetail?.data?.itemRarity ?? null
    const rarity = detailRarity === RARE_RARITY ? detailRarity : (itemRarity ?? detailRarity)
    if (rarities.get(itemId) == null || rarity === RARE_RARITY) {
      rarities.set(itemId, rarity)
    }
  }

  return rarities
}

export class AvatarPricesService {
  private readonly cached = new LRUCache<string, { price: AvatarPrice }>({ max: PRICE_CACHE_MAX })
  private readonly loading = new Map<string, Promise<AvatarPrice>>()

  constructor(
    private readonly readAvatar: ReadAvatar,
    private readonly catalog: Pick<CharacterCatalog, 'load'>,
    private readonly fetchPrices: FetchAvatarPrices
  ) {}

  async get(identity: CharacterIdentity, itemIds: readonly string[], signal: AbortSignal) {
    const avatar = await this.readAvatar(identity, signal)
    signal.throwIfAborted()

    const requested = [...new Set(itemIds)]
    const rarities = wornLookRarities(avatar)
    const unconfirmed = requested.filter((itemId) => rarities.get(itemId) === null)
    if (unconfirmed.length > 0) {
      const catalog = await this.catalog.load(unconfirmed, signal)
      signal.throwIfAborted()

      for (const itemId of unconfirmed) {
        rarities.set(itemId, itemRaritySchema.parse(catalog.get(itemId)?.data?.itemRarity))
      }
    }

    const existing = new Map<string, AvatarPrice | Promise<AvatarPrice>>()
    const missing: string[] = []

    for (const itemId of requested) {
      const rarity = rarities.get(itemId)
      if (rarity == null || rarity === RARE_RARITY) {
        existing.set(itemId, 'error')
        continue
      }

      const cached = this.cached.get(itemId)
      const current = cached !== undefined ? cached.price : this.loading.get(itemId)
      if (current === undefined) {
        missing.push(itemId)
        continue
      }

      existing.set(itemId, current)
    }

    for (const batch of chunk(missing, AUCTION_ITEM_IDS_LIMIT)) {
      const results = this.fetchPrices(batch)

      for (const itemId of batch) {
        const pending = results
          .then((prices) => {
            const result = prices.get(itemId)
            const price = result !== undefined ? result : 'error'
            const ttl = price === 'error' ? PRICE_ERROR_TTL_MS : PRICE_TTL_MS
            this.cached.set(itemId, { price }, { ttl })

            return price
          })
          .finally(() => this.loading.delete(itemId))

        this.loading.set(itemId, pending)
        existing.set(itemId, pending)
      }
    }

    const entries = await Promise.all(
      [...existing].map(async ([itemId, price]) => [itemId, await price] as const)
    )

    return { prices: Object.fromEntries(entries) }
  }
}

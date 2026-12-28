import { NEOPLE_ITEM_ID_PATTERN } from '@dfragon/lib'
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import type { CharacterIdentity } from '#entities/character'
import { requestCharacterJson } from '#entities/character-detail'

type AvatarPrice = number | null | 'error'

const PRICE_TTL_MS = 5 * 60_000
const PRICE_ERROR_TTL_MS = 30_000
const responseSchema = z.object({
  prices: z.record(z.string(), z.union([z.int().positive(), z.null(), z.literal('error')]))
})
const loadingPrices: ReadonlyMap<string, AvatarPrice> = new Map()

export function useAvatarPrices(
  identity: CharacterIdentity,
  itemIds: readonly string[]
): ReadonlyMap<string, AvatarPrice> {
  const ids = [...new Set(itemIds)].sort()
  const { data, isError } = useQuery({
    queryKey: ['character', identity.serverId, identity.characterId, 'avatar-prices', ids],
    queryFn: async ({ signal }) => {
      const validIds = ids.filter((id) => NEOPLE_ITEM_ID_PATTERN.test(id))

      if (validIds.length === 0) {
        return new Map<string, AvatarPrice>(ids.map((id) => [id, 'error']))
      }

      const { prices } = await requestCharacterJson(identity, '/avatar-prices', responseSchema, {
        signal,
        searchParams: { itemIds: validIds.join(',') }
      })

      return new Map(
        ids.map((itemId) => {
          const result = prices[itemId]

          return [itemId, result !== undefined ? result : 'error']
        })
      )
    },
    enabled: ids.length > 0,
    staleTime: (query) =>
      query.state.data && Array.from(query.state.data.values()).includes('error')
        ? PRICE_ERROR_TTL_MS
        : PRICE_TTL_MS
  })

  if (data !== undefined) {
    return data
  }

  if (isError) {
    return new Map(ids.map((itemId) => [itemId, 'error']))
  }

  return loadingPrices
}

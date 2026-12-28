import { parseProfessionsCatalog, PROFESSION_RECIPE_KEY_PATTERN } from '@dfragon/lib/professions'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import { createJsonRequest } from '#shared/api/json-request'
import type { ProfessionPrice } from '#entities/profession/lib/calculate'

const MAX_PRICE_ITEMS = 200
const request = createJsonRequest(dfragonHttp, API_BASE_URL)
const visibilitySchema = z.object({
  recipeKeys: z.array(z.string().regex(PROFESSION_RECIPE_KEY_PATTERN)),
  popularRecipeKeys: z.array(z.string().optional().catch(undefined)).catch([])
})

const pricesSchema = z.object({
  prices: z.record(
    z.string(),
    z.object({
      status: z.enum(['ok', 'no_listing', 'unavailable']),
      unitPrice: z.number().nonnegative().nullable(),
      checkedAt: z.iso.datetime({ offset: true })
    })
  )
})

async function loadCatalog() {
  const url = new URL('/professions/professions.v1.json', window.location.origin)
  const [bundle, visible] = await Promise.all([
    dfragonHttp.get(url, { throwHttpErrors: true }).json(),
    request('/professions/visible-recipes', visibilitySchema)
  ])
  const catalog = parseProfessionsCatalog(bundle)

  if (!catalog) {
    throw new Error('Invalid professions catalog')
  }

  const publicKeys = new Set(visible.recipeKeys)
  const rankedKeys = new Set<string>()

  for (const key of visible.popularRecipeKeys) {
    if (key !== undefined && publicKeys.has(key)) {
      rankedKeys.add(key)
    }
  }

  const popularRecipeKeys = [...rankedKeys]

  return { catalog, recipeKeys: visible.recipeKeys, popularRecipeKeys }
}

export function useProfessionCatalog() {
  const enabled = typeof window !== 'undefined'

  return useQuery({ queryKey: ['professions', 'catalog'], queryFn: loadCatalog, enabled })
}

export function useProfessionPrices(keys: string[]) {
  const requested = useRef(new Set<string>())
  const [prices, setPrices] = useState<Record<string, ProfessionPrice>>({})
  const [failed, setFailed] = useState<string[]>([])

  useEffect(() => {
    const pending = keys.filter((key) => !requested.current.has(key))

    for (let offset = 0; offset < pending.length; offset += MAX_PRICE_ITEMS) {
      const itemKeys = pending.slice(offset, offset + MAX_PRICE_ITEMS)
      itemKeys.forEach((key) => requested.current.add(key))
      request('/items/profession-prices', pricesSchema, { method: 'post', json: { itemKeys } })
        .then(({ prices: received }) => {
          const found = itemKeys.filter((key) => Object.hasOwn(received, key))
          const quotes = Object.fromEntries(found.map((key) => [key, received[key]]))
          setPrices((current) => ({ ...current, ...quotes }))
          const missing = itemKeys.filter((key) => !Object.hasOwn(received, key))

          if (missing.length) {
            setFailed((current) => [...current, ...missing])
          }
        })
        .catch(() => setFailed((current) => [...current, ...itemKeys]))
    }
  }, [keys, failed])

  function retry() {
    for (const key of failed) {
      requested.current.delete(key)
    }

    setFailed([])
  }

  const error = keys.some((key) => failed.includes(key))
  const loading = keys.some((key) => !Object.hasOwn(prices, key) && !failed.includes(key))

  return { prices, retry, failed, error, loading }
}

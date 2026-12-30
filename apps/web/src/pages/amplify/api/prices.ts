import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import { createJsonRequest } from '#shared/api/json-request'

const listing = z.object({
  itemName: z.string(),
  itemId: z.string().nullable(),
  itemRarity: z.string().nullable(),
  unitPrice: z.number().int().nonnegative().nullable()
})
const response = z.object({ fetchedAt: z.iso.datetime(), items: z.array(listing) })
export type Listing = z.infer<typeof listing>
const request = createJsonRequest(dfragonHttp, API_BASE_URL)

export function usePrices() {
  return useQuery({
    queryKey: ['amplify-prices'],
    queryFn: ({ signal }) => request('/items/amplify-prices', response, { signal })
  })
}

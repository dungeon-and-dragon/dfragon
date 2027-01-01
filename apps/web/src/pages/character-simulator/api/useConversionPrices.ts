import { z } from 'zod'
import { createJsonRequest } from '#shared/api/json-request'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import { type LoadedResult, useLoadedResult } from '#shared/lib/useLoadedResult'

export const CONVERSION_PRICES_PATH = '/items/conversion-prices'

const conversionPricesSchema = z.object({
  conversions: z.array(
    z.object({
      itemId: z.string().nullable(),
      itemName: z.string(),
      itemRarity: z.string().nullable(),
      unitPrice: z.number().int().positive().nullable()
    })
  )
})

export type ConversionPrice = z.output<typeof conversionPricesSchema>['conversions'][number]

const requestJson = createJsonRequest(dfragonHttp, API_BASE_URL)

async function requestConversionPrices(): Promise<readonly ConversionPrice[]> {
  const { conversions } = await requestJson(CONVERSION_PRICES_PATH, conversionPricesSchema)

  return conversions
}

export function useConversionPrices(enabled = true): LoadedResult<readonly ConversionPrice[]> {
  return useLoadedResult(['conversion-prices'], requestConversionPrices, { enabled })
}

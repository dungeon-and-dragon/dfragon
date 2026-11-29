import { HttpResponse, http } from 'msw'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { conversionPricesFixture } from './conversion-prices.fixture'
import { CONVERSION_PRICES_PATH } from './useConversionPrices'

export const CONVERSION_PRICES_URL = `${API_BASE_URL}${CONVERSION_PRICES_PATH}`

export const conversionPricesHandlers = {
  prices: http.get(CONVERSION_PRICES_URL, () =>
    HttpResponse.json({ conversions: conversionPricesFixture.conversions })
  )
}

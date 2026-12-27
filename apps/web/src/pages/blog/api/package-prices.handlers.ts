import { delay, http, HttpResponse } from 'msw'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { packagePrices } from '#testing/story-support/package-fixture'

export const packagePricesUrl = API_BASE_URL + '/blog/packages/forest-band/prices'
const prices = packagePrices.prices

const success = http.get(packagePricesUrl, () => HttpResponse.json(packagePrices))
const partial = http.get(packagePricesUrl, () =>
  HttpResponse.json({
    ...packagePrices,
    prices: {
      ...prices,
      aura: { ...prices.aura, listing: { status: 'unavailable', checkedAt: null } }
    }
  })
)

const failure = http.get(packagePricesUrl, () => new HttpResponse(null, { status: 503 }))
const loading = http.get(packagePricesUrl, async () => {
  await delay('infinite')
})

export const packagePriceHandlers = { success, partial, failure, loading }

import { http, HttpResponse } from 'msw'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { catalog, prices, recipeKeys } from './professions.fixture'

export const catalogUrl = '*/professions/professions.v1.json'
export const visibleUrl = API_BASE_URL + '/professions/visible-recipes'
export const pricesUrl = API_BASE_URL + '/items/profession-prices'
export const professionHandlers = [
  http.get(catalogUrl, () => HttpResponse.json(catalog)),
  http.get(visibleUrl, () => HttpResponse.json({ recipeKeys })),
  http.post<never, { itemKeys: string[] }>(pricesUrl, async ({ request }) => {
    const { itemKeys } = await request.json()

    const quotes = Object.fromEntries(itemKeys.map((key) => [key, prices[key]]))

    return HttpResponse.json({ prices: quotes })
  })
]

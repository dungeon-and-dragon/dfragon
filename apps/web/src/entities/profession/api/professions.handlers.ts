import { http, HttpResponse } from 'msw'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { catalog, prices, recipeKeys } from './professions.fixture'

export const catalogUrl = '*/professions/professions.v1.json'
export const visibleUrl = API_BASE_URL + '/professions/visible-recipes'
export const pricesUrl = API_BASE_URL + '/items/profession-prices'
export const recipeViewsUrl = API_BASE_URL + '/professions/recipe-views'

export function createProfessionHandlers(
  fixtureCatalog: typeof catalog,
  fixtureKeys: typeof recipeKeys,
  fixturePrices: typeof prices,
  popularRecipeKeys?: string[]
) {
  return [
    http.get(catalogUrl, () => HttpResponse.json(fixtureCatalog)),
    http.get(visibleUrl, () => HttpResponse.json({ recipeKeys: fixtureKeys, popularRecipeKeys })),
    http.post(recipeViewsUrl, () => new HttpResponse(null, { status: 204 })),
    http.post<never, { itemKeys: string[] }>(pricesUrl, async ({ request }) => {
      const { itemKeys } = await request.json()

      const quotes = Object.fromEntries(itemKeys.map((key) => [key, fixturePrices[key]]))

      return HttpResponse.json({ prices: quotes })
    })
  ]
}

export const professionHandlers = createProfessionHandlers(catalog, recipeKeys, prices)

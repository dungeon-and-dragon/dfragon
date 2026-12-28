// @vitest-environment jsdom
import { http, HttpResponse } from 'msw'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { catalog } from './professions.fixture'
import { catalogUrl, visibleUrl } from './professions.handlers'
import { useProfessionCatalog } from './professions'

function CatalogResult() {
  const result = useProfessionCatalog()

  if (!result.data) {
    return result.status
  }

  const { catalog, recipeKeys, popularRecipeKeys } = result.data

  return JSON.stringify({ bundleVersion: catalog.bundleVersion, recipeKeys, popularRecipeKeys })
}

it.each([
  {
    ranked: { popularRecipeKeys: ['scroll', 42, 'mix', 'potion', 'scroll'] },
    expected: ['scroll', 'potion']
  },
  { ranked: { popularRecipeKeys: 'scroll' }, expected: [] },
  { ranked: {}, expected: [] }
])(
  '선택 목록을 유지하며 순위 응답 $ranked에서 공개 레시피만 읽는다',
  async ({ ranked, expected }) => {
    const recipeKeys = ['potion', 'scroll']
    server.use(
      http.get(catalogUrl, () => HttpResponse.json(catalog)),
      http.get(visibleUrl, () => HttpResponse.json({ recipeKeys, ...ranked }))
    )
    const container = document.createElement('div')
    const root = createRoot(container)

    try {
      await act(async () =>
        root.render(
          <TestQueryClient>
            <CatalogResult />
          </TestQueryClient>
        )
      )
      await vi.waitFor(() =>
        expect(container.textContent).toBe(
          JSON.stringify({
            bundleVersion: catalog.bundleVersion,
            recipeKeys,
            popularRecipeKeys: expected
          })
        )
      )
    } finally {
      await act(async () => root.unmount())
    }
  }
)

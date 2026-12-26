// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { dungeonLifeFixture } from './api/catalog.fixture'
import { useDungeonLife } from './useDungeonLife'

const container = document.createElement('div')
let root: ReturnType<typeof createRoot>
let client: QueryClient

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  vi.unstubAllGlobals()
})

function CatalogStatus() {
  const { data, isPending, isError } = useDungeonLife()
  if (isPending) {
    return <p>로딩</p>
  }

  if (isError) {
    return <p>오류</p>
  }

  return <p>{data === null ? '누락' : data?.recipes.find(({ tab }) => tab === 1)?.name}</p>
}

it.each([
  {
    label: '카탈로그 JSON',
    response: () => Response.json(dungeonLifeFixture),
    expected: '달빛 수프'
  },
  { label: '404', response: () => new Response('', { status: 404 }), expected: '누락' },
  { label: '500', response: () => new Response('', { status: 500 }), expected: '오류' },
  { label: '잘못된 JSON', response: () => new Response('<html></html>'), expected: '오류' },
  { label: '깨진 카탈로그', response: () => Response.json({ items: [] }), expected: '오류' }
])('$label 응답을 구분한다', async ({ response, expected }) => {
  const reply = Promise.withResolvers<Response>()
  const fetchCatalog = vi.fn(() => reply.promise)
  vi.stubGlobal('fetch', fetchCatalog)
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <CatalogStatus />
      </QueryClientProvider>
    )
  })
  expect(container.textContent).toBe('로딩')
  expect(fetchCatalog).toHaveBeenCalledWith('/closed/dungeon-life/catalog.v1.json')

  await act(async () => reply.resolve(response()))

  expect(container.textContent).toBe(expected)
})

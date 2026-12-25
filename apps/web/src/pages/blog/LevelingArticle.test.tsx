// @vitest-environment jsdom
import { http, HttpResponse } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { publishedBlogPosts } from '#entities/blog'
import {
  checkedAt,
  levelingCatalog,
  levelingHandlers,
  quotes
} from '#entities/blog/api/leveling.handlers'
import { catalogUrl, pricesUrl } from '#entities/profession/api/professions.handlers'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { BlogArticlePage } from './BlogArticlePage'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  server.use(...levelingHandlers)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

async function render() {
  const post = publishedBlogPosts.find((post) => post.slug === 'professions-leveling')!
  await act(async () =>
    root.render(
      <TestQueryClient>
        <TestRouter path="/blog/professions-leveling">
          <BlogArticlePage post={post} posts={publishedBlogPosts} />
        </TestRouter>
      </TestQueryClient>
    )
  )
}

function costs(title: string) {
  const rows = container.querySelectorAll(`table[aria-label="${title} 누적 비용 (골드)"] tbody tr`)

  return [...rows].map((row) =>
    [...row.querySelectorAll('td')].slice(0, 2).map((cell) => cell.textContent)
  )
}

it('시세를 한 번에 조회하고 학습비, NPC 구매비, 교환 수량을 반영한 누적 비용을 보여 준다', async () => {
  const requests: string[][] = []
  server.use(
    http.post<never, { itemKeys: string[] }>(pricesUrl, async ({ request }) => {
      const { itemKeys } = await request.json()
      requests.push(itemKeys)

      const prices = quotes(itemKeys)

      return HttpResponse.json({ prices })
    })
  )
  await render()
  await vi.waitFor(() => expect(container.textContent).toContain('2026-12-26 11:34'))
  expect(requests).toHaveLength(1)
  expect(requests[0]).toHaveLength(16)
  expect(new Set(requests[0]).size).toBe(16)
  expect(requests[0]).toContain('cube')
  expect(requests[0]).not.toContain('potion')
  expect(costs('연금술사')).toEqual([
    ['1,727,257', '1,626,457'],
    ['1,622,730', '1,603,578']
  ])
  expect(costs('인형사')).toEqual([
    ['1,022,143', '950,743'],
    ['1,037,969', '678,909']
  ])
  expect(costs('마법부여가')).toEqual([
    ['440,800', '417,600'],
    ['142,880', '135,360']
  ])
  expect(
    container.querySelector('table[aria-label="전문직업별 예상 비용 (골드)"]')?.textContent
  ).toContain('1,622,730')
})

it('거래 불가와 식별자가 없는 품목은 요청에서 빼고 매물 없음과 조회 실패는 경로별로 구분한다', async () => {
  const items = { ...levelingCatalog.items }
  const blue = '7ff2c8e81421ce101f0990ab358ebde9'
  const oil = '06e876c56958aa4835d4b91424c17a29'
  const crystal = '3738d8271ec853e926cd146623adf952'
  const gold = 'fbdf88559ec0414339d1b4d089b6bd62'
  const requests: string[][] = []
  const missing = 'bbf315f9cb585aacccfb8d3b1a5c21d7'

  delete items[missing]
  items[blue] = { ...items[blue], tradeable: false }
  items[oil] = { ...items[oil], neopleItemId: null }

  server.use(
    http.get(catalogUrl, () => HttpResponse.json({ ...levelingCatalog, items })),
    http.post<never, { itemKeys: string[] }>(pricesUrl, async ({ request }) => {
      const { itemKeys } = await request.json()
      requests.push(itemKeys)

      const prices = {
        ...quotes(itemKeys),
        [crystal]: { status: 'no_listing', unitPrice: null, checkedAt },
        [gold]: { status: 'unavailable', unitPrice: null, checkedAt }
      }

      return HttpResponse.json({ prices })
    })
  )
  await render()
  await vi.waitFor(() => expect(container.textContent).toContain('하급 원소결정 (매물 없음)'))
  expect(requests).toHaveLength(1)
  expect(requests[0]).not.toContain(missing)
  expect(requests[0]).not.toContain(blue)
  expect(requests[0]).not.toContain(oil)
  expect(container.textContent).toContain('황금 큐브 조각 (조회 실패)')
  expect(container.textContent).toContain('청색 큐브 조각 (시세 미확인)')
  expect(container.textContent).toContain('2026-12-25 기준 참고 금액')
  expect(costs('마법부여가')).toEqual([
    ['2,054,736참고가', '1,946,592참고가'],
    ['142,880', '135,360']
  ])
})

it('가격 요청이 실패하면 두 경로 모두 기준일 금액을 유지한다', async () => {
  server.use(http.post(pricesUrl, () => new HttpResponse(null, { status: 503 })))
  await render()
  await vi.waitFor(() => expect(container.textContent).toContain('무색 큐브 조각 (조회 실패)'))
  expect(container.textContent).toContain('2026-12-25 기준 참고 금액')
  expect(costs('연금술사')).toEqual([
    ['1,887,193참고가', '1,462,321참고가'],
    ['1,724,275참고가', '1,389,115참고가']
  ])
})

it('카탈로그를 받지 못하면 시세 요청 없이 기준일 금액을 보여 준다', async () => {
  const requestPrices = vi.fn(() => new HttpResponse(null, { status: 400 }))

  server.use(
    http.get(catalogUrl, () => new HttpResponse(null, { status: 503 })),
    http.post(pricesUrl, requestPrices)
  )
  await render()

  await vi.waitFor(() => expect(container.textContent).toContain('시세를 불러오지 못해'))
  expect(requestPrices).not.toHaveBeenCalled()
  expect(costs('인형사')).toEqual([
    ['2,741,595참고가', '2,204,667참고가'],
    ['2,234,492참고가', '1,509,234참고가']
  ])
})

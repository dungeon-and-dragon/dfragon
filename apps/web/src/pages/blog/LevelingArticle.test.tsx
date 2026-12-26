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

const koreanText = /[가-힣]/

function chartBars() {
  const chart = container.querySelector('figure[aria-label="전문직업별 마스터 비용 비교"]')!

  return [...chart.querySelectorAll('[data-chart-item]')].map((row) => {
    const bar = row.querySelector<HTMLElement>('[data-chart-mark]')!

    const barWidth = bar.style.getPropertyValue('--bar-width')
    const width = parseFloat(barWidth)

    return { text: row.textContent, width }
  })
}

it('도입부와 교환 안내, 네 직업과 해체기 튜닝에 그림을 배치하고 실패한 그림만 숨긴다', async () => {
  await render()
  const images = [...container.querySelectorAll<HTMLImageElement>('figure img')]
  expect(
    images.map((image) => [
      image.getAttribute('src'),
      image.width,
      image.height,
      image.getAttribute('loading')
    ])
  ).toEqual([
    ['/professions/assets/hero.webp', 1200, 480, 'eager'],
    ['/professions/assets/abello-exchange.webp', 1200, 640, 'lazy'],
    ['/professions/assets/alchemist.webp', 960, 240, 'lazy'],
    ['/professions/assets/doll-controller.webp', 960, 240, 'lazy'],
    ['/professions/assets/enchanter.webp', 960, 240, 'lazy'],
    ['/professions/assets/disjointer.webp', 960, 240, 'lazy'],
    ['/professions/assets/disjointer-tuning.webp', 1200, 520, 'lazy']
  ])
  for (const image of images) {
    expect(image.alt).toMatch(koreanText)
  }
  await act(async () => {
    images[0].dispatchEvent(new Event('error'))
  })
  expect(container.querySelectorAll('figure img')).toHaveLength(6)
  expect(images[0].isConnected).toBe(false)
  expect(container.querySelector('#overview')?.textContent).toBe('육성 기준과 계산 방식')
})

it('제조법의 완성품과 재료에 카탈로그의 공식 아이콘만 표시한다', async () => {
  const items = { ...levelingCatalog.items }
  const breath = '7f6848416b9145cd706c19558844a967'
  const potionId = 'b'.repeat(32)
  const cubeId = 'c'.repeat(32)
  items.potion = { ...items.potion, hasOfficialIcon: true, neopleItemId: potionId }
  items.crystal = { ...items.crystal, hasOfficialIcon: true, neopleItemId: cubeId }
  items[breath] = { ...items[breath], hasOfficialIcon: true }
  const recipes = levelingCatalog.recipes.map((recipe) => {
    if (recipe.recipeKey === 'potion') {
      return { ...recipe, name: '전문가용 HP 포션 제조법' }
    }

    if (recipe.recipeKey === 'crystal') {
      return { ...recipe, name: '청색 큐브 조각-> 적색 큐브 조각 변환 주문서' }
    }

    return recipe
  })
  server.use(http.get(catalogUrl, () => HttpResponse.json({ ...levelingCatalog, items, recipes })))
  await render()
  await vi.waitFor(() => expect(container.textContent).toContain('2026-12-26 11:34'))
  const recipe = container.querySelector(
    'table[aria-label="연금술사 제작 순서"] tbody tr td:nth-child(3)'
  )!
  expect(recipe.textContent).toBe('전문가용 HP 포션 (1)')
  expect(recipe.querySelector('img')?.src).toBe('https://img-api.neople.co.kr/df/items/' + potionId)
  const conversion = [...container.querySelectorAll('td')].find(
    (cell) => cell.textContent === '청색 → 적색 큐브 조각 변환 주문서 (9)'
  )
  expect(conversion?.querySelector('img')?.src).toBe(
    'https://img-api.neople.co.kr/df/items/' + cubeId
  )
  const materials = container.querySelectorAll(
    'table[aria-label="연금술사 마스터까지 필요한 재료"] tbody th'
  )
  expect(materials[0].textContent).toBe('생명의 숨결')
  expect(materials[0].querySelector('img')?.src).toBe(
    'https://img-api.neople.co.kr/df/items/' + items[breath].neopleItemId
  )
  expect(materials[1].textContent).toBe('황금 가루')
  expect(materials[1].querySelector('img')).toBeNull()
  await act(async () => {
    recipe.querySelector('img')!.dispatchEvent(new Event('error'))
  })
  expect(recipe.querySelector('img')).toBeNull()
  expect(recipe.textContent).toBe('전문가용 HP 포션 (1)')
})

it('세 직업의 두 경로와 해체기 튜닝비를 같은 축에서 비교하고 시세가 도착하면 금액과 막대 길이를 함께 바꾼다', async () => {
  const pending = Promise.withResolvers<void>()
  server.use(
    http.post<never, { itemKeys: string[] }>(pricesUrl, async ({ request }) => {
      const { itemKeys } = await request.json()
      await pending.promise

      return HttpResponse.json({ prices: quotes(itemKeys) })
    })
  )
  await render()
  const initial = chartBars()
  pending.resolve()
  expect(initial[0].text).toBe('경매장 즉시 구매참고가1,887,193골드')
  expect(initial[2].width).toBe(100)
  expect(initial[0].width).toBeCloseTo(68.84, 1)
  await vi.waitFor(() => expect(container.textContent).toContain('2026-12-26 11:34'))
  const live = chartBars()
  expect(live.map(({ text }) => text)).toEqual([
    '경매장 즉시 구매1,727,257골드',
    '아벨로 교환1,622,730골드',
    '경매장 즉시 구매1,022,143골드',
    '아벨로 교환1,037,969골드',
    '경매장 즉시 구매440,800골드',
    '아벨로 교환142,880골드',
    '튜닝만2,580,000골드'
  ])
  expect(live[0].width).toBeCloseTo(66.95, 1)
  expect(live[6].width).toBe(100)
  const auction = container.querySelector<HTMLButtonElement>('figure button')!
  await act(async () => auction.click())
  expect(chartBars().map(({ text }) => text)).toEqual([
    '아벨로 교환1,622,730골드',
    '아벨로 교환1,037,969골드',
    '아벨로 교환142,880골드',
    '튜닝만2,580,000골드'
  ])
})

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
  expect(
    chartBars()
      .slice(4, 6)
      .map(({ text }) => text)
  ).toEqual(['경매장 즉시 구매참고가2,054,736골드', '아벨로 교환142,880골드'])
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
  expect(chartBars()[2]).toEqual({ text: '경매장 즉시 구매참고가2,741,595골드', width: 100 })
  expect(container.querySelector('table img')).toBeNull()
  expect(costs('인형사')).toEqual([
    ['2,741,595참고가', '2,204,667참고가'],
    ['2,234,492참고가', '1,509,234참고가']
  ])
})

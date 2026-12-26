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

const magicCrystal = '15162c9cfb07a537c797b1d84f54e08f'
const product = '4436d8b35f3f598e4878f754b89c3b87'
const itemsWithResale: typeof levelingCatalog.items = {
  ...levelingCatalog.items,
  [magicCrystal]: {
    ...levelingCatalog.items.flower,
    key: magicCrystal,
    name: '마력 결정',
    neopleItemId: magicCrystal,
    hasOfficialIcon: true
  },
  [product]: {
    ...levelingCatalog.items.flower,
    key: product,
    name: '무색 마력의 산물',
    neopleItemId: product,
    hasOfficialIcon: true
  }
}

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  server.use(
    http.get(catalogUrl, () => HttpResponse.json({ ...levelingCatalog, items: itemsWithResale })),
    ...levelingHandlers
  )
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.useRealTimers()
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

function summaryCosts() {
  const rows = container.querySelectorAll(
    'table[aria-label="전문직업별 예상 비용 (골드)"] tbody tr'
  )

  return [...rows].map((row) =>
    [...row.querySelectorAll('th, td')].slice(0, 3).map((cell) => cell.textContent)
  )
}

function resaleRows() {
  const rows = container.querySelectorAll<HTMLTableRowElement>(
    'table[aria-label="무색 마력의 산물 되팔기"] tbody tr'
  )

  return [...rows].map((row) => [...row.cells].map((cell) => cell.textContent))
}

const previousMaxLevelLabel = /마스터|\bM\b/
const costChartSelector = '#summary ~ * :is(figure[aria-label], [data-chart-mark])'

it('가이드 이미지와 비용 차트 없이 숙련도와 만렙 비용을 표로 보여 준다', async () => {
  await render()
  expect(container.querySelector('img[src^="/professions/assets/"]')).toBeNull()
  expect(container.querySelector(costChartSelector)).toBeNull()
  expect(container.querySelector('h1')?.textContent).toBe('전문직업 1레벨부터 만렙까지')
  expect(container.querySelector('#summary')?.textContent).toBe('네 직업 만렙 비용 비교')
  expect(
    container.querySelector('table[aria-label="네 직업 공통 숙련도"] tbody tr:last-child th')
      ?.textContent
  ).toBe('만렙')
  expect(
    container.querySelector('table[aria-label="전문직업별 예상 비용 (골드)"] thead')?.textContent
  ).toContain('1 → 만렙')
  expect(container.textContent).toContain('만렙(숙련도 1,195)')
  expect(container.textContent).not.toMatch(previousMaxLevelLabel)
})

it('제조법의 완성품과 재료에 카탈로그의 공식 아이콘만 표시한다', async () => {
  const items = { ...itemsWithResale }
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
  await vi.waitFor(() => expect(container.textContent).toContain('시세 확인'))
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
    'table[aria-label="연금술사 만렙까지 필요한 재료"] tbody th'
  )
  expect(materials[0].textContent).toBe('생명의 숨결')
  expect(materials[0].querySelector('img')?.src).toBe(
    'https://img-api.neople.co.kr/df/items/' + items[breath].neopleItemId
  )
  expect(materials[1].textContent).toBe('황금 가루')
  expect(materials[1].querySelector('img')).toBeNull()
  const icons = container.querySelectorAll<HTMLImageElement>(
    'table[aria-label="무색 마력의 산물 되팔기"] img'
  )
  expect([...icons].map((icon) => icon.src)).toEqual([
    'https://img-api.neople.co.kr/df/items/' + product,
    'https://img-api.neople.co.kr/df/items/' + magicCrystal
  ])
  await act(async () => {
    recipe.querySelector('img')!.dispatchEvent(new Event('error'))
  })
  expect(recipe.querySelector('img')).toBeNull()
  expect(recipe.textContent).toBe('전문가용 HP 포션 (1)')
})

it('요약 표에서 시세가 도착하면 세 직업의 참고가를 갱신하고 해체기 튜닝비는 유지한다', async () => {
  const pending = Promise.withResolvers<void>()
  server.use(
    http.post<never, { itemKeys: string[] }>(pricesUrl, async ({ request }) => {
      const { itemKeys } = await request.json()
      await pending.promise

      return HttpResponse.json({ prices: quotes(itemKeys) })
    })
  )
  await render()
  const initial = summaryCosts()
  const reference = resaleRows()
  pending.resolve()
  expect(initial[0]).toEqual(['연금술사', '경매장 즉시 구매', '1,887,193참고가'])
  expect(initial.slice(4)).toEqual([
    ['마법부여가', '무색 마력의 산물 되팔기', '순지출 98,593초기 7,725,800참고가'],
    ['마법부여가', '커먼 보주, 경매장 즉시 구매', '2,054,736참고가'],
    ['마법부여가', '커먼 보주, 아벨로 교환', '1,565,296참고가'],
    ['해체가', '튜닝만', '2,580,000']
  ])
  expect(reference.slice(-2)).toEqual([
    ['초기 총지출 (골드)', '7,725,800참고가', '6,901,480참고가'],
    ['전량 판매 후 순지출 (골드)', '98,593참고가', '91,246참고가']
  ])
  await vi.waitFor(() => expect(container.textContent).toContain('시세 확인'))
  expect(container.querySelector(costChartSelector)).toBeNull()
  expect(summaryCosts()).toEqual([
    ['연금술사', '경매장 즉시 구매', '1,727,257'],
    ['연금술사', '아벨로 교환', '1,622,730'],
    ['인형사', '경매장 즉시 구매', '1,022,143'],
    ['인형사', '아벨로 교환', '1,037,969'],
    ['마법부여가', '무색 마력의 산물 되팔기', '순지출 84,970초기 316,800'],
    ['마법부여가', '커먼 보주, 경매장 즉시 구매', '440,800'],
    ['마법부여가', '커먼 보주, 아벨로 교환', '142,880'],
    ['해체가', '튜닝만', '2,580,000']
  ])
})

it('시세를 한 번에 조회하고 학습비, NPC 구매비, 교환 수량을 반영한 누적 비용을 보여 준다', async () => {
  vi.setSystemTime(new Date('2026-12-26T03:45:00Z'))
  const requests: string[][] = []
  server.use(
    http.post<never, { itemKeys: string[] }>(pricesUrl, async ({ request }) => {
      const { itemKeys } = await request.json()
      requests.push(itemKeys)

      const prices = { ...quotes(itemKeys), [product]: { status: 'ok', unitPrice: 109, checkedAt } }

      return HttpResponse.json({ prices })
    })
  )
  await render()
  await vi.waitFor(() => expect(container.textContent).toContain('시세 확인 1시간 전'))
  const time = container.querySelector<HTMLTimeElement>('[role="status"] time')
  expect(time?.dateTime).toBe(checkedAt)
  expect(time?.title).toBe('12-26 11:34')
  expect(requests).toHaveLength(1)
  expect(requests[0]).toHaveLength(18)
  expect(new Set(requests[0]).size).toBe(18)
  expect(requests[0]).toEqual(expect.arrayContaining(['cube', magicCrystal, product]))
  expect(requests[0]).not.toContain('potion')
  expect(costs('연금술사')).toEqual([
    ['1,727,257', '1,626,457'],
    ['1,622,730', '1,603,578']
  ])
  expect(costs('인형사')).toEqual([
    ['1,022,143', '950,743'],
    ['1,037,969', '678,909']
  ])
  expect(resaleRows()).toEqual([
    ['무색 마력의 산물', '2,390', '2,134'],
    ['마력 결정', '2,390', '2,134'],
    ['무색 큐브 조각', '23,900', '21,340'],
    ['초기 총지출 (골드)', '316,800', '286,080'],
    ['전량 판매 후 순지출 (골드)', '64,106', '60,453']
  ])
  expect(container.textContent).toContain('빠른 육성 대안(커먼 보주)')
  expect(costs('커먼 보주')).toEqual([
    ['440,800', '417,600'],
    ['142,880', '135,360']
  ])
})

it('연금술사 경로에 거래가 드문 완제품을 대량으로 되파는 방법을 넣지 않는다', async () => {
  await render()
  const alchemy = container.querySelector('#alchemist')?.closest('section')
  expect(alchemy?.textContent).toContain('0골드로 계산했습니다')
  for (const name of ['성스러운 축복', '강화의 비밀', '리페어 포션']) {
    expect(container.textContent).not.toContain(name)
  }
})

it.each([
  [product, 'no_listing', '무색 마력의 산물 (매물 없음)'],
  [product, 'unavailable', '무색 마력의 산물 (조회 실패)'],
  [magicCrystal, 'no_listing', '마력 결정 (매물 없음)']
])(
  '%s 시세가 %s이면 되팔기 경로만 초기 지출과 순지출을 모두 참고가로 표시한다',
  async (key, status, message) => {
    server.use(
      http.post<never, { itemKeys: string[] }>(pricesUrl, async ({ request }) => {
        const { itemKeys } = await request.json()
        const prices = { ...quotes(itemKeys), [key]: { status, unitPrice: null, checkedAt } }

        return HttpResponse.json({ prices })
      })
    )
    await render()
    await vi.waitFor(() => expect(container.textContent).toContain(message))
    expect(resaleRows().slice(-2)).toEqual([
      ['초기 총지출 (골드)', '7,725,800참고가', '6,901,480참고가'],
      ['전량 판매 후 순지출 (골드)', '98,593참고가', '91,246참고가']
    ])
    expect(summaryCosts()[4][2]).toBe('순지출 98,593초기 7,725,800참고가')
    expect(costs('커먼 보주')).toEqual([
      ['440,800', '417,600'],
      ['142,880', '135,360']
    ])
  }
)

it('거래 불가와 식별자가 없는 품목은 요청에서 빼고 매물 없음과 조회 실패는 경로별로 구분한다', async () => {
  const items = { ...itemsWithResale }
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
  expect(costs('커먼 보주')).toEqual([
    ['2,054,736참고가', '1,946,592참고가'],
    ['142,880', '135,360']
  ])
  expect(summaryCosts().slice(4, 7)).toEqual([
    ['마법부여가', '무색 마력의 산물 되팔기', '순지출 84,970초기 316,800'],
    ['마법부여가', '커먼 보주, 경매장 즉시 구매', '2,054,736참고가'],
    ['마법부여가', '커먼 보주, 아벨로 교환', '142,880']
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
  expect(summaryCosts()[2]).toEqual(['인형사', '경매장 즉시 구매', '2,741,595참고가'])
  expect(container.querySelector('table img')).toBeNull()
  expect(costs('인형사')).toEqual([
    ['2,741,595참고가', '2,204,667참고가'],
    ['2,234,492참고가', '1,509,234참고가']
  ])
})

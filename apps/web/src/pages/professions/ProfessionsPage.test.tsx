// @vitest-environment jsdom
import { PROFESSION_CARD_GRADES } from '@dfragon/lib/professions'
import { http, HttpResponse } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  catalog,
  crystal,
  mixture,
  potion,
  prices,
  recipeKeys,
  scroll
} from '#entities/profession/api/professions.fixture'
import {
  catalogUrl,
  visibleUrl,
  pricesUrl,
  professionHandlers
} from '#entities/profession/api/professions.handlers'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { ProfessionsPage } from './ProfessionsPage'

let container: HTMLDivElement
let root: Root
beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  server.use(...professionHandlers)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

async function render() {
  await act(async () =>
    root.render(
      <TestQueryClient>
        <TestRouter path="/professions">
          <ProfessionsPage />
        </TestRouter>
      </TestQueryClient>
    )
  )
}

function waitFor(text: string) {
  return vi.waitFor(() => expect(container.textContent).toContain(text))
}

async function click(name: string) {
  const target = [...container.querySelectorAll<HTMLElement>('button,[role="tab"],label')].find(
    (element) => element.getAttribute('aria-label') === name || element.textContent === name
  )

  if (!target) {
    throw new Error(name)
  }

  await act(async () => target.click())
}

async function fill(name: string, value: string) {
  const input = container.querySelector<HTMLInputElement>('input[aria-label="' + name + '"]')

  if (!input) {
    throw new Error(name)
  }

  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

function metric(label: string) {
  const term = [...container.querySelectorAll('dt')].find(
    (element) => element.textContent === label
  )

  return term?.nextElementSibling?.textContent
}

it('현재 탭의 공개 제작법과 숨긴 중간재에 필요한 거래 가능 항목만 한 번씩 요청한다', async () => {
  const requests: string[][] = []
  server.use(
    http.post<never, { itemKeys: string[] }>(pricesUrl, async ({ request }) => {
      const { itemKeys } = await request.json()
      requests.push(itemKeys.sort())

      const quotes = Object.fromEntries(itemKeys.map((key) => [key, prices[key]]))

      return HttpResponse.json({ prices: quotes })
    })
  )
  await render()
  await waitFor('최저가 501')
  expect(requests).toEqual([['crystal', 'cube', 'flower', 'mixture', 'potion']])
  expect(container.querySelector('a')?.getAttribute('href')).toBe('/blog/professions-leveling')
  expect(container.textContent).not.toContain('달빛 가루')
  await click('달빛 물약')
  expect(container.textContent).toContain('달빛 가루')
  expect(metric('총 제작 원가')).toBe('305 골드')
  await click('구매')
  expect(metric('총 제작 원가')).toBe('455 골드')
  await click('인형사')
  await waitFor('일부 시세 조회 실패')
  await click('마법부여가')
  await waitFor('950')
  await click('연금술사')
  await waitFor('최저가 501')
  expect(requests.slice(1)).toEqual([['doll', 'thread'], ['dust']])
})

it('재료를 누르면 다른 직업 탭에서 검색과 카테고리를 초기화하고 제작법을 펼친다', async () => {
  server.use(
    http.get(visibleUrl, () =>
      HttpResponse.json({ recipeKeys: [...recipeKeys, mixture.recipeKey] })
    )
  )
  await render()
  await waitFor('달빛 물약')
  await click('인형사')
  await click('일반 제작')
  await fill('이름 검색', '인형')
  await click('작은 인형')
  await click('달빛 가루 (연금술사 제작법으로 이동)')

  expect(container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe(
    '연금술사'
  )
  expect(container.querySelector<HTMLInputElement>('input[type="search"]')?.value).toBe('')
  expect(
    container.querySelector('[aria-label="카테고리"] [aria-pressed="true"]')?.textContent
  ).toBe('전체')
  expect(container.querySelector('section[aria-label="달빛 가루 상세"]')).not.toBeNull()
  expect(document.activeElement?.getAttribute('aria-label')).toBe('달빛 가루')
  expect(container.querySelector('button[aria-expanded="true"]')?.getAttribute('aria-label')).toBe(
    '달빛 가루'
  )

  await click('인형사')
  await click('연금술사')
  expect(container.querySelector('button[aria-expanded="true"]')).toBeNull()
})

it('같은 재료의 변환과 일반 제작이 모두 공개되면 일반 제작 행으로 스크롤한다', async () => {
  const conversion = { ...crystal, name: '달빛 가루 변환', output: mixture.output }
  const bundle = { ...catalog, recipes: [conversion, mixture, potion] }
  server.use(
    http.get(catalogUrl, () => HttpResponse.json(bundle)),
    http.get(visibleUrl, () =>
      HttpResponse.json({ recipeKeys: [...recipeKeys, mixture.recipeKey] })
    )
  )
  await render()
  await waitFor('달빛 물약')
  await click('달빛 물약')
  const row = container.querySelector('button[aria-label="달빛 가루"]')?.closest('tr')
  if (!row) {
    throw new Error('달빛 가루')
  }

  const scroll = vi.fn()
  row.scrollIntoView = scroll
  await click('달빛 가루 (연금술사 제작법으로 이동)')
  expect(row.getAttribute('aria-selected')).toBe('true')
  expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ block: 'center' }))
})

it('같은 직업의 하위 재료를 누르면 필터에 가려진 변환 제작법을 펼친다', async () => {
  const intermediate = { ...mixture, materials: [{ itemKey: 'crystal', quantity: 1 }] }
  const bundle = { ...catalog, recipes: [potion, intermediate, crystal] }
  server.use(http.get(catalogUrl, () => HttpResponse.json(bundle)))
  await render()
  await waitFor('최저가 501')
  await click('일반 제작')
  await fill('이름 검색', '물약')
  await click('달빛 물약')
  await click('푸른 결정 (연금술사 제작법으로 이동)')

  expect(container.querySelector('section[aria-label="푸른 결정 변환 상세"]')).not.toBeNull()
  expect(container.querySelector('section[aria-label="달빛 물약 상세"]')).toBeNull()
})

it('제작법이 숨겨진 재료와 제작법이 없는 재료는 이름만 표시한다', async () => {
  await render()
  await waitFor('최저가 501')
  await click('달빛 물약')
  const names = [...container.querySelectorAll('li strong')].map((element) => element.textContent)
  expect(names).toContain('달빛 가루')
  expect(names).toContain('달빛 꽃잎')
  expect(container.querySelector('li button[aria-label*="제작법으로 이동"]')).toBeNull()
})

it('검색, 카테고리와 순수익 정렬을 적용한다', async () => {
  await render()
  await waitFor('최저가 501')
  expect(container.querySelector('tbody tr')?.textContent).toContain('푸른 결정')
  await click('순수익순')
  expect(container.querySelector('tbody tr')?.textContent).toContain('달빛 물약')
  await click('변환')
  expect(container.textContent).not.toContain('달빛 물약')
  await fill('이름 검색', '물약')
  expect(container.textContent).toContain('검색 결과가 없습니다.')
  await click('전체')
  expect(container.textContent).toContain('달빛 물약')
  expect(container.textContent).not.toContain('푸른 결정')
})

it('한도 초과분, 보유 수량과 수동 단가를 반영하고 단가를 지우면 교환가로 돌아간다', async () => {
  await render()
  await waitFor('최저가 501')
  await click('푸른 결정 변환')
  await click('아벨로 교환')
  await fill('제작 횟수', '60')
  expect(container.textContent).toContain('일일 한도 초과 20개')
  expect(metric('총 제작 원가')).toBe('3,000 골드')
  await fill('달빛 꽃잎 보유 수량', '30')
  expect(metric('추가 지출')).toBe('1,800 골드')
  await fill('달빛 꽃잎 수동 단가', '80')
  expect(metric('추가 지출')).toBe('7,200 골드')
  expect(metric('총 제작 원가')).toBe('9,600 골드')
  await fill('달빛 꽃잎 수동 단가', '')
  expect(metric('총 제작 원가')).toBe('3,000 골드')
  expect(container.querySelector('time')?.dateTime).toBe('2026-01-01T03:00:00Z')
})

it('마법부여가의 전체 목록에서 여섯 등급 주문서를 별도 필터 없이 보여 준다', async () => {
  const recipes = PROFESSION_CARD_GRADES.map((cardGrade) => {
    const name = cardGrade + ' 주문서'
    const recipeKey = 'scroll-' + cardGrade

    return { ...scroll, cardGrade, name, recipeKey }
  })
  const keys = recipes.map((recipe) => recipe.recipeKey)

  server.use(
    http.get(catalogUrl, () => HttpResponse.json({ ...catalog, recipes })),
    http.get(visibleUrl, () => HttpResponse.json({ recipeKeys: keys }))
  )
  await render()
  await waitFor('등록된 제작법이 없습니다.')
  await click('마법부여가')

  const filters = container.querySelectorAll('[aria-label="카테고리"] button')
  expect(Array.from(filters, (filter) => filter.textContent)).toEqual(['전체', '일반 제작', '변환'])
  const rows = container.querySelectorAll('tbody th button')
  const names = Array.from(rows, (row) => row.getAttribute('aria-label'))
  expect(names).toHaveLength(6)
  const expected = recipes.map((recipe) => recipe.name)
  expect(names).toEqual(expect.arrayContaining(expected))
})

it('마법부여가 전용 장비는 기본 재료만 줄이며 카드와 보주 단가를 반영한다', async () => {
  await render()
  await waitFor('달빛 물약')
  await click('마법부여가')
  await waitFor('950')
  await click('레어 주문서')
  expect(metric('직접 부여')).toBe('750 골드')
  await click('전용 장비')
  expect(metric('직접 부여')).toBe('700 골드')
  expect(metric('보주 추가 재료')).toBe('200 골드')
  await fill('몬스터 카드 단가', '100')
  await fill('보주 판매가', '1500')
  expect(metric('보주 제작')).toBe('1,000 골드')
  expect(metric('순수익')).toBe('455 골드')
  await click('레어 주문서')
  expect(container.querySelector('tbody tr')?.textContent).toContain('455')
})

it('주문서도 공개 목록에 없으면 노출하지 않고 시세를 요청하지 않는다', async () => {
  const request = vi.fn()
  server.use(
    http.get(visibleUrl, () => HttpResponse.json({ recipeKeys: [] })),
    http.post(pricesUrl, request)
  )
  await render()
  await waitFor('등록된 제작법이 없습니다.')
  await click('마법부여가')
  expect(container.textContent).toContain('등록된 제작법이 없습니다.')
  expect(container.textContent).not.toContain('레어 주문서')
  expect(request).not.toHaveBeenCalled()
})

it.each([catalogUrl, visibleUrl])('%s 형식이 잘못되면 오류를 표시한다', async (url) => {
  server.use(http.get(url, () => HttpResponse.json({})))
  await render()
  await waitFor('제작법을 받지 못했습니다.')
  expect(container.querySelector('table')).toBeNull()
})

it('시세 요청 실패 후 재조회해 경매장 가격과 매물 없음을 구분한다', async () => {
  server.use(http.post(pricesUrl, () => new HttpResponse(null, { status: 503 }), { once: true }))
  await render()
  await waitFor('시세 조회 실패')
  await click('다시 조회')
  await waitFor('최저가 501')
  expect(container.textContent).not.toContain('시세 조회 실패')
  expect(container.querySelector('button[aria-label="푸른 결정 변환"]')?.textContent).toContain(
    '최저가 -'
  )
  await click('푸른 결정 변환')
  const time = container.querySelector<HTMLTimeElement>('section time')
  expect(time?.parentElement?.textContent).toBe('-2026-01-01 12:00')
  expect(time?.dateTime).toBe('2026-01-01T03:00:00Z')
})

it('거래할 수 없는 완제품의 최저가에는 하이픈을 표시한다', async () => {
  const items = { ...catalog.items, crystal: { ...catalog.items.crystal, tradeable: false } }
  server.use(http.get(catalogUrl, () => HttpResponse.json({ ...catalog, items })))
  await render()
  await waitFor('최저가 501')
  const row = container.querySelector('button[aria-label="푸른 결정 변환"]')?.closest('tr')
  expect(row?.cells[3]?.textContent).toBe('-')
})

it('목표 수량에 전용 장비의 기대 생산량을 적용한다', async () => {
  await render()
  await waitFor('최저가 501')
  await click('푸른 결정 변환')
  await click('목표 수량')
  await fill('목표 수량', '21')
  expect(metric('총 제작 원가')).toBe('2,100 골드')
  await click('전용 장비')
  expect(container.textContent).toContain('20회, 기대 생산량 21개')
  expect(metric('총 제작 원가')).toBe('2,000 골드')
})

it('시세가 도착하기 전에 탭을 바꿔도 같은 키를 다시 요청하지 않는다', async () => {
  const pending = Promise.withResolvers<void>()
  const requests: string[][] = []
  server.use(
    http.post<never, { itemKeys: string[] }>(pricesUrl, async ({ request }) => {
      const { itemKeys } = await request.json()
      requests.push(itemKeys.sort())

      if (itemKeys.includes('potion')) {
        await pending.promise
      }

      const quotes = Object.fromEntries(itemKeys.map((key) => [key, prices[key]]))

      return HttpResponse.json({ prices: quotes })
    })
  )
  await render()
  await waitFor('시세 조회 중')
  await click('마법부여가')
  await vi.waitFor(() => expect(requests).toHaveLength(2))
  expect(requests[1]).toEqual(['dust'])
  await act(async () => pending.resolve())
  await waitFor('950')
  expect(container.textContent).not.toContain('시세 조회 중')
})

it('시세 API 한도를 넘는 재료는 나눠 요청하고 식별자가 없는 재료는 제외한다', async () => {
  const requests: string[][] = []
  const items = { ...catalog.items }
  const materials = Array.from({ length: 199 }, (_, index) => {
    const itemKey = 'ingredient-' + index
    items[itemKey] = { ...items.flower, key: itemKey }

    return { itemKey, quantity: 1 }
  })
  items.unknown = { ...items.flower, key: 'unknown', neopleItemId: null }
  materials.push({ itemKey: 'unknown', quantity: 1 })
  const bundle = { ...catalog, items, recipes: [{ ...crystal, materials }] }
  server.use(
    http.get(catalogUrl, () => HttpResponse.json(bundle)),
    http.post<never, { itemKeys: string[] }>(pricesUrl, async ({ request }) => {
      const { itemKeys } = await request.json()
      requests.push(itemKeys)
      const quotes = Object.fromEntries(itemKeys.map((key) => [key, prices.flower]))

      return HttpResponse.json({ prices: quotes })
    })
  )
  await render()
  await waitFor('푸른 결정 변환')
  await vi.waitFor(() => expect(container.textContent).not.toContain('시세 조회 중'))
  const requested = requests.flat()
  expect(requests.every((batch) => batch.length <= 200)).toBe(true)
  expect(requested).toHaveLength(201)
  expect(new Set(requested).size).toBe(201)
  expect(requested).toContain('ingredient-198')
  expect(requested).not.toContain('unknown')
  await click('푸른 결정 변환')
  expect(container.textContent).not.toContain('조회 중')
  expect(container.textContent).toContain('시세 미확인')
})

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
  quote,
  recipeKeys,
  scroll
} from '#entities/profession/api/professions.fixture'
import {
  catalogUrl,
  pricesUrl,
  professionHandlers,
  recipeViewsUrl,
  visibleUrl
} from '#entities/profession/api/professions.handlers'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter, useRouterState } from '#testing/test-support/test-router'
import { ITEM_DETAIL_URL } from '#widgets/item-tooltip/api/item-detail.handlers'
import { ProfessionsPage } from './ProfessionsPage'

const invalidGoldUnit = /골드\s*골드|\d\s+골드/
const craftOverridesKey = 'dfragon:professions:craft-overrides:v1'
const favoritesKey = 'dfragon:professions:favorites:v1'
const conversionName = '달빛 꽃잎 → 푸른 결정 변환'
const searchField = '물품 또는 재료 검색'
const alchemistPath = '/professions/alchemist'
const dollControllerPath = '/professions/doll-controller'
const enchanterPath = '/professions/enchanter'
const potionPath = alchemistPath + '?recipe=potion'
const conversionPath = alchemistPath + '?recipe=crystal'
const dollPath = dollControllerPath + '?recipe=doll'
const scrollPath = enchanterPath + '?recipe=scroll'

let container: HTMLDivElement
let root: Root
beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  server.use(...professionHandlers)
})
afterEach(async () => {
  await act(async () => root.unmount())
  vi.restoreAllMocks()
  vi.useRealTimers()
  container.remove()
  localStorage.removeItem(favoritesKey)
  localStorage.removeItem(craftOverridesKey)
  localStorage.removeItem('dfragon:professions:recipe-views:v1')
})

function RouteLocation() {
  const href = useRouterState({ select: (state) => state.location.href })

  return <span hidden data-route={href} />
}

async function render(path = '/professions') {
  await act(async () =>
    root.render(
      <TestQueryClient>
        <TestRouter path={path}>
          <ProfessionsPage />
          <RouteLocation />
        </TestRouter>
      </TestQueryClient>
    )
  )
}

function currentRoute() {
  return container.querySelector('[data-route]')?.getAttribute('data-route')
}

function waitFor(text: string) {
  return vi.waitFor(() => expect(container.textContent).toContain(text))
}

function control(name: string, scope: ParentNode = container) {
  const target = [...scope.querySelectorAll<HTMLElement>('a,button,label,summary')].find(
    (element) => element.getAttribute('aria-label') === name || element.textContent?.trim() === name
  )

  if (!target) {
    throw new Error(name)
  }

  return target
}

async function click(name: string, scope: ParentNode = container) {
  await act(async () => control(name, scope).click())
}

function levelRegion() {
  return container.querySelector<HTMLElement>('[aria-label="레벨별 물품"]')
}

function recipeNames(scope: ParentNode) {
  return [...scope.querySelectorAll('button[aria-label]')]
    .map((button) => button.getAttribute('aria-label') ?? '')
    .filter((name) => !name.includes('즐겨찾기'))
}

function favoriteRecipeNames() {
  return recipeNames(favoritesRegion()!)
}

function waitForRecipe(name: string) {
  return vi.waitFor(() => control(name))
}

function favoritesRegion() {
  return container.querySelector<HTMLElement>('section[aria-label="즐겨찾기"]')
}

function details(name: string) {
  return container.querySelector(`section[aria-label="${name} 상세"]`)
}

function field(name: string) {
  const input = container.querySelector<HTMLInputElement>('input[aria-label="' + name + '"]')

  if (!input) {
    throw new Error(name)
  }

  return input
}

async function fill(name: string, value: string, caret = value.length) {
  const input = field(name)

  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value)
    input.setSelectionRange(caret, caret)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

function metric(label: string) {
  const term = [...container.querySelectorAll('dt')].find(
    (element) => element.textContent === label
  )

  return term?.nextElementSibling?.textContent
}

function materialSource(name: string) {
  const input = container.querySelector('input[aria-label="' + name + ' 단가"]')

  return input?.closest('li')?.querySelector('.status-chip')?.textContent
}

it('홈의 직업 링크가 각각의 직업으로 이동한다', async () => {
  await render()
  await waitFor('전문직업 계산기')

  const professions = [
    ['연금술사', alchemistPath],
    ['인형사', dollControllerPath],
    ['마법부여가', enchanterPath]
  ]

  for (const [name, path] of professions) {
    expect(control(name).getAttribute('href')).toBe(path)
  }

  expect(container.querySelector('a[href="/blog/professions-leveling"]')).toBeNull()
  await click('연금술사')
  await vi.waitFor(() => expect(currentRoute()).toBe(alchemistPath))
  expect(container.querySelector('h1')?.textContent).toBe('연금술사')
  expect(details(conversionName)).toBeNull()
})

it('인기 물품이 있어도 즐겨찾기 바로 아래에 모든 공개 물품을 레벨순으로 표시한다', async () => {
  localStorage.setItem(favoritesKey, '["doll","potion"]')
  server.use(
    http.get(visibleUrl, () =>
      HttpResponse.json({
        recipeKeys,
        popularRecipeKeys: ['doll', 'potion', 'mix', 'crystal']
      })
    )
  )
  await render(alchemistPath)
  await waitFor('많이 찾는 물품')
  const popular = container.querySelector('section[aria-label="많이 찾는 물품"]')!

  expect(favoriteRecipeNames()).toEqual(['달빛 물약'])
  expect(recipeNames(popular)).toEqual(['달빛 물약', conversionName])
  expect(popular.textContent).toContain('최근 7일')
  expect(favoritesRegion()?.nextElementSibling).toBe(levelRegion())
  expect(container.textContent).not.toContain('전체 물품')
  expect(currentRoute()).toBe(alchemistPath)
  const headings = levelRegion()?.querySelectorAll('h2') ?? []
  expect(Array.from(headings, (heading) => heading.textContent)).toEqual(['Lv. 1', 'Lv. 3'])
  const levels = levelRegion()!
  expect(recipeNames(levels)).toEqual([conversionName, '달빛 물약'])
  expect(container.querySelector('[aria-label="카테고리"]')).toBeNull()
  expect(container.querySelector('[aria-label="정렬"]')).toBeNull()
})

it('기존 전체 물품 주소에서도 즐겨찾기와 레벨 목록을 함께 표시한다', async () => {
  localStorage.setItem(favoritesKey, '["potion"]')
  await render(alchemistPath + '?recipes=all')
  await waitFor('Lv. 3')

  expect(container.textContent).not.toContain('많이 찾는 물품')
  expect(favoritesRegion()?.nextElementSibling).toBe(levelRegion())
  expect(favoriteRecipeNames()).toEqual(['달빛 물약'])
})

it('인기 물품과 즐겨찾기가 없으면 직업 첫 화면에서 전체 물품을 보여 준다', async () => {
  await render(alchemistPath)
  await waitFor('Lv. 3')

  const levels = levelRegion()!
  expect(recipeNames(levels)).toEqual([conversionName, '달빛 물약'])
  expect(container.querySelector('section[aria-label="많이 찾는 물품"]')).toBeNull()
  expect(favoritesRegion()).toBeNull()
  expect(container.textContent).not.toContain('전체 물품')
  expect(currentRoute()).toBe(alchemistPath)
  expect(details(conversionName)).toBeNull()
})

it('상세에서 저장한 즐겨찾기를 홈에서 복원하고 해제하면 영역을 없앤다', async () => {
  await openPotion()
  await click('달빛 물약 즐겨찾기 추가')
  expect(localStorage.getItem(favoritesKey)).toBe('["potion"]')

  await act(async () => root.unmount())
  root = createRoot(container)
  await render()
  await waitForRecipe('달빛 물약')
  expect(favoriteRecipeNames()).toEqual(['달빛 물약'])

  await click('달빛 물약', favoritesRegion()!)
  await waitForRecipe('달빛 물약 즐겨찾기 해제')
  await click('달빛 물약 즐겨찾기 해제')
  expect(localStorage.getItem(favoritesKey)).toBe('[]')
  await click('연금술사')
  await waitFor('Lv. 3')
  expect(favoritesRegion()).toBeNull()
})

it('저장소를 읽거나 쓸 수 없어도 현재 화면에서 즐겨찾기를 추가하고 해제한다', async () => {
  function blocked(): never {
    throw new Error('저장소 접근 차단')
  }

  const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)

  try {
    await openPotion()
    await click('달빛 물약 즐겨찾기 추가')
    expect(control('달빛 물약 즐겨찾기 해제').getAttribute('aria-pressed')).toBe('true')
    await click('달빛 물약 즐겨찾기 해제')
    expect(control('달빛 물약 즐겨찾기 추가').getAttribute('aria-pressed')).toBe('false')
  } finally {
    read.mockRestore()
    write.mockRestore()
  }
})

it.each(['{', '{}', '[null]', '["mix"]'])(
  '저장값 %s에 표시할 즐겨찾기가 없으면 영역을 만들지 않는다',
  async (value) => {
    localStorage.setItem(favoritesKey, value)
    await render(alchemistPath)
    await waitFor('Lv. 3')

    expect(favoritesRegion()).toBeNull()
  }
)

it('홈은 직업을 가리지 않고 물품명과 재료명으로 공개 제작법을 찾는다', async () => {
  await render()
  await waitFor('전문직업 계산기')
  await fill(searchField, '은빛 실')
  await waitForRecipe('작은 인형')
  expect(container.textContent).toContain('검색 결과 1개')
  await fill(searchField, '달빛 꽃잎')
  await waitForRecipe(conversionName)
  expect(container.textContent).toContain('레어 주문서')
  expect(container.textContent).not.toContain('달빛 가루')
  await fill(searchField, '없는 물품')
  await waitFor('검색 결과가 없습니다.')
  await fill(searchField, ' 달빛 물약 ')
  await waitForRecipe('달빛 물약')
  await click('달빛 물약')

  await vi.waitFor(() => expect(details('달빛 물약')).not.toBeNull())
  expect(currentRoute()).toBe(potionPath)
})

it('홈의 물품 버튼에 키보드로 포커스하면 아이템 설명을 조회하고 Escape로 닫는다', async () => {
  const itemId = 'b'.repeat(32)
  const item = { ...catalog.items.potion, neopleItemId: itemId, rarity: '레어' }
  const bundle = { ...catalog, items: { ...catalog.items, potion: item } }
  const description = '사용 시 달빛의 기운을 얻습니다.'
  const requested = vi.fn()

  server.use(
    http.get(catalogUrl, () => HttpResponse.json(bundle)),
    http.get(visibleUrl, () => HttpResponse.json({ recipeKeys, popularRecipeKeys: ['potion'] })),
    http.get(ITEM_DETAIL_URL, ({ params }) => {
      requested(params.itemId)

      return HttpResponse.json({
        itemId,
        name: item.name,
        rarity: item.rarity,
        itemType: '소모품',
        typeDetail: null,
        availableLevel: null,
        fame: null,
        status: [],
        explain: description,
        flavorText: null,
        card: null
      })
    })
  )
  await render()
  const recipe = await waitForRecipe(item.name)

  expect(requested).not.toHaveBeenCalled()
  expect(recipe.querySelector('.text-rarity-rare:not(:empty)')?.textContent).toBe(item.name)

  await act(async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    recipe.focus()
  })

  await vi.waitFor(() => {
    const tooltip = document.querySelector('[role="tooltip"]')

    expect(tooltip?.textContent).toContain(description)
    expect(tooltip?.querySelector('.item-card-name[data-rarity="rare"]')?.textContent).toBe(
      item.name
    )
    expect(recipe.getAttribute('aria-describedby')).toBe(tooltip?.id)
  })
  expect(requested).toHaveBeenCalledExactlyOnceWith(itemId)

  await act(async () => {
    recipe.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  })
  await vi.waitFor(() => expect(document.querySelector('[role="tooltip"]')).toBeNull())
  expect(document.activeElement).toBe(recipe)
  await click(item.name)
  await vi.waitFor(() => expect(currentRoute()).toBe(potionPath))
})

it('변환 원재료와 결과물, 선택한 물품, 하위 재료, 교환 큐브에 각각의 등급색을 쓴다', async () => {
  const items = {
    ...catalog.items,
    flower: { ...catalog.items.flower, rarity: '언커먼' },
    crystal: { ...catalog.items.crystal, rarity: '유니크' },
    potion: { ...catalog.items.potion, rarity: '레어' },
    mixture: { ...catalog.items.mixture, rarity: '에픽' },
    cube: { ...catalog.items.cube, rarity: '커먼' }
  }

  server.use(
    http.get(catalogUrl, () => HttpResponse.json({ ...catalog, items })),
    http.get(visibleUrl, () =>
      HttpResponse.json({ recipeKeys: [...recipeKeys, mixture.recipeKey] })
    )
  )
  await openPotion()
  const sidebar = container.querySelector('aside')!
  const conversion = control(conversionName, sidebar)
  const selected = control('달빛 물약', sidebar)
  const detail = details('달빛 물약')!
  const ingredient = control('달빛 가루 (연금술사 제작법으로 이동)', detail)

  expect(conversion.querySelector('.text-rarity-uncommon:not(:empty)')?.textContent).toBe(
    '달빛 꽃잎'
  )
  expect(conversion.querySelector('.text-rarity-unique')?.textContent).toBe('푸른 결정')
  expect(selected.getAttribute('aria-pressed')).toBe('true')
  expect(selected.querySelector('.text-rarity-rare:not(:empty)')?.textContent).toBe('달빛 물약')
  expect(detail.querySelector('h2 .text-rarity-rare')?.textContent).toBe('달빛 물약')
  expect(ingredient.querySelector('.text-rarity-epic:not(:empty)')?.textContent).toBe('달빛 가루')
  expect(ingredient.querySelector('.underline')).toBeNull()

  await click('직작', detail)
  await click('아벨로 교환', detail)

  expect(
    ingredient.closest('li')?.querySelector('li .text-rarity-uncommon:not(:empty)')?.textContent
  ).toBe('달빛 꽃잎')
  expect(detail.querySelector('.text-rarity-common:not(:empty)')?.textContent).toBe('무색 조각')
})

it('직업과 전체 물품을 탐색할 때는 기록하지 않고 물품을 선택한 뒤 조회를 기록한다', async () => {
  vi.setSystemTime(new Date('2026-01-03T00:00:00Z'))
  const views = vi.fn()
  server.use(
    http.get(visibleUrl, () => HttpResponse.json({ recipeKeys, popularRecipeKeys: ['potion'] })),
    http.post(recipeViewsUrl, async ({ request }) => {
      views(await request.json())

      return new HttpResponse(null, { status: 204 })
    })
  )
  await render()
  await waitForRecipe('달빛 물약')
  await click('연금술사')
  await waitFor('많이 찾는 물품')
  await waitFor('Lv. 3')
  expect(views).not.toHaveBeenCalled()

  await click('달빛 물약', levelRegion()!)
  await vi.waitFor(() => expect(currentRoute()).toBe(potionPath))
  await vi.waitFor(() => expect(views).toHaveBeenCalledExactlyOnceWith({ recipeKey: 'potion' }))
})

it('공유 링크로 바로 연 상세는 가격을 조회하고 물품 조회수에는 포함하지 않는다', async () => {
  vi.setSystemTime(new Date('2026-01-04T00:00:00Z'))
  const views = vi.fn()
  server.use(
    http.post(recipeViewsUrl, () => {
      views()

      return new HttpResponse(null, { status: 204 })
    })
  )
  await openPotion()

  expect(currentRoute()).toBe(potionPath)
  expect(metric('제작 비용')).toBe('455골드')
  expect(views).not.toHaveBeenCalled()
})

it('즐겨찾기와 전체 물품에서 같은 제작법을 다시 열면 장비, 교환 설정과 단가를 이어서 사용한다', async () => {
  localStorage.setItem(favoritesKey, '["crystal"]')
  await render(alchemistPath)
  await waitForRecipe(conversionName)
  await click(conversionName, favoritesRegion()!)
  await vi.waitFor(() => expect(metric('제작 비용')).toBe('100골드'))
  await click('아벨로 교환')
  expect(metric('제작 비용')).toBe('40골드')
  await click('전용 장비')
  expect(metric('개당 기대 원가')).toBe('38골드')
  await fill('달빛 꽃잎 단가', '60')
  await click('연금술사')
  await waitFor('Lv. 3')
  await click(conversionName, levelRegion()!)
  await vi.waitFor(() => expect(details(conversionName)).not.toBeNull())
  expect(field('달빛 꽃잎 단가').value).toBe('60')
  expect(metric('제작 비용')).toBe('120골드')
  await fill('푸른 결정 단가', '0')
  expect(metric('판매 순수익')).toBe('-120골드')
  await fill('달빛 꽃잎 단가', '')
  expect(metric('제작 비용')).toBe('40골드')
  expect(metric('개당 기대 원가')).toBe('38골드')
})

it('사전에는 가격을 표시하지 않고 상세의 비용과 수익에는 골드 단위를 한 번씩 붙인다', async () => {
  const potionPrice = quote(861)
  server.use(
    http.post(pricesUrl, () => HttpResponse.json({ prices: { ...prices, potion: potionPrice } }))
  )
  await render(alchemistPath + '?recipes=all')
  await waitForRecipe('달빛 물약')
  expect(levelRegion()?.textContent).not.toContain('골드')
  await click('달빛 물약')
  const detail = details('달빛 물약')
  await vi.waitFor(() => expect(metric('경매장 구매비')).toBe('861골드'))
  expect(metric('제작 비용')).toBe('455골드')
  expect(field('달빛 물약 단가').value).toBe('861')
  expect(field('맑은 용액 단가').value).toBe('5')
  expect(materialSource('맑은 용액')).toBe('NPC')
  expect(metric('판매 순수익')).toBe('380골드')
  await fill('달빛 물약 단가', '900')
  expect(detail?.textContent).not.toContain('861골드')
  expect(metric('판매 순수익')).toBe('418골드')
  expect(container.textContent).not.toMatch(invalidGoldUnit)
})

it.each([
  [401, '경매장에서 구매 시 이득', '2,520골드'],
  [2921, '구매와 제작 비용 동일', '0골드'],
  [3000, '직접 제작 시 이득', '79골드']
] as const)(
  '경매장가가 %i골드일 때 비용 비교 결과를 %s로 표시한다',
  async (purchase, savingsLabel, savings) => {
    const mixture = quote(972)
    const potion = quote(purchase)
    const quotes = { ...prices, mixture, potion }

    server.use(http.post(pricesUrl, () => HttpResponse.json({ prices: quotes })))
    await openPotion()

    expect(metric('제작 비용')).toBe('2,921골드')
    expect(metric('경매장 구매비')).toBe(purchase.toLocaleString('ko-KR') + '골드')
    expect(metric(savingsLabel)).toBe(savings)
  }
)

it('상세에서 절약액을 비용과 판매 순수익보다 먼저 보여 준다', async () => {
  await openPotion()
  const detail = details('달빛 물약')!
  const metrics = Array.from(detail.querySelectorAll('dt'), (term) => term.textContent)
  expect(metrics[0]).toBe('직접 제작 시 이득')
  expect(metrics).toContain('판매 순수익')
  expect(metric('직접 제작 시 이득')).toBe('46골드')
  expect(metric('판매 순수익')).toBe('30골드')
  expect(document.querySelector('[role="dialog"]')).toBeNull()
})

it('전용 장비의 기대 생산량을 반영해 제작 비용과 경매장가가 같아지면 절약액이 0이 된다', async () => {
  const mixture = quote(100)
  const potion = quote(290)
  const quotes = { ...prices, mixture, potion }

  server.use(http.post(pricesUrl, () => HttpResponse.json({ prices: quotes })))
  await openPotion()

  expect(metric('제작 비용')).toBe('305골드')
  expect(metric('경매장 구매비')).toBe('290골드')
  expect(metric('경매장에서 구매 시 이득')).toBe('15골드')
  await click('전용 장비')
  expect(metric('제작 비용')).toBe('305골드')
  expect(metric('경매장 구매비')).toBe('305골드')
  expect(metric('구매와 제작 비용 동일')).toBe('0골드')
})

it('한 번에 여러 개를 만드는 제작법은 같은 완제품 수량의 제작 비용과 경매장가를 비교한다', async () => {
  const batchPotion = { ...potion, output: { itemKey: 'potion', quantity: 10 } }
  server.use(
    http.get(catalogUrl, () =>
      HttpResponse.json({ ...catalog, recipes: [mixture, crystal, batchPotion] })
    )
  )
  await openPotion()
  await click('제작 횟수 늘리기')

  expect(metric('제작 비용')).toBe('910골드')
  expect(metric('경매장 구매비')).toBe('1만 20골드')
  expect(metric('직접 제작 시 이득')).toBe('9,110골드')
})

it('같은 완제품의 변환 제작법을 원재료 이름으로 구별해서 선택한다', async () => {
  const otherConversion = {
    ...crystal,
    recipeKey: 'cube-conversion',
    materials: [{ itemKey: 'cube', quantity: 2 }]
  }

  server.use(
    http.get(catalogUrl, () =>
      HttpResponse.json({ ...catalog, recipes: [crystal, otherConversion] })
    ),
    http.get(visibleUrl, () =>
      HttpResponse.json({ recipeKeys: [crystal.recipeKey, otherConversion.recipeKey] })
    )
  )
  await render(alchemistPath)
  await waitForRecipe(conversionName)
  await click('무색 조각 → 푸른 결정 변환')
  await vi.waitFor(() => expect(metric('제작 비용')).toBe('20골드'))
  expect(currentRoute()).toBe(alchemistPath + '?recipe=cube-conversion')
})

it('NPC 가격이 더 낮아도 단가 입력칸에 경매장 시세를 먼저 표시한다', async () => {
  const items = { ...catalog.items, flower: { ...catalog.items.flower, npcGoldPrice: 20 } }

  server.use(http.get(catalogUrl, () => HttpResponse.json({ ...catalog, items })))
  await render(conversionPath)
  await vi.waitFor(() => expect(field('달빛 꽃잎 단가').value).not.toBe(''))

  expect(field('달빛 꽃잎 단가').value).toBe('50')
  expect(materialSource('달빛 꽃잎')).toBe('NPC')
  expect(metric('제작 비용')).toBe('40골드')
})

it('단가를 지우면 빈칸을 유지하고 포커스가 빠지면 시세를 복원한다', async () => {
  const flower = quote(1200)
  const quotes = { ...prices, flower }
  server.use(http.post(pricesUrl, () => HttpResponse.json({ prices: quotes })))
  await render(conversionPath)
  await vi.waitFor(() => expect(field('달빛 꽃잎 단가').value).not.toBe(''))
  const price = field('달빛 꽃잎 단가')
  expect(price.value).toBe('1,200')
  expect(materialSource('달빛 꽃잎')).toBeUndefined()
  expect(container.querySelector('input[aria-label$="보유 수량"]')).toBeNull()
  expect(metric('추가 지출')).toBeUndefined()

  price.focus()
  await fill('달빛 꽃잎 단가', '1200', 1)
  expect(price.value).toBe('1,200')
  expect(price.selectionStart).toBe(1)
  expect(materialSource('달빛 꽃잎')).toBeUndefined()
  await fill('달빛 꽃잎 단가', '')
  expect(price.value).toBe('')
  await fill('달빛 꽃잎 단가', '12345')
  expect(price.value).toBe('12,345')
  expect(materialSource('달빛 꽃잎')).toBe('직접 입력')
  await fill('달빛 꽃잎 단가', '12,3456')
  expect(price.value).toBe('123,456')
  await fill('달빛 꽃잎 단가', '1723,456', 2)
  expect(price.value).toBe('1,723,456')
  expect(price.selectionStart).toBe(3)
  expect(metric('제작 비용')).toBe('344만 6,912골드')
  await fill('달빛 꽃잎 단가', '')
  expect(document.activeElement).toBe(price)
  expect(price.value).toBe('')
  expect(materialSource('달빛 꽃잎')).toBeUndefined()
  expect(metric('제작 비용')).toBe('2,400골드')
  await act(() => price.blur())
  expect(price.value).toBe('1,200')
})

it.each(['Enter', 'Escape'])('빈 단가 입력칸에서 %s를 누르면 시세를 복원한다', async (key) => {
  await render(conversionPath)
  await vi.waitFor(() => expect(field('달빛 꽃잎 단가').value).not.toBe(''))
  const price = field('달빛 꽃잎 단가')
  price.focus()
  expect(price.value).toBe('50')
  await fill('달빛 꽃잎 단가', '')
  expect(price.value).toBe('')
  expect(price.labels?.[0].textContent).toBe('단가')
  await act(() => {
    price.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  })
  expect(price.value).toBe('50')
})

it('수량에 천 단위 쉼표를 붙이고 최소값과 안전한 정수 범위를 벗어난 입력은 무시한다', async () => {
  await render(conversionPath)
  await waitFor('제작 횟수')
  await fill('제작 횟수', '1000')
  expect(field('제작 횟수').value).toBe('1,000')
  const material = field('달빛 꽃잎 단가').closest('li')
  expect(material?.textContent).toContain('수량 2,000')
  for (const value of ['0', '1,2a3', '9,007,199,254,740,992']) {
    await fill('제작 횟수', value)
    expect(field('제작 횟수').value).toBe('1,000')
  }
})

it.each([
  [potionPath, '달빛 물약', ['제작 횟수', '달빛 가루 단가', '맑은 용액 단가', '달빛 물약 단가']],
  [
    scrollPath,
    '레어 주문서',
    ['제작 횟수', '달빛 꽃잎 단가', '보주 가루 단가', '몬스터 카드 단가', '보주 판매가']
  ]
] as const)(
  '%s 상세에서 제작 횟수, 재료 단가, 판매 단가 순으로 입력한다',
  async (path, name, labels) => {
    await render(path)
    await waitFor('제작 횟수')
    const inputs = details(name)?.querySelectorAll('input[inputmode="numeric"]') ?? []

    expect(Array.from(inputs, (input) => input.getAttribute('aria-label'))).toEqual(labels)
  }
)

it('상세에 보이는 하위 재료와 교환 재료까지 포함해 가장 최근 시세 기준을 한 번만 표시한다', async () => {
  vi.setSystemTime(new Date('2026-01-01T05:15:00Z'))
  const quotes = {
    ...prices,
    flower: { ...prices.flower, checkedAt: '2026-01-01T04:00:00Z' },
    potion: { ...prices.potion, checkedAt: '2026-01-01T12:30:00+09:00' },
    cube: { ...prices.cube, checkedAt: '2026-01-01T05:00:00Z' },
    crystal: { ...prices.crystal, checkedAt: '2026-01-01T06:00:00Z' }
  }

  server.use(http.post(pricesUrl, () => HttpResponse.json({ prices: quotes })))
  await openPotion()
  const detail = details('달빛 물약')
  await click('직작')
  expect(detail?.querySelectorAll('time')).toHaveLength(1)
  expect(detail?.querySelector('li time')).toBeNull()
  expect(detail?.textContent).toContain('시세 기준 1시간 전')
  expect(detail?.querySelector('time')?.title).toBe('01-01 13:00')
  await click('구매')
  expect(detail?.querySelector('time')?.dateTime).toBe(quotes.potion.checkedAt)
  await click('아벨로 교환')
  expect(detail?.querySelectorAll('time')).toHaveLength(1)
  expect(detail?.querySelector('time')?.dateTime).toBe(quotes.cube.checkedAt)
})

it('완제품 매물이 없으면 구매비와 절약액을 비워 두고 제작 비용을 계산한다', async () => {
  await render(conversionPath)
  await vi.waitFor(() => expect(metric('제작 비용')).toBe('100골드'))

  expect(metric('경매장 구매비')).toBe('-')
  expect(metric('비용 비교')).toBe('-')
  expect(metric('판매 순수익')).toBe('-')
  expect(container.textContent).not.toContain('시세 조회 실패')
})

it('선택한 물품과 공개되지 않은 중간재에 필요한 거래 가능 시세만 요청한다', async () => {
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
  await waitFor('전문직업 계산기')
  await click('연금술사')
  await waitFor('Lv. 3')
  expect(requests).toEqual([])

  await click('달빛 물약')
  await vi.waitFor(() => expect(metric('제작 비용')).toBe('455골드'))
  expect(requests).toEqual([['cube', 'flower', 'mixture', 'potion']])
  expect(details('달빛 물약')?.textContent).toContain('달빛 가루')
  expect(materialSource('맑은 용액')).toBe('NPC')
})

async function openPotion() {
  await render(potionPath)
  await vi.waitFor(() => expect(field('달빛 물약 단가').value).not.toBe(''))
}

function selectedMethod() {
  return container.querySelector('[aria-label="달빛 가루 조달 방식"] [aria-pressed="true"]')
    ?.textContent
}

it('중간재 조달 방식을 바꿀 때마다 저장하고 다시 마운트하면 선택과 원가를 복원한다', async () => {
  await openPotion()
  await click('직작')
  expect(localStorage.getItem(craftOverridesKey)).toBe('{"mixture":"craft"}')

  await act(async () => root.unmount())
  root = createRoot(container)
  await openPotion()
  expect(selectedMethod()).toBe('직작')
  expect(metric('제작 비용')).toBe('305골드')

  await click('구매')
  expect(localStorage.getItem(craftOverridesKey)).toBe('{"mixture":"buy"}')
  await act(async () => root.unmount())
  root = createRoot(container)
  await openPotion()
  expect(selectedMethod()).toBe('구매')
  expect(metric('제작 비용')).toBe('455골드')
})

it('저장값에 잘못된 항목이 섞여 있어도 같은 중간재를 쓰는 제작법은 유효한 선택을 공유한다', async () => {
  localStorage.setItem(craftOverridesKey, '{"mixture":"craft","flower":"auto"}')
  await openPotion()
  expect(selectedMethod()).toBe('직작')

  await act(async () => root.unmount())
  root = createRoot(container)
  await render(dollPath)
  await waitFor('제작 횟수')
  expect(selectedMethod()).toBe('직작')
  await click('구매')
  expect(localStorage.getItem(craftOverridesKey)).toBe('{"mixture":"buy"}')
})

it.each(['{', '{"mixture":"auto"}'])(
  '저장값 %s에서 조달 방식을 읽을 수 없으면 구매로 시작한다',
  async (value) => {
    localStorage.setItem(craftOverridesKey, value)
    await openPotion()
    expect(selectedMethod()).toBe('구매')
    expect(metric('제작 비용')).toBe('455골드')
  }
)

it('저장소 접근이 차단돼도 구매로 시작하고 직작으로 바꿀 수 있다', async () => {
  const storage = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new Error('저장소 접근 차단')
  })

  try {
    await openPotion()
    expect(selectedMethod()).toBe('구매')
    await click('직작')
    expect(selectedMethod()).toBe('직작')
    expect(metric('제작 비용')).toBe('305골드')
  } finally {
    storage.mockRestore()
  }
})

it('큐브 조각은 저장된 직작 대신 구매가를 쓰고 전이공간의 빛나는 용액 아이콘을 표시한다', async () => {
  const items = {
    ...catalog.items,
    mixture: { ...catalog.items.mixture, name: '적색 큐브 조각' },
    solvent: { ...catalog.items.solvent, name: '전이공간의 빛나는 용액', neopleItemId: null }
  }
  server.use(http.get(catalogUrl, () => HttpResponse.json({ ...catalog, items })))
  localStorage.setItem(craftOverridesKey, JSON.stringify({ mixture: 'craft' }))

  await openPotion()

  expect(field('적색 큐브 조각 단가').value).toBe('150')
  expect(container.querySelector('[aria-label="적색 큐브 조각 조달 방식"]')).toBeNull()
  expect(metric('제작 비용')).toBe('455골드')
  const solvent = field('전이공간의 빛나는 용액 단가').closest('li')
  expect(solvent?.querySelector('img')?.getAttribute('src')).toBe(
    '/icons/professions/shining-solution.png'
  )
})

it('중간재는 구매로 시작하고 직작을 고르면 하위 재료와 직작 원가를 표시한다', async () => {
  await openPotion()
  const group = container.querySelector('[aria-label="달빛 가루 조달 방식"]')
  const material = group?.closest('li')
  const methods = Array.from(
    group?.querySelectorAll('button') ?? [],
    (button) => button.textContent
  )

  expect(methods).toEqual(['구매', '직작'])
  expect(group?.querySelector('[aria-pressed="true"]')?.textContent).toBe('구매')
  expect(materialSource('달빛 가루')).toBeUndefined()
  expect(material?.textContent).not.toContain('150골드')
  expect(field('달빛 가루 단가').value).toBe('150')
  expect(material?.textContent).toContain('450골드')
  expect(material?.querySelector('li')).toBeNull()
  expect(metric('제작 비용')).toBe('455골드')

  await click('직작')
  expect(materialSource('달빛 가루')).toBeUndefined()
  expect(material?.querySelector('li')?.textContent).toContain('달빛 꽃잎')
  expect(metric('제작 비용')).toBe('305골드')

  await click('구매')
  expect(material?.querySelector('li')).toBeNull()
  expect(metric('제작 비용')).toBe('455골드')
})

it('다른 직업의 공개 중간재를 선택하면 해당 직업의 제작법을 열고 조회를 기록한다', async () => {
  vi.setSystemTime(new Date('2026-01-05T00:00:00Z'))
  const views = vi.fn()
  server.use(
    http.get(visibleUrl, () =>
      HttpResponse.json({ recipeKeys: [...recipeKeys, mixture.recipeKey] })
    ),
    http.post(recipeViewsUrl, async ({ request }) => {
      views(await request.json())

      return new HttpResponse(null, { status: 204 })
    })
  )
  await render(dollPath)
  await waitForRecipe('달빛 가루 (연금술사 제작법으로 이동)')
  await click('달빛 가루 (연금술사 제작법으로 이동)')

  await vi.waitFor(() => expect(currentRoute()).toBe(alchemistPath + '?recipe=mix'))
  expect(details('달빛 가루')).not.toBeNull()
  expect(details('작은 인형')).toBeNull()
  await vi.waitFor(() => expect(views).toHaveBeenCalledExactlyOnceWith({ recipeKey: 'mix' }))
})

it('같은 재료의 변환과 일반 제작이 모두 공개되면 일반 제작 상세를 연다', async () => {
  const conversion = { ...crystal, name: '달빛 가루 변환', output: mixture.output }
  const bundle = { ...catalog, recipes: [conversion, mixture, potion] }
  server.use(
    http.get(catalogUrl, () => HttpResponse.json(bundle)),
    http.get(visibleUrl, () =>
      HttpResponse.json({ recipeKeys: [...recipeKeys, mixture.recipeKey] })
    )
  )
  await openPotion()
  await click('달빛 가루 (연금술사 제작법으로 이동)')

  await vi.waitFor(() => expect(currentRoute()).toBe(alchemistPath + '?recipe=mix'))
  expect(details('달빛 가루')).not.toBeNull()
  expect(details('달빛 가루 변환')).toBeNull()
})

it('직작을 선택하면 하위 재료의 공개 변환 제작법으로 이동할 수 있다', async () => {
  const intermediate = { ...mixture, materials: [{ itemKey: 'crystal', quantity: 1 }] }
  const bundle = { ...catalog, recipes: [potion, intermediate, crystal] }
  server.use(http.get(catalogUrl, () => HttpResponse.json(bundle)))
  await openPotion()
  await click('직작')
  await click('푸른 결정 (연금술사 제작법으로 이동)')

  await vi.waitFor(() => expect(currentRoute()).toBe(conversionPath))
  expect(details(conversionName)).not.toBeNull()
  expect(details('달빛 물약')).toBeNull()
})

it('제작법이 숨겨진 재료와 제작법이 없는 재료는 이름만 표시한다', async () => {
  await openPotion()
  await click('직작')
  const names = Array.from(
    container.querySelectorAll('li strong'),
    (element) => element.textContent
  )

  expect(names).toContain('달빛 가루')
  expect(names).toContain('달빛 꽃잎')
  expect(container.querySelector('li button[aria-label*="제작법으로 이동"]')).toBeNull()
})

it('상세 목록은 인기 순위와 관계없이 레벨순으로 묶고 검색 결과가 없는 레벨은 숨긴다', async () => {
  server.use(
    http.get(visibleUrl, () => HttpResponse.json({ recipeKeys, popularRecipeKeys: ['potion'] }))
  )
  await openPotion()
  const list = container.querySelector('aside')!
  const titles = () => Array.from(list.querySelectorAll('h2'), (heading) => heading.textContent)

  expect(titles()).toEqual(['Lv. 1', 'Lv. 3'])
  expect(recipeNames(list)).toEqual([conversionName, '달빛 물약'])
  expect(control('달빛 물약', list).getAttribute('aria-pressed')).toBe('true')
  await fill(searchField, '변환')
  expect(titles()).toEqual(['Lv. 1'])
  expect(recipeNames(list)).toEqual([conversionName])
  await fill(searchField, '')
  expect(titles()).toEqual(['Lv. 1', 'Lv. 3'])
})

it('상세에서 다른 물품 찾기를 열어 같은 직업의 레벨 목록에서 다음 물품을 고른다', async () => {
  await openPotion()
  await click('다른 물품 찾기')
  await waitFor('Lv. 3')
  expect(currentRoute()).toBe(alchemistPath)
  expect(levelRegion()).not.toBeNull()
  await click(conversionName, levelRegion()!)

  await vi.waitFor(() => expect(currentRoute()).toBe(conversionPath))
  expect(details(conversionName)).not.toBeNull()
  expect(details('달빛 물약')).toBeNull()
})

it('한도 초과분과 단가를 반영하고 단가를 지우면 교환가로 돌아간다', async () => {
  await render(conversionPath)
  await vi.waitFor(() => expect(metric('제작 비용')).toBe('100골드'))
  await click('아벨로 교환')
  await fill('제작 횟수', '60')
  expect(materialSource('달빛 꽃잎')).toBe('아벨로')
  expect(container.textContent).toContain('일일 한도 초과 20개')
  expect(metric('제작 비용')).toBe('3,000골드')
  expect(container.textContent).toContain('교환 100개 × 20골드')
  expect(container.textContent).not.toMatch(invalidGoldUnit)
  await fill('달빛 꽃잎 단가', '80')
  expect(materialSource('달빛 꽃잎')).toBe('직접 입력')
  expect(metric('제작 비용')).toBe('9,600골드')
  await fill('달빛 꽃잎 단가', '')
  expect(metric('제작 비용')).toBe('3,000골드')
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
  await render(enchanterPath)
  await waitFor('Lv. 1')

  expect(container.querySelector('[aria-label="카테고리"]')).toBeNull()
  const names = recipeNames(levelRegion()!)
  expect(names).toHaveLength(PROFESSION_CARD_GRADES.length)
  const expected = recipes.map((recipe) => recipe.name)
  expect(names).toEqual(expect.arrayContaining(expected))
})

it('마법부여가 전용 장비는 기본 재료만 줄이며 카드와 보주 단가를 반영한다', async () => {
  await render(scrollPath)
  await vi.waitFor(() => expect(metric('보주 추가 재료')).toBe('200골드'))
  expect(metric('보주 제작 비용')).toBe('-')
  expect(metric('직접 부여')).toBe('-')
  expect(metric('판매 순수익')).toBe('-')
  await fill('몬스터 카드 단가', '100')
  await fill('보주 판매가', '1500')
  expect(metric('직접 부여')).toBe('850골드')
  await click('전용 장비')
  expect(metric('직접 부여')).toBe('800골드')
  expect(metric('보주 추가 재료')).toBe('200골드')
  expect(field('보주 판매가').value).toBe('1,500')
  expect(metric('보주 제작 비용')).toBe('1,000골드')
  const sale = control('판매 수수료 3% 차감')
  expect(sale.getAttribute('aria-expanded')).toBe('false')
  await click('판매 수수료 3% 차감')
  expect(sale.getAttribute('aria-expanded')).toBe('true')
  expect(metric('순판매가')).toBe('1,455골드')
  expect(metric('판매 순수익')).toBe('455골드')
  await click('제작 횟수 늘리기')
  expect(metric('보주 제작 비용')).toBe('2,000골드')
  expect(metric('판매 순수익')).toBe('910골드')
  await click('제작 횟수 줄이기')
  expect(metric('판매 순수익')).toBe('455골드')
  await click('시세로 초기화')
  expect(field('몬스터 카드 단가').value).toBe('')
  expect(field('보주 판매가').value).toBe('')
})

it('주문서도 공개 목록에 없으면 노출하지 않고 시세를 요청하지 않는다', async () => {
  const request = vi.fn()
  server.use(
    http.get(visibleUrl, () => HttpResponse.json({ recipeKeys: [] })),
    http.post(pricesUrl, request)
  )
  await render(scrollPath)
  await waitFor('등록된 제작법이 없습니다.')

  expect(details('레어 주문서')).toBeNull()
  expect(request).not.toHaveBeenCalled()
})

it.each([catalogUrl, visibleUrl])('%s 형식이 잘못되면 오류를 표시한다', async (url) => {
  server.use(http.get(url, () => HttpResponse.json({})))
  await render()
  await waitFor('제작법을 받지 못했습니다.')
  expect(levelRegion()).toBeNull()
})

it('시세 요청 실패 후 재조회해 경매장 가격과 매물 없음을 구분한다', async () => {
  vi.setSystemTime(new Date('2026-01-01T03:25:00Z'))
  server.use(http.post(pricesUrl, () => new HttpResponse(null, { status: 503 }), { once: true }))
  await render(conversionPath)
  await waitFor('시세 조회 실패')
  const detail = details(conversionName)
  expect(detail?.querySelector('time')).toBeNull()
  expect(detail?.querySelector('li')?.textContent).toContain('조회 실패')
  expect(metric('비용 비교')).toBe('-')
  await click('다시 조회')
  await vi.waitFor(() => expect(metric('제작 비용')).toBe('100골드'))
  expect(container.textContent).not.toContain('시세 조회 실패')
  expect(detail?.textContent).not.toContain('조회 실패')
  expect(metric('경매장 구매비')).toBe('-')
  const price = field('푸른 결정 단가')

  expect(price.value).toBe('')
  expect(price.labels?.[0].textContent).toBe('단가')
  const time = container.querySelector<HTMLTimeElement>('section time')
  expect(time?.parentElement?.textContent).toBe('시세 기준 25분 전')
  expect(time?.dateTime).toBe('2026-01-01T03:00:00Z')
})

it('거래할 수 없는 완제품의 경매장가는 비워 두고 제작 횟수에 따라 제작 비용을 계산한다', async () => {
  const items = { ...catalog.items, crystal: { ...catalog.items.crystal, tradeable: false } }
  server.use(http.get(catalogUrl, () => HttpResponse.json({ ...catalog, items })))
  await render(conversionPath)
  await vi.waitFor(() => expect(metric('제작 비용')).toBe('100골드'))
  expect(metric('경매장 구매비')).toBe('-')
  await fill('제작 횟수', '3')
  expect(metric('제작 비용')).toBe('300골드')
})

it('제작 횟수만 입력하고 전용 장비를 적용하면 개당 기대 원가가 낮아진다', async () => {
  await render(conversionPath)
  await vi.waitFor(() => expect(metric('제작 비용')).toBe('100골드'))
  expect(container.querySelector('[aria-label="목표 기준"]')).toBeNull()
  expect(container.textContent).not.toContain('목표 수량')
  expect(field('제작 횟수').value).toBe('1')
  await fill('제작 횟수', '20')
  expect(metric('개당 기대 원가')).toBe('100골드')
  expect(metric('제작 비용')).toBe('2,000골드')
  await click('전용 장비')
  expect(metric('개당 기대 원가')).toBe('95골드')
  expect(metric('제작 비용')).toBe('2,000골드')
})

it('시세가 도착하기 전에 다른 물품을 열어도 요청 중인 재료 시세를 다시 요청하지 않는다', async () => {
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
  try {
    await render(potionPath)
    await vi.waitFor(() => expect(requests).toHaveLength(1))
    await click('다른 물품 찾기')
    await waitForRecipe(conversionName)
    await click(conversionName)
    await vi.waitFor(() => expect(requests).toHaveLength(2))
    expect(requests[1]).toEqual(['crystal'])
  } finally {
    await act(async () => pending.resolve())
  }

  await vi.waitFor(() => expect(metric('제작 비용')).toBe('100골드'))
  expect(details('달빛 물약')).toBeNull()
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
  await render(conversionPath)
  await vi.waitFor(() => {
    expect(requests).toHaveLength(2)
    expect(container.textContent).not.toContain('시세 조회 중')
  })
  const requested = requests.flat()
  expect(requests.every((batch) => batch.length <= 200)).toBe(true)
  expect(requested).toHaveLength(201)
  expect(new Set(requested).size).toBe(201)
  expect(requested).toContain('ingredient-198')
  expect(requested).not.toContain('unknown')
  expect(container.textContent).not.toContain('조회 중')
  expect(container.textContent).toContain('시세 미확인')
})

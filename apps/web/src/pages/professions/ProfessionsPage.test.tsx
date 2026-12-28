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
  visibleUrl,
  pricesUrl,
  professionHandlers
} from '#entities/profession/api/professions.handlers'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { ProfessionsPage } from './ProfessionsPage'

const invalidGoldUnit = /골드\s*골드|\d\s+골드/
const recommendationText = /절약|동일 가격|시세 확인 필요/
const craftOverridesKey = 'dfragon:professions:craft-overrides:v1'
const favoritesKey = 'dfragon:professions:favorites:v1'
const conversionName = '달빛 꽃잎 → 푸른 결정 변환'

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
  vi.restoreAllMocks()
  vi.useRealTimers()
  container.remove()
  localStorage.removeItem(favoritesKey)
  localStorage.removeItem(craftOverridesKey)
})

async function render() {
  await act(async () =>
    root.render(
      <TestQueryClient>
        <ProfessionsPage />
      </TestQueryClient>
    )
  )
}

function waitFor(text: string) {
  return vi.waitFor(() => expect(container.textContent).toContain(text))
}

function control(name: string, scope: ParentNode = container) {
  const target = [...scope.querySelectorAll<HTMLElement>('button,label,summary')].find(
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

function levelButton(level: number) {
  const button = [...container.querySelectorAll('h2 button')].find(
    (button) => button.querySelector('span')?.textContent === 'Lv. ' + level
  )

  if (!(button instanceof HTMLButtonElement)) {
    throw new Error('Lv. ' + level)
  }

  return button
}

async function toggleLevel(level: number) {
  await waitFor('Lv. ' + level)
  await act(async () => levelButton(level).click())
}

function levelRecipes(level: number) {
  return container.querySelector(`[role="list"][aria-label="Lv. ${level} 제작법"]`)
}

function recipeNames(scope: ParentNode) {
  return [...scope.querySelectorAll('button[aria-pressed][aria-label]')]
    .map((button) => button.getAttribute('aria-label') ?? '')
    .filter((name) => !name.includes('즐겨찾기'))
}

function levelRecipeNames(level: number) {
  return recipeNames(levelRecipes(level)!)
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

function details(name: string, scope: ParentNode = container) {
  return scope.querySelector(`section[aria-label="${name} 상세"]`)
}

function mobileDialog() {
  return document.querySelector<HTMLElement>('[role="dialog"]')
}

function useMobileViewport() {
  const matchMedia = window.matchMedia.bind(window)
  vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
    Object.assign(matchMedia(query), { matches: query === '(width < 768px)' })
  )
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

function metricValue(label: string, scope: ParentNode = container) {
  const term = [...scope.querySelectorAll('dt')].find((element) => element.textContent === label)

  return term?.nextElementSibling
}

function metric(label: string) {
  return metricValue(label)?.textContent
}

function materialSource(name: string) {
  const input = container.querySelector('input[aria-label="' + name + ' 단가"]')

  return input?.closest('li')?.querySelector('.status-chip')?.textContent
}

it('전문직업 탭에 육성 가이드 링크를 표시하지 않는다', async () => {
  await render()
  await waitFor('연금술사')
  expect(container.querySelector('a[href="/blog/professions-leveling"]')).toBeNull()
  expect(container.textContent).not.toContain('육성 가이드')
})

it('공개 제작법이 있는 레벨만 오름차순으로 펼치고 개별적으로 닫고 다시 연다', async () => {
  await render()
  await waitFor('Lv. 3')
  const buttons = container.querySelectorAll('h2 button')
  expect([...buttons]).toEqual([levelButton(1), levelButton(3)])
  for (const button of buttons) {
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(button.textContent).toContain('1개')
  }
  expect(favoritesRegion()).toBeNull()
  expect(levelRecipeNames(1)).toEqual([conversionName])
  expect(levelRecipeNames(3)).toEqual(['달빛 물약'])
  expect(control(conversionName).getAttribute('aria-pressed')).toBe('true')
  expect(details('푸른 결정 변환')).not.toBeNull()
  await toggleLevel(1)
  expect(levelButton(1).getAttribute('aria-expanded')).toBe('false')
  expect(levelRecipes(1)).toBeNull()
  expect(levelRecipes(3)).not.toBeNull()
  await toggleLevel(1)
  expect(levelButton(1).getAttribute('aria-expanded')).toBe('true')
  expect(levelRecipeNames(1)).toEqual([conversionName])
})

it('즐겨찾기를 목록 위에 표시하고 다시 마운트해도 복원하며 마지막 항목을 해제하면 영역을 없앤다', async () => {
  await render()
  await waitForRecipe('달빛 물약')
  const favorite = control('달빛 물약 즐겨찾기 추가', levelRecipes(3)!)
  expect(favorite?.getAttribute('aria-label')).toBe('달빛 물약 즐겨찾기 추가')
  expect(favorite?.getAttribute('aria-pressed')).toBe('false')
  expect(favorite?.querySelector('svg')?.getAttribute('fill')).toBe('none')
  await click('달빛 물약 즐겨찾기 추가')
  expect(localStorage.getItem(favoritesKey)).toBe('["potion"]')
  expect(favoriteRecipeNames()).toEqual(['달빛 물약'])
  expect(container.querySelector('h2 button')?.textContent).toContain('즐겨찾기')
  const selected = container.querySelectorAll(
    'button[aria-label="달빛 물약 즐겨찾기 해제"][aria-pressed="true"]'
  )

  expect(selected).toHaveLength(2)

  for (const button of selected) {
    expect(button.querySelector('svg')?.getAttribute('fill')).toBe('currentColor')
  }

  await act(async () => root.unmount())
  root = createRoot(container)
  await render()
  await waitForRecipe('달빛 물약')
  expect(levelButton(3).getAttribute('aria-expanded')).toBe('true')
  expect(favoriteRecipeNames()).toEqual(['달빛 물약'])
  await click('달빛 물약 즐겨찾기 해제')
  expect(favoritesRegion()).toBeNull()
  expect(localStorage.getItem(favoritesKey)).toBe('[]')
})

it('즐겨찾기에서 해제하면 다른 즐겨찾기 버튼으로, 마지막이면 검색창으로 포커스를 옮긴다', async () => {
  localStorage.setItem(favoritesKey, '["potion","doll"]')
  await render()
  await waitForRecipe('달빛 물약')
  const remove = '달빛 물약 즐겨찾기 해제'
  container.querySelector<HTMLButtonElement>('button[aria-label="' + remove + '"]')?.focus()
  await click(remove)
  expect(document.activeElement?.getAttribute('aria-label')).toBe('작은 인형 즐겨찾기 해제')
  await click('작은 인형 즐겨찾기 해제')
  expect(document.activeElement?.getAttribute('aria-label')).toBe('이름 검색')
})

it('저장소를 읽거나 쓸 수 없어도 현재 화면에서 즐겨찾기를 추가하고 해제한다', async () => {
  function blocked(): never {
    throw new Error('저장소 접근 차단')
  }

  const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)

  try {
    await render()
    await waitForRecipe('달빛 물약')
    await click('달빛 물약 즐겨찾기 추가')
    expect(favoriteRecipeNames()).toEqual(['달빛 물약'])
    await click('달빛 물약 즐겨찾기 해제')
    expect(favoritesRegion()).toBeNull()
  } finally {
    read.mockRestore()
    write.mockRestore()
  }
})

it('이름 검색 중에도 다른 직업의 공개 즐겨찾기를 유지하고 시세를 조회한다', async () => {
  localStorage.setItem(favoritesKey, JSON.stringify(['doll', 'mix', 'potion']))
  await render()
  await waitForRecipe('작은 인형')
  const favorites = favoritesRegion()!
  expect(recipeNames(favorites)).toEqual(['달빛 물약', '작은 인형'])
  await fill('이름 검색', '변환')
  expect(levelRecipes(3)).toBeNull()
  expect(recipeNames(favorites)).toEqual(['달빛 물약', '작은 인형'])
  await fill('이름 검색', '')
  expect(levelRecipeNames(1)).toEqual([conversionName])
  expect(levelRecipeNames(3)).toEqual(['달빛 물약'])
  expect(container.querySelector('select[aria-label="레벨"]')).toBeNull()
  expect(container.textContent).not.toContain('전체 레벨')
  await click('마법부여가')
  expect(favoriteRecipeNames()).toEqual(['달빛 물약', '작은 인형'])
  await click('작은 인형', favoritesRegion()!)
  await vi.waitFor(() => expect(metric('경매장가')).toBe('90골드'))
})

it('즐겨찾기와 레벨 아이콘이 장비, 교환, 단가와 상세를 공유한다', async () => {
  localStorage.setItem(favoritesKey, '["crystal"]')
  await render()
  await vi.waitFor(() => expect(metric('제작 비용')).toBe('100골드'))
  await click(conversionName, favoritesRegion()!)
  expect(container.querySelectorAll('section[aria-label="푸른 결정 변환 상세"]')).toHaveLength(1)
  const favoriteIcon = control(conversionName, favoritesRegion()!)
  expect(favoriteIcon.getAttribute('aria-pressed')).toBe('true')
  await click('아벨로 교환')
  expect(metric('제작 비용')).toBe('40골드')
  await click('전용 장비')
  expect(metric('개당 기대 원가')).toBe('38골드')
  await fill('달빛 꽃잎 단가', '60')
  await click(conversionName, levelRecipes(1)!)
  const levelIcon = control(conversionName, levelRecipes(1)!)
  expect(levelIcon.getAttribute('aria-pressed')).toBe('true')
  expect(field('달빛 꽃잎 단가').value).toBe('60')
  expect(metric('제작 비용')).toBe('120골드')
  await fill('푸른 결정 단가', '0')
  await click('판매 수익')
  expect(metric('수수료 3% 차감 후')).toBe('0골드')
  expect(metric('순수익')).toBe('-120골드')
})

it.each(['{', '{}', '[null]', '["mix"]'])(
  '저장값 %s에 표시할 즐겨찾기가 없으면 영역을 만들지 않는다',
  async (value) => {
    localStorage.setItem(favoritesKey, value)
    await render()
    await waitFor('Lv. 3')
    expect(container.querySelector('section[aria-label="즐겨찾기"]')).toBeNull()
  }
)

it('아이콘에는 가격을 표시하지 않고 제작 비용, 경매장가, 판매 수익에는 골드 단위를 한 번씩 붙인다', async () => {
  const potionPrice = quote(861)
  server.use(
    http.post(pricesUrl, () => HttpResponse.json({ prices: { ...prices, potion: potionPrice } }))
  )
  await render()
  await waitForRecipe('달빛 물약')
  expect(levelRecipes(3)?.textContent).not.toContain('골드')
  await click('달빛 물약')
  const detail = details('달빛 물약')
  await vi.waitFor(() => expect(metric('경매장가')).toBe('861골드'))
  expect(metric('제작 비용')).toBe('455골드')
  expect(detail?.querySelector('details')?.open).toBe(false)
  await click('판매 수익')
  expect(detail?.querySelector('details')?.open).toBe(true)
  const price = field('달빛 물약 단가')
  expect(price.labels?.[0].textContent).toBe('단가')
  expect(price.value).toBe('861')
  expect(field('맑은 용액 단가').value).toBe('5')
  expect(materialSource('맑은 용액')).toBe('NPC')
  expect(metric('순수익')).toBe('380골드')
  await fill('달빛 물약 단가', '900')
  expect(detail?.textContent).toContain('완제품 최저가')
  expect(detail?.textContent).not.toContain('861골드')
  expect(metric('순수익')).toBe('418골드')
  expect(container.textContent).not.toMatch(invalidGoldUnit)
})

it.each([
  [401, 'text-fg', 'text-signal'],
  [2921, 'text-fg', 'text-fg'],
  [3000, 'text-fg-success', 'text-fg']
] as const)(
  '경매장가가 %i골드일 때 제작 비용과 경매장가를 표시하고 더 낮은 값을 강조한다',
  async (purchase, craftColor, auctionColor) => {
    server.use(
      http.post(pricesUrl, () => {
        const mixture = quote(972)
        const potion = quote(purchase)

        return HttpResponse.json({ prices: { ...prices, mixture, potion } })
      })
    )
    await openPotion()

    expect(metric('제작 비용')).toBe('2,921골드')
    expect(metric('경매장가')).toBe(purchase.toLocaleString('ko-KR') + '골드')
    expect(metricValue('제작 비용')?.classList.contains(craftColor)).toBe(true)
    expect(metricValue('경매장가')?.classList.contains(auctionColor)).toBe(true)
    expect(details('달빛 물약')?.textContent).not.toMatch(recommendationText)
  }
)

it('전용 장비의 기대 생산량을 반영해 제작 비용과 경매장가가 같아지면 강조 색상을 해제한다', async () => {
  const mixture = quote(100)
  const potion = quote(290)
  const quotes = { ...prices, mixture, potion }

  server.use(http.post(pricesUrl, () => HttpResponse.json({ prices: quotes })))
  await openPotion()
  expect(metric('제작 비용')).toBe('305골드')
  expect(metric('경매장가')).toBe('290골드')
  expect(metricValue('경매장가')?.classList.contains('text-signal')).toBe(true)
  await click('전용 장비')
  expect(metric('제작 비용')).toBe('305골드')
  expect(metric('경매장가')).toBe('305골드')
  expect(metricValue('경매장가')?.classList.contains('text-signal')).toBe(false)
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
  expect(metric('경매장가')).toBe('1만 20골드')
})

it('제작법 아이콘에 키보드 포커스를 두면 제작 비용과 경매장가를 확인하고 기존 선택을 유지한다', async () => {
  await render()
  await vi.waitFor(() => expect(metric('제작 비용')).toBe('100골드'))
  const conversion = await waitForRecipe(conversionName)
  const potion = control('달빛 물약')

  expect(conversion.getAttribute('aria-pressed')).toBe('true')
  expect(potion.getAttribute('aria-pressed')).toBe('false')
  expect(document.querySelector('[role="tooltip"]')).toBeNull()
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    potion.focus()
  })

  await vi.waitFor(() => expect(document.querySelector('[role="tooltip"]')).not.toBeNull())
  const tooltip = document.querySelector<HTMLElement>('[role="tooltip"]')!

  expect(tooltip.parentElement?.style.pointerEvents).toBe('none')
  expect(tooltip.textContent).toContain('달빛 물약')
  expect(tooltip.textContent).toContain('1회 기준')
  expect(metricValue('제작 비용', tooltip)?.textContent).toBe('455골드')
  expect(metricValue('경매장가', tooltip)?.textContent).toBe('501골드')
  expect(tooltip.textContent).not.toMatch(recommendationText)
  expect(tooltip.id).toBeTruthy()
  expect(potion.getAttribute('aria-describedby')).toBe(tooltip.id)
  expect(details('푸른 결정 변환')).not.toBeNull()

  await act(async () => field('이름 검색').focus())
  await vi.waitFor(() => expect(document.querySelector('[role="tooltip"]')).toBeNull())
  expect(potion.hasAttribute('aria-describedby')).toBe(false)

  await act(async () => potion.focus())
  await vi.waitFor(() => expect(document.querySelector('[role="tooltip"]')).not.toBeNull())
  await act(async () => {
    potion.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  })

  await vi.waitFor(() => expect(document.querySelector('[role="tooltip"]')).toBeNull())
  expect(document.activeElement).toBe(potion)
  expect(potion.hasAttribute('aria-describedby')).toBe(false)
  await click('달빛 물약')
  expect(conversion.getAttribute('aria-pressed')).toBe('false')
  expect(potion.getAttribute('aria-pressed')).toBe('true')
  expect(details('달빛 물약')).not.toBeNull()
})

it('같은 완제품의 변환 아이콘은 원재료 이름과 이미지가 다르고 이미지 없는 완제품은 이름을 표시한다', async () => {
  const cubeItemId = 'b'.repeat(32)
  const items = {
    ...catalog.items,
    flower: { ...catalog.items.flower, hasOfficialIcon: true },
    cube: { ...catalog.items.cube, neopleItemId: cubeItemId, hasOfficialIcon: true }
  }

  const otherConversion = {
    ...crystal,
    recipeKey: 'cube-conversion',
    materials: [{ itemKey: 'cube', quantity: 2 }]
  }

  server.use(
    http.get(catalogUrl, () =>
      HttpResponse.json({ ...catalog, items, recipes: [crystal, otherConversion] })
    ),
    http.get(visibleUrl, () =>
      HttpResponse.json({ recipeKeys: [crystal.recipeKey, otherConversion.recipeKey] })
    )
  )
  await render()
  const flowerConversion = await waitForRecipe(conversionName)
  const cubeConversion = control('무색 조각 → 푸른 결정 변환')

  expect(flowerConversion.textContent).toContain('푸른 결정')
  expect(cubeConversion.textContent).toContain('푸른 결정')
  const flowerIcons = Array.from(flowerConversion.querySelectorAll('img'), (icon) => icon.src)
  expect(flowerIcons).toEqual([
    'https://img-api.neople.co.kr/df/items/' + items.flower.neopleItemId
  ])
  const cubeIcons = Array.from(cubeConversion.querySelectorAll('img'), (icon) => icon.src)
  expect(cubeIcons).toEqual(['https://img-api.neople.co.kr/df/items/' + items.cube.neopleItemId])
  await click('무색 조각 → 푸른 결정 변환')
  expect(cubeConversion.getAttribute('aria-pressed')).toBe('true')
  expect(flowerConversion.getAttribute('aria-pressed')).toBe('false')
  await vi.waitFor(() => expect(metric('제작 비용')).toBe('20골드'))
})

it('NPC 가격이 더 낮아도 단가 입력칸에 경매장 시세를 먼저 표시한다', async () => {
  const items = { ...catalog.items, flower: { ...catalog.items.flower, npcGoldPrice: 20 } }

  server.use(http.get(catalogUrl, () => HttpResponse.json({ ...catalog, items })))
  await render()
  await vi.waitFor(() => expect(field('달빛 꽃잎 단가').value).not.toBe(''))

  expect(field('달빛 꽃잎 단가').value).toBe('50')
  expect(materialSource('달빛 꽃잎')).toBe('NPC')
  expect(metric('제작 비용')).toBe('40골드')
})

it('단가를 지우면 빈칸을 유지하고 포커스가 빠지면 시세를 복원한다', async () => {
  const flower = quote(1200)
  const quotes = { ...prices, flower }
  server.use(http.post(pricesUrl, () => HttpResponse.json({ prices: quotes })))
  await render()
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
  await render()
  await vi.waitFor(() => expect(field('달빛 꽃잎 단가').value).not.toBe(''))
  const price = field('달빛 꽃잎 단가')
  price.focus()
  expect(price.value).toBe('50')
  await fill('달빛 꽃잎 단가', '')
  expect(price.value).toBe('')
  expect(price.hasAttribute('placeholder')).toBe(false)
  expect(price.labels?.[0].textContent).toBe('단가')
  await act(() => {
    price.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  })
  expect(price.value).toBe('50')
})

it('수량에 천 단위 쉼표를 붙이고 최소값과 안전한 정수 범위를 벗어난 입력은 무시한다', async () => {
  await render()
  await waitForRecipe(conversionName)
  await click(conversionName)
  await fill('제작 횟수', '1000')
  expect(field('제작 횟수').value).toBe('1,000')
  const material = field('달빛 꽃잎 단가').closest('li')
  expect(material?.textContent).toContain('× 2,000')
  for (const value of ['0', '1,2a3', '9,007,199,254,740,992']) {
    await fill('제작 횟수', value)
    expect(field('제작 횟수').value).toBe('1,000')
  }
})

it.each([
  ['연금술사', '달빛 물약', ['제작 횟수', '달빛 물약 단가']],
  ['마법부여가', '레어 주문서', ['제작 횟수', '몬스터 카드 단가', '보주 판매가']]
] as const)('%s 상세에서 제작 횟수 다음에 단가를 입력한다', async (profession, name, labels) => {
  await render()
  await waitFor('Lv. 3')
  await click(profession)
  await click(name)
  const inputs = details(name)?.querySelectorAll('input') ?? []
  expect(
    [...inputs].slice(0, labels.length).map((input) => input.getAttribute('aria-label'))
  ).toEqual(labels)
})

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
  await render()
  await waitForRecipe('달빛 물약')
  await click('달빛 물약')
  await vi.waitFor(() => expect(metric('경매장가')).toBe('501골드'))
  const detail = container.querySelector('section[aria-label="달빛 물약 상세"]')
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

it('완제품 매물이 없으면 경매장가를 비워 두고 제작 비용을 계산한다', async () => {
  await render()
  await vi.waitFor(() => expect(metric('제작 비용')).toBe('100골드'))
  expect(metric('경매장가')).toBe('-')
  expect(details('푸른 결정 변환')?.textContent).not.toMatch(recommendationText)
  expect(container.textContent).not.toContain('시세 조회 실패')
})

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
  await vi.waitFor(() => expect(metric('제작 비용')).toBe('100골드'))
  expect(requests).toEqual([['crystal', 'cube', 'flower', 'mixture', 'potion']])
  expect(container.textContent).not.toContain('달빛 가루')
  await click('달빛 물약')
  expect(container.textContent).toContain('달빛 가루')
  expect(metric('제작 비용')).toBe('455골드')
  expect(container.textContent).toContain('NPC 5골드')
  expect(container.textContent).not.toMatch(invalidGoldUnit)
  await click('인형사')
  await waitFor('일부 시세 조회 실패')
  await click('마법부여가')
  await vi.waitFor(() => expect(metric('보주 제작')).toBe('950골드'))
  await click('연금술사')
  await waitForRecipe('달빛 물약')
  expect(requests.slice(1)).toEqual([['doll', 'thread'], ['dust']])
})

async function openPotion() {
  await render()
  await waitForRecipe('달빛 물약')
  await click('달빛 물약')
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

  await click('인형사')
  await click('작은 인형')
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

it('PC에서 재료를 누르면 다른 직업 탭에서 검색을 초기화하고 상세를 바꾼다', async () => {
  server.use(
    http.get(visibleUrl, () =>
      HttpResponse.json({ recipeKeys: [...recipeKeys, mixture.recipeKey] })
    )
  )
  await render()
  await waitFor('Lv. 3')
  await click('인형사')
  await fill('이름 검색', '인형')
  await click('작은 인형')
  const link = container.querySelector('button[aria-label="달빛 가루 (연금술사 제작법으로 이동)"]')
  expect(link?.textContent).toBe('달빛 가루')
  expect(link?.querySelector('svg')).toBeNull()
  await click('달빛 가루 (연금술사 제작법으로 이동)')

  expect(container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe(
    '연금술사'
  )
  expect(container.querySelector<HTMLInputElement>('input[type="search"]')?.value).toBe('')
  expect(container.querySelector('section[aria-label="달빛 가루 상세"]')).not.toBeNull()
  expect(document.activeElement?.getAttribute('aria-label')).toBe('달빛 가루')
  expect(levelButton(1).getAttribute('aria-expanded')).toBe('true')
  expect(levelButton(3).getAttribute('aria-expanded')).toBe('true')
  expect(document.activeElement?.getAttribute('aria-pressed')).toBe('true')

  await click('인형사')
  await click('연금술사')
  expect(details('달빛 가루')).not.toBeNull()
  const mixtureIcon = control('달빛 가루', levelRecipes(1)!)
  expect(mixtureIcon.getAttribute('aria-pressed')).toBe('true')
})

it('모바일에서 선택할 때만 팝업을 열고 재료 제작법으로 이동한 뒤 닫으면 대상 아이콘으로 돌아간다', async () => {
  useMobileViewport()
  server.use(
    http.get(visibleUrl, () =>
      HttpResponse.json({ recipeKeys: [...recipeKeys, mixture.recipeKey] })
    )
  )
  await render()
  await waitForRecipe('달빛 물약')
  expect(mobileDialog()).toBeNull()
  expect(details('푸른 결정 변환')).toBeNull()
  await click('인형사')
  await fill('이름 검색', '인형')
  expect(control('작은 인형').getAttribute('aria-haspopup')).toBe('dialog')
  await click('작은 인형')
  const dialog = mobileDialog()!
  expect(details('작은 인형', dialog)).not.toBeNull()
  await click('달빛 가루 (연금술사 제작법으로 이동)', dialog)

  expect(details('달빛 가루', dialog)).not.toBeNull()
  expect(container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe(
    '연금술사'
  )
  expect(field('이름 검색').value).toBe('')
  await click('닫기', dialog)
  await vi.waitFor(() => expect(mobileDialog()).toBeNull())
  const target = control('달빛 가루', levelRecipes(1)!)

  expect(target.getAttribute('aria-pressed')).toBe('true')
  await vi.waitFor(() => expect(document.activeElement).toBe(target))
})

it('같은 재료의 변환과 일반 제작이 모두 공개되면 일반 제작 아이콘으로 스크롤한다', async () => {
  localStorage.setItem(favoritesKey, '["mix"]')
  const conversion = { ...crystal, name: '달빛 가루 변환', output: mixture.output }
  const bundle = { ...catalog, recipes: [conversion, mixture, potion] }
  server.use(
    http.get(catalogUrl, () => HttpResponse.json(bundle)),
    http.get(visibleUrl, () =>
      HttpResponse.json({ recipeKeys: [...recipeKeys, mixture.recipeKey] })
    )
  )
  await render()
  await waitForRecipe('달빛 물약')
  await click('달빛 물약')
  const target = control('달빛 가루', levelRecipes(1)!)
  const scroll = vi.fn()
  target.scrollIntoView = scroll
  await click('달빛 가루 (연금술사 제작법으로 이동)')
  expect(target.getAttribute('aria-pressed')).toBe('true')
  expect(document.activeElement).toBe(target)
  expect(container.querySelectorAll('[aria-label="달빛 가루 상세"]')).toHaveLength(1)
  expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ block: 'center' }))
})

it('같은 직업의 하위 재료를 누르면 검색 결과에 없는 변환 제작법을 펼친다', async () => {
  const intermediate = { ...mixture, materials: [{ itemKey: 'crystal', quantity: 1 }] }
  const bundle = { ...catalog, recipes: [potion, intermediate, crystal] }
  server.use(http.get(catalogUrl, () => HttpResponse.json(bundle)))
  await render()
  await waitForRecipe('달빛 물약')
  await fill('이름 검색', '물약')
  await click('달빛 물약')
  await click('직작')
  await click('푸른 결정 (연금술사 제작법으로 이동)')

  expect(container.querySelector('section[aria-label="푸른 결정 변환 상세"]')).not.toBeNull()
  expect(container.querySelector('section[aria-label="달빛 물약 상세"]')).toBeNull()
})

it('제작법이 숨겨진 재료와 제작법이 없는 재료는 이름만 표시한다', async () => {
  await render()
  await waitForRecipe('달빛 물약')
  await click('달빛 물약')
  await click('직작')
  const names = [...container.querySelectorAll('li strong')].map((element) => element.textContent)
  expect(names).toContain('달빛 가루')
  expect(names).toContain('달빛 꽃잎')
  expect(container.querySelector('li button[aria-label*="제작법으로 이동"]')).toBeNull()
})

it('카테고리, 정렬 필터 없이 제작법을 필요 레벨 오름차순으로 표시한다', async () => {
  const recipes = [potion, crystal, mixture]
  server.use(
    http.get(catalogUrl, () => HttpResponse.json({ ...catalog, recipes })),
    http.get(visibleUrl, () =>
      HttpResponse.json({ recipeKeys: [...recipeKeys, mixture.recipeKey] })
    )
  )
  await render()
  await waitForRecipe('달빛 물약')
  expect(container.querySelector('[aria-label="카테고리"]')).toBeNull()
  expect(container.querySelector('[aria-label="정렬"]')).toBeNull()
  expect(container.textContent).not.toContain('레벨순')
  expect(container.textContent).not.toContain('순수익순')
  expect([...container.querySelectorAll('ul[aria-label$="제작법"]')]).toEqual([
    levelRecipes(1),
    levelRecipes(3)
  ])
  expect(levelRecipeNames(1)).toEqual([conversionName, '달빛 가루'])
  expect(levelRecipeNames(3)).toEqual(['달빛 물약'])
})

it('이름 검색 결과가 있는 레벨만 자동으로 펼친다', async () => {
  await render()
  await waitFor('Lv. 3')
  await fill('이름 검색', '   ')
  expect(levelRecipes(1)).not.toBeNull()
  expect(levelRecipes(3)).not.toBeNull()
  await fill('이름 검색', '변환')
  expect(levelRecipeNames(1)).toEqual([conversionName])
  expect(levelRecipes(3)).toBeNull()
  await fill('이름 검색', '꽃잎')
  expect(levelRecipeNames(1)).toEqual([conversionName])
  await fill('이름 검색', '없는 제작법')
  expect(container.textContent).toContain('검색 결과가 없습니다.')
  await fill('이름 검색', ' 물약 ')
  expect(levelButton(3).getAttribute('aria-expanded')).toBe('true')
  expect(levelRecipes(1)).toBeNull()
  expect(levelRecipeNames(3)).toEqual(['달빛 물약'])
})

it('한도 초과분과 단가를 반영하고 단가를 지우면 교환가로 돌아간다', async () => {
  await render()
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
  await render()
  await waitFor('등록된 제작법이 없습니다.')
  await click('마법부여가')

  expect(container.querySelector('[aria-label="카테고리"]')).toBeNull()
  const names = recipeNames(levelRecipes(1)!)
  expect(names).toHaveLength(PROFESSION_CARD_GRADES.length)
  expect(levelRecipes(1)?.textContent).toBe('커먼언커먼레어유니크레전더리에픽')
  const expected = recipes.map((recipe) => recipe.name)
  expect(names).toEqual(expect.arrayContaining(expected))
})

it('마법부여가 전용 장비는 기본 재료만 줄이며 카드와 보주 단가를 반영한다', async () => {
  await render()
  await waitFor('Lv. 3')
  await click('마법부여가')
  await vi.waitFor(() => expect(metric('보주 제작')).toBe('950골드'))
  expect(metric('경매장가')).toBeUndefined()
  await click('레어 주문서')
  expect(metric('직접 부여')).toBe('750골드')
  await click('전용 장비')
  expect(metric('직접 부여')).toBe('700골드')
  expect(metric('보주 추가 재료')).toBe('200골드')
  await fill('몬스터 카드 단가', '100')
  await fill('보주 판매가', '1500')
  expect(field('보주 판매가').value).toBe('1,500')
  expect(metric('보주 제작')).toBe('1,000골드')
  await click('판매 수익')
  expect(metric('순수익')).toBe('455골드')
  await click('제작 횟수 늘리기')
  expect(metric('보주 제작')).toBe('2,000골드')
  expect(metric('순수익')).toBe('910골드')
  await click('제작 횟수 줄이기')
  expect(metric('순수익')).toBe('455골드')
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
  await render()
  await waitFor('등록된 제작법이 없습니다.')
  await click('마법부여가')
  expect(container.textContent).toContain('등록된 제작법이 없습니다.')
  expect(levelRecipes(1)).toBeNull()
  expect(request).not.toHaveBeenCalled()
})

it.each([catalogUrl, visibleUrl])('%s 형식이 잘못되면 오류를 표시한다', async (url) => {
  server.use(http.get(url, () => HttpResponse.json({})))
  await render()
  await waitFor('제작법을 받지 못했습니다.')
  expect(levelRecipes(1)).toBeNull()
})

it('시세 요청 실패 후 재조회해 경매장 가격과 매물 없음을 구분한다', async () => {
  vi.setSystemTime(new Date('2026-01-01T03:25:00Z'))
  server.use(http.post(pricesUrl, () => new HttpResponse(null, { status: 503 }), { once: true }))
  await render()
  await waitFor('시세 조회 실패')
  const detail = details('푸른 결정 변환')
  expect(detail?.querySelector('time')).toBeNull()
  expect(detail?.querySelector('li')?.textContent).toContain('조회 실패')
  expect(detail?.textContent).not.toMatch(recommendationText)
  await click('다시 조회')
  await vi.waitFor(() => expect(metric('제작 비용')).toBe('100골드'))
  expect(container.textContent).not.toContain('시세 조회 실패')
  expect(detail?.textContent).not.toContain('조회 실패')
  expect(metric('경매장가')).toBe('-')
  const price = field('푸른 결정 단가')

  expect(price.value).toBe('')
  expect(price.hasAttribute('placeholder')).toBe(false)
  expect(price.labels?.[0].textContent).toBe('단가')
  const time = container.querySelector<HTMLTimeElement>('section time')
  expect(time?.parentElement?.textContent).toBe('시세 기준 25분 전')
  expect(time?.dateTime).toBe('2026-01-01T03:00:00Z')
})

it('거래할 수 없는 완제품의 경매장가는 비워 두고 제작 횟수에 따라 제작 비용을 계산한다', async () => {
  const items = { ...catalog.items, crystal: { ...catalog.items.crystal, tradeable: false } }
  server.use(http.get(catalogUrl, () => HttpResponse.json({ ...catalog, items })))
  await render()
  await vi.waitFor(() => expect(metric('제작 비용')).toBe('100골드'))
  expect(metric('경매장가')).toBe('-')
  await fill('제작 횟수', '3')
  expect(metric('제작 비용')).toBe('300골드')
})

it('제작 횟수만 입력하고 전용 장비를 적용하면 개당 기대 원가가 낮아진다', async () => {
  await render()
  await vi.waitFor(() => expect(metric('제작 비용')).toBe('100골드'))
  expect(container.querySelector('[aria-label="목표 기준"]')).toBeNull()
  expect(container.textContent).not.toContain('목표 수량')
  expect(field('제작 횟수').value).toBe('1')
  await fill('제작 횟수', '20')
  expect(container.textContent).not.toContain('기대 생산량')
  expect(metric('개당 기대 원가')).toBe('100골드')
  expect(metric('제작 비용')).toBe('2,000골드')
  await click('전용 장비')
  expect(metric('개당 기대 원가')).toBe('95골드')
  expect(metric('제작 비용')).toBe('2,000골드')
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
  await vi.waitFor(() => expect(metric('보주 제작')).toBe('950골드'))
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
  await waitForRecipe(conversionName)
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
  await click(conversionName)
  expect(container.textContent).not.toContain('조회 중')
  expect(container.textContent).toContain('시세 미확인')
})

// @vitest-environment jsdom
import gsap from 'gsap'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mockMotionPreference } from '#testing/test-support/motion-preference'
import { dungeonLifeFixture } from './api/catalog.fixture'
import { parseDungeonLifeCatalog } from './catalog'
import { DungeonLifeView } from './DungeonLifeView'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function mount(mobile = false, catalog = dungeonLifeFixture) {
  if (mobile) {
    vi.stubGlobal('matchMedia', (query: string) =>
      Object.assign(new EventTarget(), { matches: query === '(width < 768px)', media: query })
    )
  }

  await act(async () => root.render(<DungeonLifeView catalog={catalog} />))
}

async function click(name: string, within: ParentNode = container) {
  const button = [...within.querySelectorAll<HTMLButtonElement>('button')].find(
    (candidate) => (candidate.getAttribute('aria-label') ?? candidate.textContent?.trim()) === name
  )

  expect(button, name).toBeDefined()
  await act(async () => button?.click())
}

function detail(): HTMLElement {
  const region = document.querySelector<HTMLElement>('[aria-label="아이템 상세"], [role="dialog"]')

  if (!region) {
    throw new Error('아이템 상세가 없습니다.')
  }

  return region
}

const VISITOR_TABLE = '의뢰 손님 씰 주머니 교환'

function cropTable(name = '작물 효율') {
  return container.querySelector<HTMLTableElement>(`table[aria-label="${name}"]`)
}

function cropRows(name?: string): string[][] {
  return [...(cropTable(name)?.querySelectorAll('tbody tr') ?? [])].map((row) =>
    [...row.querySelectorAll('th, td')].map((cell) => cell.textContent)
  )
}

it('작물별 씨앗값과 순이익을 계산하고 동률은 재배 시간이 짧은 순으로 표시한다', async () => {
  await mount()

  await click('재료 도감')
  await click('별콩')
  await click('작물 효율 보기', detail())

  expect(container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe(
    '작물 효율'
  )
  expect(cropRows()).toEqual([
    ['별콩', '12씰', '4씰', '5분', '2P', '14씰', '10씰', '5씰'],
    ['달콩', '12씰', '4씰', '8분 20초', '2P', '14씰', '10씰', '5씰']
  ])

  expect(cropTable(VISITOR_TABLE)).toBeNull()
  await click('작물', cropTable()!)

  expect(cropRows().map(([name]) => name)).toEqual(['달콩', '별콩'])
  const ascending = cropTable()?.querySelector('th[aria-sort="ascending"]')
  const arrow = ascending?.querySelector('svg[data-open]')

  expect(ascending?.textContent).toBe('작물')
  expect(arrow).toBeTruthy()

  await click('작물', cropTable()!)
  expect(cropTable()?.querySelector('th[aria-sort="descending"] svg')).toBe(arrow)
  expect(arrow?.hasAttribute('data-open')).toBe(false)
})

it('의뢰 손님 순이익을 계산해 1P당 높은 순으로 표시하고 작물 도감을 연다', async () => {
  const [moonBean, starBean] = dungeonLifeFixture.crops
  const catalog = parseDungeonLifeCatalog({
    ...dungeonLifeFixture,
    crops: [
      { ...moonBean, seconds: 120, visitor: { npc: '달 마을 손님', seals: 43 } },
      { ...starBean, points: 4, visitor: { npc: '별 마을 손님', seals: 88 } }
    ]
  })
  await mount(false, catalog)
  await click('작물 효율')

  expect(cropRows(VISITOR_TABLE)).toEqual([
    ['별콩', '별 마을 손님', '88씰', '+74씰', '84씰', '21씰'],
    ['달콩', '달 마을 손님', '43씰', '+29씰', '39씰', '19.5씰']
  ])
  expect(cropRows().map(([name]) => name)).toEqual(['달콩', '별콩'])
  const visitorTable = cropTable(VISITOR_TABLE)!
  expect(visitorTable.querySelector('tbody .text-rarity-uncommon')?.textContent).toBe('달콩')

  await click('달콩 재료 도감', visitorTable)

  expect(detail().querySelector('h2')?.textContent).toBe('달콩')
})

it('모바일 작물 표는 1P당 순이익이 높은 순으로 표시하고 동률은 재배 시간으로 정렬한다', async () => {
  const [moonBean, starBean] = dungeonLifeFixture.crops
  const catalog = {
    ...dungeonLifeFixture,
    crops: [
      { ...starBean, sale: 18, points: 4, visitor: { npc: '별 마을 손님', seals: 56 } },
      { ...moonBean, sale: 16, points: 3, visitor: { npc: '달 마을 손님', seals: 43 } }
    ]
  }
  await mount(true, catalog)
  await click('작물 효율')

  expect(cropRows(VISITOR_TABLE)).toEqual([
    ['별콩별 마을 손님', '56씰+38씰', '52씰13씰'],
    ['달콩달 마을 손님', '43씰+27씰', '39씰13씰']
  ])
  expect(container.querySelector('[role="combobox"]')).toBeNull()
  expect(cropTable()?.querySelector('th[aria-sort="descending"]')?.textContent).toBe('1P당 순이익')
  expect(cropRows()).toEqual([
    ['달콩', '4씰12씰', '8분 20초3P', '16씰12씰', '4씰'],
    ['별콩', '4씰12씰', '5분4P', '18씰14씰', '3.5씰']
  ])
})

it('옷을 첫 번째 탭으로 표시하고 첫 진입에서 선택한다', async () => {
  await mount()

  const tabs = [...container.querySelectorAll('[role="tablist"] [role="tab"]')]

  expect(tabs.map((tab) => tab.textContent)).toEqual([
    '옷',
    '재료',
    '소모품',
    '투척',
    '오브젝트',
    '재료 도감',
    'NPC 상점',
    '작물 효율'
  ])
  expect(tabs[0]?.getAttribute('aria-selected')).toBe('true')
  expect(detail().querySelector('h2')?.textContent).toBe('별빛 망토')
})

it('모바일에서 선택한 탭이 가려지면 탭 목록을 스크롤한다', async () => {
  await mount(true)

  const list = container.querySelector<HTMLElement>('[role="tablist"]')!
  const [costumes, materials] = list.querySelectorAll('[role="tab"]')
  vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 40))
  vi.spyOn(costumes, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(-list.scrollLeft, 0, 70, 40)
  )
  vi.spyOn(materials, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(70 - list.scrollLeft, 0, 70, 40)
  )

  await click('재료')
  expect(list.scrollLeft).toBe(40)

  await click('옷')
  expect(list.scrollLeft).toBe(0)
})

it('재료 탭을 열면 첫 제작법을 선택하고 아이콘이 없을 때 등급색 이름을 보여 준다', async () => {
  await mount()
  await click('재료')

  expect(container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe('재료')
  const first = container.querySelector('button[aria-label="빛나는 실"]')

  expect(first?.getAttribute('aria-pressed')).toBe('true')
  expect(first?.querySelector('.text-rarity-uncommon')?.textContent).toBe('빛나는 실')
  expect(detail().querySelector('h2 .text-rarity-uncommon')?.textContent).toBe('빛나는 실')
  expect(cropRows()).toEqual([])
})

it.each([
  ['제작법 설명이 있는 파일', '은은한 빛을 내는 실입니다.', '은은한 빛을 내는 실입니다.'],
  ['제작법 설명이 없는 기존 파일', undefined, '달 조각으로 만든 실입니다.']
])(
  '%s에서 키보드 포커스로 이름과 설명을 보고 Escape로 툴팁을 닫는다',
  async (_, desc, expected) => {
    const recipes = dungeonLifeFixture.recipes.map((recipe) => ({ ...recipe, desc }))
    await mount(false, { ...dungeonLifeFixture, recipes })
    await click('재료')
    const tile = container.querySelector<HTMLButtonElement>('button[aria-label="빛나는 실"]')!

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
      tile.focus()
    })

    await vi.waitFor(() => expect(document.querySelector('[role="tooltip"]')).not.toBeNull())
    const tooltip = document.querySelector<HTMLElement>('[role="tooltip"]')!

    expect(tooltip.querySelector('.text-rarity-uncommon')?.textContent).toBe('빛나는 실')
    expect(tooltip.textContent).toBe(`빛나는 실${expected}`)
    expect(tile.getAttribute('aria-describedby')).toBe(tooltip.id)

    await act(async () => {
      tile.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })

    await vi.waitFor(() => expect(document.querySelector('[role="tooltip"]')).toBeNull())
    expect(document.activeElement).toBe(tile)
    expect(detail().querySelector('h2')?.textContent).toBe('빛나는 실')
  }
)

it('재료 수량, 구매 제한, 사용 효과는 네 자리부터 쉼표로 구분한다', async () => {
  const recipes: typeof dungeonLifeFixture.recipes = dungeonLifeFixture.recipes.map((recipe) =>
    recipe.name === '빛나는 실'
      ? {
          ...recipe,
          book: { ...recipe.book, limit: '매일 1234개' },
          parts: { '달 조각': 12_345 },
          effect: { values: [['HP 회복', '12345.50%', '5초']] }
        }
      : recipe
  )
  await mount(false, { ...dungeonLifeFixture, recipes })
  await click('재료')

  expect(detail().textContent).toContain('× 12,345')
  expect(detail().textContent).toContain('계정당 매일 1,234개')
  expect(detail().textContent).toContain('12,345.50%')
})

it('제작법의 재료, 사용처, 제작서 판매처를 왕복한다', async () => {
  await mount()

  await click('재료')

  expect(detail().textContent).toContain('Lv. 2 이상')
  expect(detail().textContent).toContain('계정당 1개')
  expect(detail().textContent).toContain('20씰')

  const ingredient = [...detail().querySelectorAll('button')].find((button) =>
    button.textContent?.includes('달 조각')
  )

  expect(ingredient?.textContent).toContain('× 2')
  expect(ingredient?.querySelector('.text-rarity-rare')?.textContent).toBe('달 조각')
  await act(async () => ingredient?.click())

  expect(detail().querySelector('h2 .text-rarity-rare')?.textContent).toBe('달 조각')
  await click('비비 상점', detail())

  expect(detail().textContent).toContain('8씰')
  expect(detail().textContent).toContain('계정당 매일 5개')
  await click('도감에서 보기', detail())
  await click('빛나는 실', detail())
  await click('데이', detail())

  expect(detail().querySelector('h2 .text-rarity-uncommon')?.textContent).toBe('빛나는 실 제작서')
  await click('제작법 보기', detail())

  expect(detail().querySelector('h2')?.textContent).toBe('빛나는 실')
})

it('모바일에서 옷을 확대하면 시트 위에 배경이 따로 생기고 확대 창만 먼저 닫힌다', async () => {
  await mount(true)
  await click('별빛 망토')
  const sheet = detail()
  const zoom = sheet.querySelector<HTMLButtonElement>('[aria-label="착용 모습 확대"]')!
  zoom.focus()
  await act(async () => zoom.click())

  expect(document.querySelector('.drawer-backdrop')).not.toBeNull()
  expect(document.querySelector('.dialog-backdrop')).not.toBeNull()
  await click('확대 닫기', document)
  await vi.waitFor(() =>
    expect(document.querySelector('.dialog-panel, .dialog-backdrop')).toBeNull()
  )
  expect(document.activeElement).toBe(zoom)
  expect(detail()).toBe(sheet)

  await click('닫기', sheet)
  await vi.waitFor(() =>
    expect(document.querySelector('[role="dialog"], .drawer-backdrop')).toBeNull()
  )
  expect(document.activeElement?.getAttribute('aria-label')).toBe('별빛 망토')
})

it('모바일에서 작물 효율을 열면 시트가 닫힐 때까지 재료를 유지하고 다음에는 새 재료를 표시한다', async () => {
  await mount(true)
  mockMotionPreference()
  const style = document.createElement('style')
  style.textContent = '.bottom-sheet-panel { --duration-state: 250ms; }'
  document.head.append(style)
  const tweenClock = gsap.globalTimeline.pause()
  try {
    await click('재료 도감')
    await click('별콩')
    const sheet = detail()
    const contents = sheet.textContent
    await click('작물 효율 보기', sheet)
    expect(sheet.isConnected).toBe(true)
    expect(sheet.hasAttribute('data-ending-style')).toBe(true)
    expect(sheet.textContent).toBe(contents)
    await act(async () => {
      tweenClock.time(tweenClock.time() + 0.25)
    })
    await vi.waitFor(() => expect(sheet.isConnected).toBe(false))
  } finally {
    tweenClock.resume()
    style.remove()
  }

  expect(document.activeElement?.textContent).toBe('작물 효율')
  await click('재료 도감')
  await click('달콩')

  const titles = [...detail().querySelectorAll('h2')].map((title) => title.textContent)
  expect(titles).toEqual(['재료 도감', '달콩'])
})

it('모바일에서 동률 작물을 보고 소모품 상세를 닫아 목록으로 돌아간다', async () => {
  await mount(true)

  expect(container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe('옷')
  expect(container.querySelector('button[aria-label="별빛 망토"]')?.textContent).toBe('별빛 망토')
  expect(container.querySelector('[aria-label="아이템 상세"]')).toBeNull()
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  await click('작물 효율')

  expect(cropRows()).toEqual([
    ['별콩', '4씰12씰', '5분2P', '14씰10씰', '5씰'],
    ['달콩', '4씰12씰', '8분 20초2P', '14씰10씰', '5씰']
  ])

  await click('소모품')
  expect(document.querySelector('[role="dialog"]')).toBeNull()

  await click('달빛 수프')

  expect(detail().querySelector('h2 .text-rarity-unique')?.textContent).toBe('달빛 수프')
  expect(detail().textContent).toContain('HP 회복25%5초')
  expect(detail().textContent).toContain('회복 아이템과 공유, 12초')

  await click('닫기', detail())
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())

  expect(container.querySelector('[aria-label="달빛 수프"]')?.getAttribute('aria-pressed')).toBe(
    'true'
  )
})

async function searchByName(query: string) {
  const field = container.querySelector<HTMLInputElement>('input[type="search"]')
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set

  expect(field).not.toBeNull()
  await act(async () => {
    setValue?.call(field, query)
    field?.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

it('옷을 입는 NPC로 검색할 때 판매 NPC 이름만 일치하는 옷은 제외한다', async () => {
  await mount()
  await click('옷')
  await searchByName('에이')
  expect(container.querySelector('[aria-label="별빛 망토"]')).not.toBeNull()

  await searchByName('셀린')
  expect(container.querySelector('[aria-label="별빛 망토"]')).toBeNull()
  expect(container.querySelector('[aria-label="아이템 상세"]')).toBeNull()

  await click('NPC 상점')
  await searchByName('셀린')
  expect(container.querySelector('[aria-label="별빛 망토 제작서"]')).not.toBeNull()
})

it('검색 결과가 없으면 목록과 상세의 이전 아이템을 지운다', async () => {
  await mount()
  await click('옷')
  await searchByName('없는 이름')
  expect(container.textContent).toContain('검색 결과가 없습니다.')
  expect(container.querySelector('[aria-label="아이템 상세"]')).toBeNull()
  expect(container.querySelector('[aria-label="별빛 망토"]')).toBeNull()
})

it.each(['재료', '소모품', '투척', '오브젝트', '옷'])(
  '%s 탭은 검색과 그룹 접기를 제공한다',
  async (tab) => {
    const extraRecipes = dungeonLifeFixture.recipes.map((recipe) => ({
      ...recipe,
      name: `${recipe.name} 변형`,
      group: `${recipe.group} 변형`,
      book: { ...recipe.book, name: `${recipe.name} 변형 제작서` }
    }))

    await mount(false, {
      ...dungeonLifeFixture,
      recipes: [...dungeonLifeFixture.recipes, ...extraRecipes]
    })
    await click(tab)

    expect(container.querySelector('input[aria-label="이름 검색"]')).not.toBeNull()
    expect(container.querySelector('[role="combobox"], [role="radiogroup"]')).toBeNull()

    expect(container.querySelector('[aria-label="분류"], [aria-label="착용 NPC"]')).toBeNull()
    await searchByName('변형')
    const results = container.querySelectorAll('[aria-label="아이템 목록"] button[aria-pressed]')
    expect(results).toHaveLength(1)
    expect(results[0]?.getAttribute('aria-label')).toContain('변형')
    await searchByName('')

    const heading = container.querySelector<HTMLButtonElement>('h2 button[aria-expanded="true"]')!
    const group = heading.closest('section')!

    await act(async () => heading.click())
    expect(heading.getAttribute('aria-expanded')).toBe('false')
    expect(group.querySelector('button[aria-pressed]')).toBeNull()

    await act(async () => heading.click())
    expect(heading.getAttribute('aria-expanded')).toBe('true')
    expect(group.querySelector('button[aria-pressed]')).not.toBeNull()
  }
)

it('오브젝트에는 아이콘이 있어도 오브젝트 이름을 표시한다', async () => {
  const recipes = dungeonLifeFixture.recipes.map((recipe) => ({ ...recipe, pic: 'sample-gem' }))
  await mount(false, { ...dungeonLifeFixture, recipes })
  await click('오브젝트')
  const tile = container.querySelector('button[aria-label="나뭇잎 의자"]')

  expect(tile?.querySelector('img')).not.toBeNull()
  expect(tile?.textContent).toBe('나뭇잎 의자')
})

async function chooseFilter(label: string, value: string) {
  await click(label)
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
    (item) => item.textContent?.trim() === value
  )

  expect(option, value).toBeDefined()
  await act(async () => {
    option?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    option?.click()
  })
}

it.each([
  ['재료 도감', '분류', '작물', '분류 전체', '달 조각'],
  ['재료 도감', '획득처', '재배', '획득처 전체', '달 조각'],
  ['NPC 상점', '판매 NPC', '셀린', 'NPC 전체', '빛나는 실 제작서'],
  ['NPC 상점', '품목', '옷 제작법', '품목 전체', '빛나는 실 제작서']
])(
  '%s에서 %s 필터를 전체로 돌리면 검색어에 맞는 결과를 다시 보여 준다',
  async (tab, label, option, all, name) => {
    await mount()
    await click(tab)
    await searchByName(name)
    expect(container.querySelector(`button[aria-label="${name}"]`)).not.toBeNull()

    await chooseFilter(label, option)
    expect(container.querySelector(`button[aria-label="${name}"]`)).toBeNull()
    expect(container.textContent).toContain('검색 결과가 없습니다.')

    await chooseFilter(label, all)
    expect(container.querySelector<HTMLInputElement>('input[type="search"]')?.value).toBe(name)
    expect(container.querySelector(`button[aria-label="${name}"]`)).not.toBeNull()
  }
)

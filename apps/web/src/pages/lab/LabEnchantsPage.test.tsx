// @vitest-environment jsdom
import { HttpResponse, http } from 'msw'
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PageNoteTarget } from '#shared/ui/page-note-target'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { ITEM_DETAIL_URL, itemDetailHandlers } from '#widgets/item-tooltip/api/item-detail.handlers'
import { storyItemDetail } from '#widgets/item-tooltip/api/item-detail.fixture'
import { LAB_CURRENCY_ICON_PATH } from './api/lab-items.fixture'
import { LAB_ITEMS_URL, labItemsHandlers } from './api/lab-items.handlers'
import type { LabItemsResponse } from './api/useLabItems'
import { LabEnchantsPage } from './LabEnchantsPage'

const developmentSite = vi.hoisted(() => ({ isDevelopmentSite: false }))
vi.mock('#shared/config/development-site', () => developmentSite)

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  developmentSite.isDevelopmentSite = false
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  // 2026-11-26 14:40 KST. 타이머는 그대로 두고 지금 시각만 고정한다.
  vi.useFakeTimers({ now: new Date('2026-11-26T05:40:00.000Z'), toFake: ['Date'] })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function Screen(): React.JSX.Element {
  const [noteTarget, setNoteTarget] = useState<HTMLElement | null>(null)

  return (
    <PageNoteTarget value={noteTarget}>
      <LabEnchantsPage />
      <div data-testid="page-note" ref={setNoteTarget} />
    </PageNoteTarget>
  )
}

async function render(): Promise<void> {
  await act(async () =>
    root.render(
      <TestQueryClient>
        <TestRouter path="/lab/enchants">
          <Screen />
        </TestRouter>
      </TestQueryClient>
    )
  )
}

async function renderList(): Promise<void> {
  await render()
  await act(async () => chipOf('보기', '리스트').click())
}

async function renderLoaded(): Promise<void> {
  server.use(labItemsHandlers.items)
  await renderList()
  await vi.waitFor(() => expect(container.querySelector('table')).not.toBeNull())
}

function enchantTable(): HTMLTableElement {
  return container.querySelector<HTMLTableElement>('table')!
}

function accessoryTable(): HTMLTableElement {
  return container.querySelector<HTMLTableElement>(
    'section[aria-label="칭호, 크리쳐, 오라"] table'
  )!
}

function cellTexts(table: HTMLTableElement): string[][] {
  return [...table.querySelectorAll('tbody tr')].map((row) =>
    [...row.children].map((cell) => cell.textContent ?? '')
  )
}

function nameOf(table: HTMLTableElement, itemName: string): HTMLElement {
  return [...table.querySelectorAll<HTMLElement>('td span')].find(
    (span) => span.textContent === itemName
  )!
}

function chipOf(group: string, label: string): HTMLButtonElement {
  return [...container.querySelectorAll<HTMLButtonElement>(`[aria-label="${group}"] button`)].find(
    (button) => button.textContent === label
  )!
}

function roleChip(label: string): HTMLButtonElement {
  return chipOf('역할', label)
}

function tierChip(label: string): HTMLButtonElement {
  return chipOf('등급', label)
}

function goldTotal(): HTMLElement | undefined {
  return [...container.querySelectorAll<HTMLElement>('p')].find((paragraph) =>
    paragraph.textContent?.startsWith('총 가격')
  )
}

function goldTotalText(): string | null | undefined {
  return goldTotal()?.querySelector('b')?.textContent
}

function narrowHiddenCellsOf(table: HTMLTableElement): boolean[] {
  const firstRow = table.querySelector('tbody tr')!

  return [...firstRow.children].map((cell) => cell.classList.contains('max-sm:hidden'))
}

function headerClassesOf(table: HTMLTableElement, label: string): DOMTokenList {
  return [...table.querySelectorAll('thead th')].find((th) => th.textContent === label)!.classList
}

function slotOf(itemName: string): HTMLButtonElement {
  return [...container.querySelectorAll<HTMLButtonElement>('section button')].find((button) =>
    button.textContent?.includes(itemName)
  )!
}

it.each(['프로스트의 전설', '멸절의 폭룡왕 바칼 카드'])(
  '좁은 화면에서 %s 슬롯의 툴팁은 위나 아래에 열린다',
  async (name) => {
    vi.stubGlobal('matchMedia', (query: string) =>
      Object.assign(new EventTarget(), { matches: true, media: query, onchange: null })
    )
    server.use(labItemsHandlers.items, itemDetailHandlers.detail)
    await render()
    await vi.waitFor(() => expect(slotOf(name)).toBeDefined())

    await hover(slotOf(name))

    await vi.waitFor(() => {
      const tooltip = document.querySelector('[role="tooltip"]')
      expect(['top', 'bottom']).toContain(tooltip?.getAttribute('data-side'))
    })
  }
)

it('장비창이 기본이고 대표 카드의 옵션, 명성, 정확한 가격과 다른 후보를 펼쳐 보인다', async () => {
  server.use(labItemsHandlers.items, itemDetailHandlers.detail)
  await render()
  await vi.waitFor(() => expect(slotOf('멸절의 폭룡왕 바칼 카드')).toBeDefined())

  expect(chipOf('보기', '장비창').getAttribute('aria-pressed')).toBe('true')
  expect(container.querySelector('table')).toBeNull()
  const slot = slotOf('멸절의 폭룡왕 바칼 카드')
  expect(slot.textContent).toContain('14.8억')
  expect(slot.textContent).toContain('+2')
  expect(goldTotalText()).toBe('18억 9,700만')

  await hover(slot)

  await vi.waitFor(() => {
    const box = document.querySelector('[role="tooltip"]')
    expect(box?.querySelector('[data-card-option]')).not.toBeNull()
    expect(box?.textContent).toContain('명성210')
    expect(box?.textContent).toContain('최저가14억 8,000만')
    expect([...box!.querySelectorAll('li')].map((line) => line.textContent)).toEqual([
      '합성 무기 카드명성 21015억 2,000만',
      '합성 에픽 무기 카드명성 21098억'
    ])
  })
})

it('보기 전환 뒤에도 역할, 등급 해제와 두 보기의 가격 합계가 유지된다', async () => {
  server.use(labItemsHandlers.items)
  await render()
  await vi.waitFor(() => expect(slotOf('멸절의 폭룡왕 바칼 카드')).toBeDefined())

  await act(async () => roleChip('버퍼').click())
  await act(async () => tierChip('준종결').click())

  expect(slotOf('합성 여신 카드')).toBeDefined()
  const total = goldTotalText()
  expect(total).toBeDefined()

  await act(async () => chipOf('보기', '리스트').click())
  expect(goldTotalText()).toBe(total)
  expect(roleChip('버퍼').getAttribute('aria-pressed')).toBe('true')
  expect(tierChip('준종결').getAttribute('aria-pressed')).toBe('true')

  await act(async () => tierChip('준종결').click())
  await act(async () => chipOf('보기', '장비창').click())

  expect(goldTotalText()).toBeUndefined()
  expect(roleChip('버퍼').getAttribute('aria-pressed')).toBe('true')
  expect(tierChip('준종결').getAttribute('aria-pressed')).toBe('false')
  const slot = slotOf('합성 여신 카드')
  expect(slot.textContent).toContain('준종결')
  expect(slot.textContent).toContain('+1')
})

it('딜러 마법부여 리스트는 종결 줄만 보이고, 최저가 왼쪽에 명성을 보이며, 가격은 쉼표를 넣고 매물과 거래 내역이 없으면 -로 보인다', async () => {
  await renderLoaded()

  expect(roleChip('딜러').getAttribute('aria-pressed')).toBe('true')
  expect(tierChip('종결').getAttribute('aria-pressed')).toBe('true')
  expect([...enchantTable().querySelectorAll('thead th')].map((th) => th.textContent)).toEqual([
    '부위',
    '등급',
    '카드',
    '명성',
    '최저가'
  ])
  expect(cellTexts(enchantTable())).toEqual([
    ['무기', '종결', '멸절의 폭룡왕 바칼 카드', '210', '14억 8,000만'],
    ['상의', '종결', '천해천 딜러 상의 카드 (최종 데미지 3%)', '232', '2억 6,800만']
  ])
  expect([...accessoryTable().querySelectorAll('thead th')].map((th) => th.textContent)).toEqual([
    '종류',
    '등급',
    '아이템',
    '명성',
    '최저가'
  ])
})

it('등급 칩으로 고른 등급의 줄만 두 표에 보이고, 총 가격은 부위마다 경매장 최저가 하나를 더하며 재화로만 사는 부위는 빼고, 역할을 바꾸면 다시 센다', async () => {
  await renderLoaded()

  // 무기 1,480,000,000 + 상의 268,000,000 + 칭호 95,000,000 + 크리쳐 54,000,000. 오라는 매물이 없다.
  expect(goldTotalText()).toBe('18억 9,700만')

  await act(async () => tierChip('준종결').click())

  expect(tierChip('준종결').getAttribute('aria-pressed')).toBe('true')
  expect(enchantTable().querySelector('tbody th')?.getAttribute('rowspan')).toBe('2')
  expect(cellTexts(enchantTable())).toEqual([
    ['무기', '준종결', '합성 무기 보주', '232', '5'],
    ['허망한 맹신, 호스디그 카드', '210', '-'],
    ['상의', '준종결', '중천 딜러 상의 카드 (최종 데미지 2%)', '221', '4,150만']
  ])
  expect(accessoryTable()).toBeNull()
  expect(goldTotalText()).toBe('4,150만')

  await act(async () => tierChip('종결').click())
  await act(async () => roleChip('버퍼').click())

  // 무기 612,000,000 + 상의 233,000,000 + 칭호 95,000,000 + 크리쳐 54,000,000
  expect(goldTotalText()).toBe('9억 9,400만')
})

it('다시 누르면 역할은 유지하고 등급만 풀어 고른 역할의 다른 등급 카드도 보인다', async () => {
  await renderLoaded()

  await act(async () => roleChip('딜러').click())

  expect(roleChip('딜러').getAttribute('aria-pressed')).toBe('true')
  expect(tierChip('종결').getAttribute('aria-pressed')).toBe('true')
  expect(enchantTable().textContent).not.toContain('합성 무기 보주')

  await act(async () => tierChip('종결').click())

  expect(roleChip('딜러').getAttribute('aria-pressed')).toBe('true')
  expect(tierChip('종결').getAttribute('aria-pressed')).toBe('false')
  expect(enchantTable().textContent).toContain('멸절의 폭룡왕 바칼 카드')
  expect(enchantTable().textContent).toContain('합성 무기 보주')
})

it('총 가격에 마우스를 올리면 더한 부위와 가격을 쉼표 표기로 한 줄씩 보이고 마지막 줄에 총 가격을 보인다', async () => {
  await renderLoaded()

  await act(async () => {
    goldTotal()!.dispatchEvent(new MouseEvent('mouseenter'))
  })

  const lines = [...document.querySelectorAll('dl > div')].map((line) =>
    [...line.children].map((cell) => cell.textContent)
  )
  expect(lines).toEqual([
    ['무기', '', '1,480,000,000'],
    ['상의', '+', '268,000,000'],
    ['칭호', '+', '95,000,000'],
    ['크리쳐', '+', '54,000,000'],
    ['총 가격', '', '1,897,000,000']
  ])
})

it('휴대폰 폭에서는 명성 열을 늘 숨기고, 등급 열은 등급을 골랐을 때만 숨긴다', async () => {
  await renderLoaded()

  expect(headerClassesOf(enchantTable(), '명성')).toContain('max-sm:hidden')
  expect(headerClassesOf(enchantTable(), '등급')).toContain('max-sm:hidden')
  expect(headerClassesOf(accessoryTable(), '등급')).toContain('max-sm:hidden')
  expect(narrowHiddenCellsOf(enchantTable())).toEqual([false, true, false, true, false])

  await act(async () => tierChip('종결').click())

  expect(headerClassesOf(enchantTable(), '명성')).toContain('max-sm:hidden')
  expect(headerClassesOf(enchantTable(), '등급')).not.toContain('max-sm:hidden')
  expect(headerClassesOf(accessoryTable(), '등급')).not.toContain('max-sm:hidden')
  expect(narrowHiddenCellsOf(enchantTable())).toEqual([false, false, false, true, false])
})

it('고른 등급 칩을 다시 눌러 선택을 풀면 모든 등급의 줄을 보이고 총 가격은 숨긴다', async () => {
  await renderLoaded()

  await act(async () => tierChip('종결').click())

  expect(tierChip('종결').getAttribute('aria-pressed')).toBe('false')
  expect(cellTexts(enchantTable())).toEqual([
    ['무기', '종결', '멸절의 폭룡왕 바칼 카드', '210', '14억 8,000만'],
    ['준종결', '합성 무기 보주', '232', '5'],
    ['허망한 맹신, 호스디그 카드', '210', '-'],
    ['상의', '종결', '천해천 딜러 상의 카드 (최종 데미지 3%)', '232', '2억 6,800만'],
    ['준종결', '중천 딜러 상의 카드 (최종 데미지 2%)', '221', '4,150만']
  ])
  expect(goldTotalText()).toBeUndefined()
})

it('고른 등급에 줄이 하나도 없으면 표 대신 그 등급의 카드가 없다는 한 줄을 보인다', async () => {
  await renderLoaded()

  await act(async () => tierChip('배럭').click())

  expect(container.querySelector('table')).toBeNull()
  expect(container.textContent).toContain('배럭 마법부여 카드가 없습니다.')
  expect(goldTotalText()).toBeUndefined()
})

it('재화로 교환하는 아이템의 가격 칸은 경매장 가격 대신 개수와 그 뒤의 재화 아이콘만 보인다', async () => {
  await renderLoaded()
  await act(async () => tierChip('준종결').click())

  const row = nameOf(enchantTable(), '합성 무기 보주').closest('tr')!
  const priceCell = row.querySelector('td:last-child')!
  const icon = priceCell.querySelector('img')!

  expect(priceCell.textContent).toBe('5')
  expect(icon.previousSibling?.textContent).toBe('5')
  expect(icon.getAttribute('src')).toBe(`/api${LAB_CURRENCY_ICON_PATH}`)
  expect(icon.getAttribute('alt')).toBe('합성 교환 주화')
})

it('버퍼로 바꾸면 마법부여 표만 버퍼 카드로 바뀌고 칭호, 크리쳐, 오라 표는 그대로다', async () => {
  await renderLoaded()
  const accessoryRows = [
    ['칭호', '종결', '프로스트의 전설', '980', '9,500만'],
    ['진정한 각성을 이룬 자', '910', '1억 2,000만'],
    ['크리쳐', '종결', '운명을 담는 재단사', '830', '5,400만'],
    ['오라', '종결', '초월한 폭풍의 기세', '720', '-']
  ]
  expect(cellTexts(accessoryTable())).toEqual(accessoryRows)

  await act(async () => roleChip('버퍼').click())

  expect(roleChip('버퍼').getAttribute('aria-pressed')).toBe('true')
  expect(cellTexts(enchantTable())).toEqual([
    ['무기', '종결', '뒤쫓는 자 제논 카드', '210', '6억 1,200만'],
    ['상의', '종결', '천해천 버퍼 상의 카드 (힘, 지능, 체력, 정신력 +210)', '232', '2억 3,300만']
  ])
  expect(cellTexts(accessoryTable())).toEqual(accessoryRows)
})

it('이름은 레전더리면 레전더리 색, 등급을 모르면 기본 글자색으로 보인다', async () => {
  await renderLoaded()
  await act(async () => roleChip('버퍼').click())

  expect(nameOf(enchantTable(), '뒤쫓는 자 제논 카드').classList).toContain('text-rarity-legendary')

  await act(async () => tierChip('준종결').click())

  expect(nameOf(enchantTable(), '혼돈의 천사 루치펠 카드').classList).toContain('text-fg')
})

it('마지막 업데이트는 마법부여와 칭호 묶음을 통틀어 가장 늦은 확인 시각으로 보인다', async () => {
  const item = (itemName: string, checkedAt: string | null) => ({
    itemName,
    itemId: null,
    itemRarity: null,
    iconPath: null,
    description: null,
    unitPrice: null,
    checkedAt,
    cost: null
  })
  server.use(
    http.get(LAB_ITEMS_URL, () =>
      HttpResponse.json({
        groups: [
          {
            category: 'WEAPON',
            role: 'dealer',
            tier: '종결',
            items: [item('합성 카드 1', '2026-11-26T05:20:00.000Z'), item('합성 카드 2', null)]
          },
          {
            category: 'TITLE',
            role: 'all',
            tier: '종결',
            items: [item('합성 칭호', '2026-11-26T05:35:00.000Z')]
          }
        ]
      } satisfies LabItemsResponse)
    )
  )
  await render()

  const note = container.querySelector('[data-testid="page-note"]')!
  await vi.waitFor(() => expect(note.textContent).toBe('마지막 업데이트 5분 전'))
  expect(note.querySelector('time')?.getAttribute('datetime')).toBe('2026-11-26T05:35:00.000Z')
})

it('받는 중에는 역할 칩 아래에 뼈대를 두고 표는 그리지 않는다', async () => {
  server.use(labItemsHandlers.loading)
  await render()

  expect(roleChip('딜러')).toBeDefined()
  expect(container.querySelector('[aria-busy="true"] .skeleton')).not.toBeNull()
  expect(container.querySelector('table')).toBeNull()
})

it('개발 사이트에서도 받지 못하면 역할 칩 아래에 오류 한 줄을 보인다', async () => {
  developmentSite.isDevelopmentSite = true
  server.use(labItemsHandlers.failure)
  await render()

  await vi.waitFor(() =>
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      '마법부여 카드를 받지 못했습니다.'
    )
  )
  expect(roleChip('딜러')).toBeDefined()
  expect(container.querySelector('table')).toBeNull()
})

it('일반 사이트에서 묶음이 없으면 역할 칩 없이 카드가 없다는 한 줄만 보인다', async () => {
  server.use(labItemsHandlers.empty)
  await render()

  await vi.waitFor(() => expect(container.textContent).toContain('마법부여 카드가 없습니다.'))
  expect(container.querySelector('[aria-label="역할"]')).toBeNull()
  expect(container.querySelector('table')).toBeNull()
})

it('개발 사이트에서 받은 묶음이 비어 있으면 역할별 가격 예시를 날짜와 함께 보인다', async () => {
  developmentSite.isDevelopmentSite = true
  server.use(labItemsHandlers.empty)
  await renderList()

  await vi.waitFor(() => expect(container.querySelector('table')).not.toBeNull())
  expect(container.textContent).toContain('2026. 12. 22. 기준 가격 예시')
  expect(cellTexts(enchantTable())[0]).toEqual(['무기', '종결', '더 파이퍼 카드', '210', '385만'])
  expect(goldTotal()).toBeUndefined()
  expect(container.textContent).not.toContain('마지막 업데이트')

  await act(async () => roleChip('버퍼').click())
  await act(async () => tierChip('준종결').click())

  expect(cellTexts(enchantTable())[0]).toEqual([
    '무기',
    '준종결',
    '뒤얽힌 사념 : 종언 카드',
    '196',
    '2만 7,777'
  ])
})

it('개발 사이트에서도 서버가 준 묶음이 있으면 그 카드와 총 가격을 보인다', async () => {
  developmentSite.isDevelopmentSite = true
  await renderLoaded()

  expect(cellTexts(enchantTable())[0]).toEqual([
    '무기',
    '종결',
    '멸절의 폭룡왕 바칼 카드',
    '210',
    '14억 8,000만'
  ])
  expect(container.textContent).not.toContain('가격 예시')
  expect(goldTotalText()).toBe('18억 9,700만')
})

function exchangedItems(): LabItemsResponse {
  return {
    groups: [
      {
        category: 'WEAPON',
        role: 'dealer',
        tier: '종결',
        items: [
          {
            itemName: '합성 보주',
            itemId: 'synthetic-orb',
            itemRarity: '유니크',
            iconPath: null,
            description: null,
            unitPrice: null,
            checkedAt: null,
            cost: {
              currencyName: '합성 주화',
              description: '합성 설명\n둘째 줄',
              count: 5,
              iconPath: LAB_CURRENCY_ICON_PATH
            }
          },
          {
            itemName: '합성 카드',
            itemId: null,
            itemRarity: null,
            iconPath: null,
            description: null,
            unitPrice: null,
            checkedAt: null,
            cost: {
              currencyName: '합성 동전',
              description: null,
              count: 2,
              iconPath: LAB_CURRENCY_ICON_PATH
            }
          }
        ]
      }
    ]
  }
}

async function renderExchanged(requestedItemIds: string[]): Promise<void> {
  server.use(
    http.get(ITEM_DETAIL_URL, ({ params }) => {
      const itemId = String(params.itemId)
      requestedItemIds.push(itemId)

      return HttpResponse.json(storyItemDetail(itemId))
    }),
    http.get(LAB_ITEMS_URL, () => HttpResponse.json(exchangedItems()))
  )
  await renderList()
  await vi.waitFor(() => expect(container.querySelector('table')).not.toBeNull())
}

// Base UI Tooltip은 trigger의 mouseenter, mouseleave를 직접 듣는다.
async function hover(element: Element): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new MouseEvent('mouseenter'))
  })
}

async function leave(element: Element): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new MouseEvent('mouseleave'))
  })
}

function currencyIconOf(itemName: string): HTMLImageElement {
  return nameOf(enchantTable(), itemName).closest('tr')!.querySelector('td:last-child img')!
}

function openTooltips(): string[] {
  return [...document.querySelectorAll('.tooltip-item')].map((box) => box.textContent ?? '')
}

it('itemId가 있는 아이템 이름에 마우스를 올리면 그 아이템 정보를 tooltip으로 보이고, itemId가 없는 줄에는 tooltip이 없다', async () => {
  const requestedItemIds: string[] = []
  await renderExchanged(requestedItemIds)

  await hover(nameOf(enchantTable(), '합성 카드').parentElement!)
  expect(openTooltips()).toEqual([])

  await hover(nameOf(enchantTable(), '합성 보주').parentElement!)

  await vi.waitFor(() => expect(document.body.textContent).toContain('레벨제한115'))
  expect(requestedItemIds).toEqual(['synthetic-orb'])
})

it('재화 아이콘에 마우스를 올리면 아이템 정보를 받지 않고 재화 이름과 설명을 보이며, 설명이 없으면 이름만 보인다', async () => {
  const requestedItemIds: string[] = []
  await renderExchanged(requestedItemIds)

  await hover(currencyIconOf('합성 보주'))

  expect(openTooltips()).toEqual(['합성 주화합성 설명\n둘째 줄'])
  const box = document.querySelector('.tooltip-item')!
  expect(box.querySelector('img')).toBeNull()

  await leave(currencyIconOf('합성 보주'))
  await vi.waitFor(() => expect(openTooltips()).toEqual([]))
  await hover(currencyIconOf('합성 카드'))

  expect(openTooltips()).toEqual(['합성 동전'])
  expect(requestedItemIds).toEqual([])
})

it('올린 아이콘이 있으면 Neople 아이콘 대신 같은 origin의 /api 주소로 그리고, 이름과 테두리는 합친 등급 색이다', async () => {
  const iconPath = '/lab/item-icon?itemName=x&v=1'
  server.use(
    http.get(LAB_ITEMS_URL, () =>
      HttpResponse.json({
        groups: [
          {
            category: 'TITLE',
            role: 'all',
            tier: '종결',
            items: [
              {
                itemName: '합성 칭호',
                itemId: 'synthetic-title',
                itemRarity: '유니크',
                iconPath,
                description: null,
                unitPrice: 100,
                checkedAt: null,
                cost: null
              }
            ]
          }
        ]
      } satisfies LabItemsResponse)
    )
  )
  await renderList()
  await vi.waitFor(() => expect(container.querySelector('table')).not.toBeNull())

  const name = nameOf(accessoryTable(), '합성 칭호')
  const icon = name.parentElement!.querySelector('img')!

  expect(icon.getAttribute('src')).toBe(`/api${iconPath}`)
  expect(icon.classList).toContain('text-rarity-unique')
  expect(name.classList).toContain('text-rarity-unique')
})

it('itemId가 없고 운영 화면에서 넣은 상세가 있는 아이템은 아이템 정보를 받지 않고 툴팁에 아이콘 없이 등급, 레벨제한, 종류, 부위, 강조한 옵션 줄, 설명을 보인다', async () => {
  const requestedItemIds: string[] = []
  const iconPath = '/lab/item-icon?itemName=y&v=2'
  server.use(
    http.get(ITEM_DETAIL_URL, ({ params }) => {
      requestedItemIds.push(String(params.itemId))

      return HttpResponse.json(storyItemDetail(String(params.itemId)))
    }),
    http.get(LAB_ITEMS_URL, () =>
      HttpResponse.json({
        groups: [
          {
            category: 'WEAPON',
            role: 'dealer',
            tier: '종결',
            items: [
              {
                itemName: '합성 상자',
                itemId: null,
                itemRarity: '유니크',
                iconPath,
                description: '합성 설명\n둘째 줄',
                unitPrice: null,
                checkedAt: null,
                cost: null,
                tooltip: {
                  typeDetail: '합성 재료',
                  availableLevel: 115,
                  fame: 232,
                  card: {
                    slots: ['무기', '보조장비'],
                    enchants: [
                      {
                        upgrade: 0,
                        status: [
                          { name: '모든 속성 강화', value: '13' },
                          { name: '힘', value: '90' }
                        ],
                        reinforceSkill: []
                      },
                      {
                        upgrade: 1,
                        status: [{ name: '모든 속성 강화', value: '15' }],
                        reinforceSkill: []
                      }
                    ]
                  }
                }
              }
            ]
          }
        ]
      } satisfies LabItemsResponse)
    )
  )
  await renderList()
  await vi.waitFor(() => expect(container.querySelector('table')).not.toBeNull())

  await hover(nameOf(enchantTable(), '합성 상자').parentElement!)

  const box = document.querySelector('.tooltip-item')!
  const rows = [...box.querySelectorAll('[data-card-option]')]
  const lines = rows.map((row) => [...row.children].map((cell) => cell.textContent).join(' '))
  const emphasized = rows
    .filter((row) => row.firstElementChild?.hasAttribute('data-emphasized'))
    .map((row) => row.firstElementChild?.textContent)
  const name = box.querySelector('b')!
  expect(box.querySelector('img')).toBeNull()
  expect(name.textContent).toBe('합성 상자')
  expect(name.dataset.rarity).toBe('unique')
  for (const text of ['유니크', '레벨제한115', '합성 재료']) {
    expect(box.textContent).toContain(text)
  }
  expect(box.textContent).not.toContain('모험가 명성')
  expect(box.querySelector('[data-card-slots]')?.textContent).toBe('무기, 보조장비')
  expect(lines).toEqual(['모든 속성 강화 15', '올스탯 90'])
  expect(emphasized).toEqual(['모든 속성 강화'])
  expect(box.textContent).toContain('합성 설명\n둘째 줄')
  expect(requestedItemIds).toEqual([])
})

it('카드에 마우스를 올리면 아이템 정보 tooltip에 라벨 없는 부여 부위와 공격력처럼 묶은 옵션마다 가장 높은 강화 단계의 값 하나를 명성 없이 보이고, 카드가 아니면 보이지 않는다', async () => {
  server.use(itemDetailHandlers.detail)
  await renderLoaded()
  const card = nameOf(enchantTable(), '멸절의 폭룡왕 바칼 카드').parentElement!

  await hover(card)

  await vi.waitFor(() =>
    expect(document.querySelector('.tooltip-item [data-card-slots]')?.textContent).toBe('무기')
  )

  const rows = [...document.querySelectorAll('.tooltip-item [data-card-option]')]
  const lines = rows.map((row) => [...row.children].map((cell) => cell.textContent).join(' '))
  const emphasized = rows
    .filter((row) => row.firstElementChild?.hasAttribute('data-emphasized'))
    .map((row) => row.firstElementChild?.textContent)

  expect(document.querySelector('.tooltip-item')?.textContent).not.toContain('모험가 명성')
  expect(lines).toEqual(['모든 속성 강화 15', '공격력 30'])
  expect(emphasized).toEqual(['모든 속성 강화'])

  await leave(card)
  await vi.waitFor(() => expect(document.querySelector('.tooltip-item')).toBeNull())
  await hover(nameOf(accessoryTable(), '프로스트의 전설').parentElement!)

  await vi.waitFor(() => expect(document.body.textContent).toContain('레벨제한115'))
  expect(document.querySelector('.tooltip-item [data-card-slots]')).toBeNull()
  expect(document.querySelector('.tooltip-item [data-card-option]')).toBeNull()
})

it('카드 옵션 강조는 고른 역할을 따라, 딜러 탭은 속성 강화를, 버퍼 탭은 올스탯 묶음을 이름과 값 모두 강조한다', async () => {
  const itemId = 'synthetic-dual-card'
  const card = (role: 'dealer' | 'buffer') => ({
    category: 'WEAPON' as const,
    role,
    tier: '종결' as const,
    items: [
      {
        itemName: '합성 양용 카드',
        itemId,
        itemRarity: '유니크',
        iconPath: null,
        description: null,
        unitPrice: 100,
        checkedAt: null,
        cost: null
      }
    ]
  })

  server.use(
    http.get(LAB_ITEMS_URL, () => {
      const groups = [card('dealer'), card('buffer')]

      return HttpResponse.json({ groups } satisfies LabItemsResponse)
    }),
    http.get(ITEM_DETAIL_URL, () =>
      HttpResponse.json({
        ...storyItemDetail(itemId),
        card: {
          slots: ['무기'],
          enchants: [
            {
              upgrade: 0,
              status: [
                { name: '힘', value: '100' },
                { name: '모든 속성 강화', value: '10' }
              ],
              reinforceSkill: []
            }
          ]
        }
      })
    )
  )
  await renderList()
  await vi.waitFor(() => expect(container.querySelector('table')).not.toBeNull())

  const emphasizedCells = async () => {
    const name = nameOf(enchantTable(), '합성 양용 카드').parentElement!

    await hover(name)
    await vi.waitFor(() =>
      expect(document.querySelector('.tooltip-item [data-card-option]')).not.toBeNull()
    )

    const cells = [...document.querySelectorAll('.tooltip-item [data-card-option] > span')]
      .filter((cell) => cell.hasAttribute('data-emphasized'))
      .map((cell) => cell.textContent)

    await leave(name)
    await vi.waitFor(() => expect(document.querySelector('.tooltip-item')).toBeNull())

    return cells
  }

  expect(await emphasizedCells()).toEqual(['모든 속성 강화', '10'])

  await act(async () => roleChip('버퍼').click())

  expect(await emphasizedCells()).toEqual(['올스탯', '100'])
})

it('벨트 버퍼 준종결 묶음도 DB에 아이템이 있으면 버퍼 표에 보인다', async () => {
  server.use(
    http.get(LAB_ITEMS_URL, () =>
      HttpResponse.json({
        groups: [
          {
            category: 'WAIST',
            role: 'buffer',
            tier: '준종결',
            items: [
              {
                itemName: '합성 벨트 카드',
                itemId: null,
                itemRarity: null,
                iconPath: null,
                description: null,
                unitPrice: 300,
                checkedAt: null,
                cost: null
              }
            ]
          }
        ]
      } satisfies LabItemsResponse)
    )
  )
  await renderList()
  await vi.waitFor(() => expect(roleChip('버퍼')).toBeDefined())

  await act(async () => roleChip('버퍼').click())
  await act(async () => tierChip('준종결').click())

  await vi.waitFor(() =>
    expect(cellTexts(enchantTable())).toEqual([['벨트', '준종결', '합성 벨트 카드', '-', '300']])
  )
})

it('버퍼 탭에서 버퍼 카드에 마우스를 올리면 버프 패시브 스킬 줄을 가장 높은 강화 단계의 값과 함께 맨 위에 강조해 보인다', async () => {
  server.use(itemDetailHandlers.detail)
  await renderLoaded()
  await act(async () => roleChip('버퍼').click())
  await act(async () => tierChip('준종결').click())

  await hover(nameOf(enchantTable(), '합성 여신 카드').parentElement!)

  await vi.waitFor(() =>
    expect(document.querySelector('.tooltip-item [data-card-option]')).not.toBeNull()
  )

  const [buffRow] = document.querySelectorAll('.tooltip-item [data-card-option]')
  const cells = [...buffRow!.children]

  expect(cells.map((cell) => cell.textContent).join(' ')).toBe('버프 패시브 스킬 4')
  expect(cells[0]?.hasAttribute('data-emphasized')).toBe(true)
  expect(cells[1]?.hasAttribute('data-emphasized')).toBe(true)
})

it('API가 배럭 묶음을 주면 등급 열에 배럭으로 보인다', async () => {
  const item = (itemName: string, unitPrice: number) => ({
    itemName,
    itemId: null,
    itemRarity: null,
    iconPath: null,
    description: null,
    unitPrice,
    checkedAt: null,
    cost: null
  })
  server.use(
    http.get(LAB_ITEMS_URL, () =>
      HttpResponse.json({
        groups: [
          { category: 'WEAPON', role: 'dealer', tier: '준종결', items: [item('합성 카드', 200)] },
          {
            category: 'WEAPON',
            role: 'dealer',
            tier: '배럭',
            items: [item('합성 배럭 카드', 100_001_234)]
          }
        ]
      } satisfies LabItemsResponse)
    )
  )
  await renderList()
  await vi.waitFor(() => expect(container.textContent).toContain('종결 마법부여 카드가 없습니다.'))
  await act(async () => tierChip('배럭').click())

  expect(cellTexts(enchantTable())).toEqual([['무기', '배럭', '합성 배럭 카드', '-', '1억 1,234']])
})

type SamePerformanceItem = LabItemsResponse['groups'][number]['items'][number]

function samePerformanceItem(
  itemName: string,
  performanceKey: string | null,
  unitPrice: number | null,
  extra: Partial<SamePerformanceItem> = {}
): SamePerformanceItem {
  return {
    itemName,
    itemId: null,
    itemRarity: null,
    iconPath: null,
    description: null,
    unitPrice,
    checkedAt: null,
    cost: null,
    performanceKey,
    ...extra
  }
}

it('장비창은 매물과 교환 비용이 없으면 가장 최근에 거래된 칭호를 대표로 표시한다', async () => {
  server.use(
    http.get(LAB_ITEMS_URL, () =>
      HttpResponse.json({
        groups: [
          {
            category: 'TITLE',
            role: 'all',
            tier: '준종결',
            items: [
              samePerformanceItem('2027 한계를 정복한 자', null, null),
              samePerformanceItem('이전 칭호', null, null, {
                lastSale: { unitPrice: 1000000, soldDate: '2026-12-01' }
              }),
              samePerformanceItem('소년의 기억을 담은 책', null, null, {
                lastSale: { unitPrice: 8500000, soldDate: '2026-12-02' }
              })
            ]
          }
        ]
      } satisfies LabItemsResponse)
    )
  )
  await render()
  await act(async () => tierChip('준종결').click())

  await vi.waitFor(() => expect(slotOf('소년의 기억을 담은 책')).toBeDefined())
  expect(slotOf('소년의 기억을 담은 책').textContent).toContain('850만')
})

it('매물이 없는 카드의 마지막 거래가와 거래일을 표시하고 같은 성능의 가격 비교와 총 가격에 반영한다', async () => {
  const lastSale = { unitPrice: 35000000, soldDate: '2026-12-08' }

  server.use(
    http.get(LAB_ITEMS_URL, () =>
      HttpResponse.json({
        groups: [
          {
            category: 'WEAPON',
            role: 'dealer',
            tier: '종결',
            items: [
              samePerformanceItem('무기 카드 A', 'same', 40000000),
              samePerformanceItem('무기 카드 B', 'same', null, { lastSale })
            ]
          },
          {
            category: 'JACKET',
            role: 'dealer',
            tier: '종결',
            items: [samePerformanceItem('상의 카드', null, 50000000, { lastSale })]
          }
        ]
      } satisfies LabItemsResponse)
    )
  )
  await render()
  await vi.waitFor(() => expect(slotOf('무기 카드 A')).toBeDefined())

  expect(slotOf('무기 카드 A').textContent).toContain('4,000만')
  expect(goldTotalText()).toBe('8,500만')

  await hover(slotOf('무기 카드 A'))
  await vi.waitFor(() =>
    expect(document.querySelector('.tooltip-item')?.textContent).toContain(
      '무기 카드 B3,500만 (12/8 거래)'
    )
  )

  await act(async () => chipOf('보기', '리스트').click())

  expect(cellTexts(enchantTable())).toEqual([
    ['무기', '종결', '무기 카드 B', '-', '3,500만 (12/8 거래)'],
    ['상의', '종결', '상의 카드', '-', '5,000만']
  ])
  expect(goldTotalText()).toBe('8,500만')
})

function samePerformanceLines(): string[][] {
  return [...document.querySelectorAll('.tooltip-item > div:last-child > ul > li')].map((line) =>
    [...line.children].slice(1).map((cell) => cell.textContent ?? '')
  )
}

it('같은 묶음의 performanceKey가 같은 카드는 가장 싼 카드 한 줄로 보이고, 그 tooltip 아래에 나머지 카드를 응답 순서대로 이름과 가격으로 보인다', async () => {
  server.use(
    itemDetailHandlers.detail,
    http.get(LAB_ITEMS_URL, () =>
      HttpResponse.json({
        groups: [
          {
            category: 'WEAPON',
            role: 'dealer',
            tier: '종결',
            items: [
              samePerformanceItem('합성 카드 C', 'same', null),
              samePerformanceItem('합성 카드 A', 'same', 300),
              samePerformanceItem('합성 카드 B', 'same', 100, { itemId: 'synthetic-card' }),
              samePerformanceItem('합성 카드 D', null, 50),
              samePerformanceItem('합성 카드 E', null, 60)
            ]
          },
          {
            category: 'WEAPON',
            role: 'dealer',
            tier: '준종결',
            items: [samePerformanceItem('합성 카드 F', 'same', 10)]
          },
          {
            category: 'JACKET',
            role: 'dealer',
            tier: '종결',
            items: [samePerformanceItem('합성 카드 G', 'same', 20)]
          }
        ]
      } satisfies LabItemsResponse)
    )
  )
  await render()
  await vi.waitFor(() => expect(slotOf('합성 카드 D')).toBeDefined())

  expect(slotOf('합성 카드 D').textContent).toContain('+4')
  await act(async () => chipOf('보기', '리스트').click())

  expect(cellTexts(enchantTable())).toEqual([
    ['무기', '종결', '합성 카드 B', '-', '100'],
    ['합성 카드 D', '-', '50'],
    ['합성 카드 E', '-', '60'],
    ['상의', '종결', '합성 카드 G', '-', '20']
  ])

  await hover(nameOf(enchantTable(), '합성 카드 B').parentElement!)

  await vi.waitFor(() => expect(document.body.textContent).toContain('레벨제한115'))
  expect(samePerformanceLines()).toEqual([
    ['합성 카드 C', '-'],
    ['합성 카드 A', '300']
  ])

  await leave(nameOf(enchantTable(), '합성 카드 B').parentElement!)
  await vi.waitFor(() => expect(openTooltips()).toEqual([]))
  await hover(nameOf(enchantTable(), '합성 카드 D').parentElement!)
  await hover(nameOf(enchantTable(), '합성 카드 G').parentElement!)

  expect(openTooltips()).toEqual([])
})

it('같은 성능 재화 아이템은 재화 개수가 가장 작은 아이템 한 줄로 보이고, 운영 화면에서 넣은 상세 아래의 나머지 가격은 표처럼 개수와 재화 아이콘이다', async () => {
  const cost = (count: number) => ({
    currencyName: '합성 주화',
    description: null,
    count,
    iconPath: LAB_CURRENCY_ICON_PATH
  })
  const tooltip = { typeDetail: '합성 재료', availableLevel: 115, fame: null, card: null }
  server.use(
    http.get(LAB_ITEMS_URL, () =>
      HttpResponse.json({
        groups: [
          {
            category: 'WEAPON',
            role: 'dealer',
            tier: '종결',
            items: [
              samePerformanceItem('합성 보주 A', 'same', null, { cost: cost(5), tooltip }),
              samePerformanceItem('합성 보주 B', 'same', null, { cost: cost(2), tooltip })
            ]
          }
        ]
      } satisfies LabItemsResponse)
    )
  )
  await render()
  await vi.waitFor(() => expect(slotOf('합성 보주 B')).toBeDefined())
  expect(slotOf('합성 보주 B').querySelector('img[alt="합성 주화"]')).not.toBeNull()

  await act(async () => chipOf('보기', '리스트').click())
  await vi.waitFor(() => expect(container.querySelector('table')).not.toBeNull())

  expect(cellTexts(enchantTable())).toEqual([['무기', '종결', '합성 보주 B', '-', '2']])

  await hover(nameOf(enchantTable(), '합성 보주 B').parentElement!)

  expect(document.body.textContent).toContain('레벨제한115')
  expect(samePerformanceLines()).toEqual([['합성 보주 A', '5']])

  const price = document.querySelector('.tooltip-item > div:last-child > ul > li')!
    .lastElementChild!
  expect(price.querySelector('img')?.getAttribute('alt')).toBe('합성 주화')
})

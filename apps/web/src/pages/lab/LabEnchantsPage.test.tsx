// @vitest-environment jsdom
import { HttpResponse, http } from 'msw'
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AccountSessionProvider } from '#entities/account'
import { useFavoriteCharacterStore } from '#features/favorite-character'
import { useRecentCharacterStore } from '#features/recent-characters'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { PageNoteTarget } from '#shared/ui/page-note-target'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { itemDetailHandlers } from '#widgets/item-tooltip/api/item-detail.handlers'
import { adventureHandlers } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { bufferComparisonHandlers, comparisonHandlers } from './api/enchant-comparison.handlers'
import { characterHandlers } from './api/enchant-character.handlers'
import { LAB_ITEM_ICON_PATH, labItemsFixture } from './api/lab-items.fixture'
import { accessoryDetailHandlers, LAB_ITEMS_URL, labItemsHandlers } from './api/lab-items.handlers'
import type { LabItemsResponse } from './api/useLabItems'
import { LabEnchantsPage } from './LabEnchantsPage'

const developmentSite = vi.hoisted(() => ({ isDevelopmentSite: false }))
vi.mock('#shared/config/development-site', () => developmentSite)

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  server.use(adventureHandlers.guest, ...characterHandlers)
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
  useRecentCharacterStore.setState({ recentCharacters: [] })
  useFavoriteCharacterStore.setState({ favoriteCharacters: [] })
  container.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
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
          <AccountSessionProvider>
            <Screen />
          </AccountSessionProvider>
        </TestRouter>
      </TestQueryClient>
    )
  )
}

function chipOf(group: string, label: string): HTMLButtonElement {
  return [...container.querySelectorAll<HTMLButtonElement>(`[aria-label="${group}"] button`)].find(
    (button) => button.textContent === label
  )!
}

function roleChip(label: string): HTMLButtonElement {
  return chipOf('역할', label)
}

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

it('받는 중에는 화면 구조에 맞춘 뼈대를 보이고 변경한 역할로 견적을 표시한다', async () => {
  const { promise, resolve } = Promise.withResolvers<LabItemsResponse>()
  server.use(http.get(LAB_ITEMS_URL, async () => HttpResponse.json(await promise)))
  await render()

  const loading = container.querySelector('[aria-busy="true"]')!
  expect(loading.firstElementChild?.getAttribute('aria-hidden')).toBe('true')
  expect(
    container.querySelector('[aria-hidden="true"].character-picker-trigger .skeleton-text')
  ).not.toBeNull()
  expect(
    container.querySelectorAll('[aria-hidden="true"].lab-enchants-presets .lab-enchants-preset')
  ).toHaveLength(3)
  expect(loading.querySelectorAll('.lab-enchants-comparison tbody tr')).toHaveLength(3)
  expect(loading.querySelector('.lab-enchants-summary .skeleton-text')).not.toBeNull()
  const slotGroups = [...loading.querySelectorAll('.lab-enchants-group')]
  expect(slotGroups.map((group) => group.querySelectorAll('.lab-enchants-row').length)).toEqual([
    5, 4, 3, 3
  ])
  expect([...container.querySelectorAll('button, input, [tabindex]')]).toEqual([
    roleChip('딜러'),
    roleChip('버퍼')
  ])
  expect(container.querySelector('[aria-label="예상 견적"]')).toBeNull()

  await click(roleChip('버퍼'))
  expect(roleChip('버퍼').getAttribute('aria-pressed')).toBe('true')
  expect(loading.querySelectorAll('.lab-enchants-comparison tbody tr')).toHaveLength(2)

  resolve(labItemsFixture.items)
  await vi.waitFor(() => expect(container.querySelector('[aria-label="예상 견적"]')).not.toBeNull())
  expect(container.querySelector('[aria-busy="true"]')).toBeNull()
  expect(control('핵심 옵션').textContent).toContain('버프 패시브 스킬')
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
  expect(container.querySelector('[aria-label="예상 견적"]')).toBeNull()
})

it('일반 사이트에서 묶음이 없으면 역할 칩 없이 카드가 없다는 한 줄만 보인다', async () => {
  server.use(labItemsHandlers.empty)
  await render()

  await vi.waitFor(() => expect(container.textContent).toContain('마법부여 카드가 없습니다.'))
  expect(container.querySelector('[aria-label="역할"]')).toBeNull()
  expect(container.querySelector('[aria-label="예상 견적"]')).toBeNull()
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

function control(label: string) {
  return document.querySelector<HTMLElement>(`[aria-label="${label}"]`)!
}

function button(text: string) {
  return [...container.querySelectorAll('button')].find((node) => node.textContent === text)!
}

function preset(name: string) {
  return [...control('등급 프리셋').querySelectorAll('button')].find((node) =>
    node.textContent.startsWith(name)
  )!
}

function summary() {
  return control('예상 견적').textContent
}

async function click(element: HTMLElement) {
  await act(async () => element.click())
}

async function setTier(slot: string, tier: string) {
  await click(control(`${slot} 등급`))
  const option = () =>
    [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
      (node) => node.textContent === tier
    )
  await vi.waitFor(() => expect(option()).toBeDefined())
  await click(option()!)
}

async function renderLoaded() {
  server.use(labItemsHandlers.items)
  await render()
  await vi.waitFor(() => expect(control('예상 견적')).not.toBeNull())
}

it('매물과 최근 거래 금액을 더해 역할별 프리셋, 장비와 칭호 묶음 소계를 보인다', async () => {
  await renderLoaded()
  expect(preset('종결').textContent).toBe('종결19억 550만')
  expect(preset('준종결').textContent).toBe('준종결4,150만')
  expect(summary()).toBe(
    '총 예상 비용5부위19억 550만마법부여17억 4,800만칭호, 크리쳐, 오라1억 5,750만'
  )
  expect(control('방어구').textContent).toContain('최종 데미지 증가 +3%')
  expect(control('칭호, 크리쳐, 오라').textContent).toContain('850만최근 거래 11/25')
  await click(roleChip('버퍼'))
  expect(summary()).toContain('5부위10억 250만')
  expect(preset('준종결').textContent).toBe('준종결1억 3,900만')
  await click(preset('배럭'))
  expect(container.textContent).toContain('배럭 마법부여 카드가 없습니다.')
  await click(preset('준종결'))
  expect(summary()).toContain('2부위1억 3,900만')
})

it('그룹과 부위별 체크, 등급 변경, 초기화에 따라 금액과 교환 재화가 바뀐다', async () => {
  await renderLoaded()
  const group = control('칭호, 크리쳐, 오라 전체 선택')
  await click(control('칭호 견적 포함'))
  expect(group.getAttribute('aria-checked')).toBe('mixed')
  expect(summary()).toContain('4부위18억 1,050만')
  expect(summary()).not.toContain('-9,500만')
  await click(group)
  expect(summary()).toContain('5부위19억 550만')
  await click(group)
  expect(summary()).toContain('2부위17억 4,800만')
  expect(control('오라 견적 포함').getAttribute('aria-checked')).toBe('false')
  await setTier('무기', '준종결')
  expect(summary()).toContain('2부위2억 6,800만')
  expect(summary()).not.toContain('-16억 3,750만')
  expect(summary()).toContain('합성 교환 주화 5')
  expect(button('합성 무기 보주').querySelector('img')?.getAttribute('src')).toBe(
    '/api' + LAB_ITEM_ICON_PATH
  )
  expect(control('무기, 악세서리').textContent).toContain('모든 속성 강화 +15')
  await click(control('무기 견적 포함'))
  expect(summary()).not.toContain('합성 교환 주화')
  await click(button('초기화'))
  expect(summary()).toContain('5부위19억 550만')
  expect(button('초기화')).toBeUndefined()
})

it('같은 성능의 후보를 묶고 선택 즉시 해당 아코디언만 접고 총액을 갱신한다', async () => {
  const response: LabItemsResponse = structuredClone(labItemsFixture.items)
  const weapons = response.groups.find(
    (group) => group.category === 'WEAPON' && group.tier === '종결' && group.role === 'dealer'
  )!
  weapons.items.splice(1, 0, samePerformanceItem('다른 성능 카드', 'different', 2_100_000_000))
  server.use(http.get(LAB_ITEMS_URL, () => HttpResponse.json(response)))
  await render()
  await vi.waitFor(() => expect(control('무기 후보 4개')).not.toBeNull())
  const weapon = control('무기 후보 4개')
  const title = control('칭호 후보 2개')
  await click(title)
  await click(weapon)
  const group = control('무기, 악세서리')
  const lists = [...group.querySelectorAll('ul')].map((list) =>
    [...list.querySelectorAll('li')].map((item) => item.querySelector('button')?.textContent)
  )
  expect(lists).toEqual([
    ['멸절의 폭룡왕 바칼 카드', '합성 무기 카드', '합성 에픽 무기 카드'],
    ['다른 성능 카드']
  ])
  expect(group.textContent).toContain('최저가')
  expect(group.textContent).toContain('+4,000만')
  await click(button('합성 무기 카드'))
  expect(weapon.getAttribute('aria-expanded')).toBe('false')
  expect(title.getAttribute('aria-expanded')).toBe('true')
  expect(summary()).toContain('5부위19억 4,550만')
  expect(summary()).not.toContain('+4,000만')
  expect(group.textContent).toContain('15억 2,000만')
  await click(button('초기화'))
  expect(summary()).toContain('5부위19억 550만')
  expect(button('멸절의 폭룡왕 바칼 카드')).toBeDefined()
})

it.each([
  { screen: '모바일', mobile: true },
  { screen: 'PC', mobile: false }
])('$screen 화면에서 부위 등급 선택 방식과 선택한 아이템을 확인한다', async ({ mobile }) => {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), {
      matches: mobile && query === '(width < 768px)',
      media: query,
      onchange: null
    })
  )
  await renderLoaded()
  const trigger = control('무기 등급')
  await click(trigger)
  await vi.waitFor(() => expect(document.querySelector('[role="listbox"]')).not.toBeNull())
  const list = document.querySelector('[role="listbox"]')!
  expect(trigger.getAttribute('aria-expanded')).toBe('true')
  expect(list.closest('[data-sheet-panel]') !== null).toBe(mobile)
  const option = [...list.querySelectorAll<HTMLElement>('[role="option"]')].find(
    (node) => node.textContent === '준종결'
  )!
  await click(option)
  await vi.waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'))
  expect(trigger.textContent).toBe('준종결')
  expect(button('합성 무기 보주')).toBeDefined()
})

it('모바일에서는 부위 아래를 펼치지 않고 시트에서 후보를 선택하면 견적을 갱신하고 닫는다', async () => {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), {
      matches: query === '(width < 768px)',
      media: query,
      onchange: null
    })
  )
  await renderLoaded()
  const trigger = control('무기 후보 3개')
  await click(trigger)
  await click(
    document.querySelector<HTMLButtonElement>('[role="dialog"] button[aria-label="닫기"]')!
  )
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
  expect(button('멸절의 폭룡왕 바칼 카드')).toBeDefined()
  await click(trigger)
  const sheet = document.querySelector('[role="dialog"]')!
  expect(sheet.textContent).toContain('무기 후보 3개')
  expect(button('합성 무기 카드')).toBeUndefined()
  const candidate = [...sheet.querySelectorAll('button')].find(
    (node) => node.textContent === '합성 무기 카드'
  )!
  await click(candidate)
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
  expect(button('합성 무기 카드')).toBeDefined()
  expect(summary()).toContain('5부위19억 4,550만')
})

it('매물이 없으면 가장 최근 거래를 고르고, 교환 재화와 거래가가 함께 있으면 재화만 센다', async () => {
  const lastSale = { soldDate: '2026-12-01', unitPrice: 1_000_000 }
  const cost = { currencyName: '주화', count: 8, iconPath: '/icon', description: null }
  server.use(
    http.get(LAB_ITEMS_URL, () =>
      HttpResponse.json({
        groups: [
          {
            category: 'TITLE',
            role: 'all',
            tier: '종결',
            items: [
              samePerformanceItem('최근 칭호', null, null, {
                lastSale: { soldDate: '2026-12-02', unitPrice: 8_500_000 }
              }),
              samePerformanceItem('이전 칭호', null, null, { lastSale })
            ]
          },
          {
            category: 'WEAPON',
            role: 'dealer',
            tier: '종결',
            items: [
              samePerformanceItem('교환 카드', 'a', null, { lastSale, cost }),
              samePerformanceItem('할인 카드', 'a', null, { cost: { ...cost, count: 5 } })
            ]
          },
          {
            category: 'JACKET',
            role: 'dealer',
            tier: '종결',
            items: [samePerformanceItem('상의 카드', null, null, { cost, lastSale })]
          }
        ]
      } satisfies LabItemsResponse)
    )
  )
  await render()
  await vi.waitFor(() => expect(button('최근 칭호')).toBeDefined())
  expect(button('할인 카드')).toBeDefined()
  expect(summary()).toContain('3부위850만')
  expect(summary()).toContain('주화 13')
  await click(control('무기 후보 2개'))
  await click(button('교환 카드'))
  expect(summary()).toContain('주화 16')
  expect(summary()).toContain('3부위850만')
})

it.each(['프로스트의 전설', '멸절의 폭룡왕 바칼 카드', '합성 무기 보주'])(
  '좁은 화면에서 %s의 상세 툴팁은 위나 아래에 열린다',
  async (name) => {
    vi.stubGlobal('matchMedia', (query: string) =>
      Object.assign(new EventTarget(), { matches: true, media: query, onchange: null })
    )
    server.use(...accessoryDetailHandlers, itemDetailHandlers.detail)
    await renderLoaded()
    if (name === '합성 무기 보주') {
      await click(preset('준종결'))
    }
    await act(async () => button(name).dispatchEvent(new MouseEvent('mouseenter')))
    await vi.waitFor(() => {
      const tooltip = document.querySelector('.tooltip-item')?.closest('[data-side]')
      expect(['top', 'bottom']).toContain(tooltip?.getAttribute('data-side'))
      expect(tooltip?.textContent).toContain(name)
    })
  }
)

it('개발 사이트에서 목록이 비었을 때만 예시 가격과 날짜를 보인다', async () => {
  developmentSite.isDevelopmentSite = true
  server.use(labItemsHandlers.empty)
  await render()
  await vi.waitFor(() => expect(container.textContent).toContain('2026. 12. 22. 기준 가격 예시'))
  expect(button('더 파이퍼 카드')).toBeDefined()
  await click(roleChip('버퍼'))
  await click(preset('준종결'))
  expect(button('뒤얽힌 사념 : 종언 카드')).toBeDefined()
})

async function openPicker() {
  await click(button('전체 서버캐릭터 불러오기'))
  await vi.waitFor(() => expect(control('캐릭터 이름')).not.toBeNull())
}

function cards() {
  return [
    ...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] li button.character-card')
  ]
}

async function searchCharacter(name: string) {
  const field = control('캐릭터 이름')
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, name)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await click(control('검색'))
}

it('좁은 화면에서 선택한 캐릭터를 카드에 표시하고 해제하면 검색을 다시 열 수 있다', async () => {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), {
      matches: query === '(width < 768px)',
      media: query,
      onchange: null
    })
  )
  await renderLoaded()
  const picker = button('전체 서버캐릭터 불러오기')
  expect(
    picker.compareDocumentPosition(control('역할')) & Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy()
  expect(
    picker.compareDocumentPosition(control('등급 프리셋')) & Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy()
  await openPicker()
  await searchCharacter('캐릭터4')

  const detail = () => control('캐릭터4 캐릭터 상세 (새 탭)')
  await vi.waitFor(() => expect(detail()).not.toBeNull())
  expect(detail().getAttribute('href')).toBe('/c/casillas/story-character-4')
  expect(detail().getAttribute('target')).toBe('_blank')
  const selected = control('선택한 캐릭터')
  expect(selected.querySelector('img')?.getAttribute('src')).toContain(
    '/casillas/characters/story-character-4'
  )
  expect(selected.textContent).toContain('캐릭터4')
  expect(selected.textContent).toContain('크루세이더')
  expect(selected.textContent).toContain('카시야스')
  expect(selected.textContent).toContain('125,689')
  expect(selected.textContent).toContain('보유 3업그레이드 1미부여 1')
  expect(button('전체 서버다른 캐릭터 검색')).toBeUndefined()
  expect(button('전체 서버캐릭터 불러오기')).toBeUndefined()

  await click(control('해제'))
  expect(control('선택한 캐릭터')).toBeNull()
  expect(summary()).toContain('총 예상 비용')
  expect(document.activeElement).toBe(button('전체 서버캐릭터 불러오기'))
  await openPicker()
})

it('비로그인 검색에서 여러 서버의 결과를 고르면 역할과 장착 상태에 따라 추가 비용을 계산한다', async () => {
  server.use(...characterHandlers)
  await renderLoaded()
  await openPicker()
  expect(document.body.textContent).toContain('캐릭터 이름을 검색해 주세요')
  await searchCharacter('없음')
  await vi.waitFor(() => expect(document.body.textContent).toContain('검색 결과가 없어요'))
  await searchCharacter('캐릭터')
  await vi.waitFor(() => expect(cards()).toHaveLength(12))
  await click(cards()[3]!)
  await vi.waitFor(() => expect(summary()).toContain('추가 예상 비용2부위6억 6,600만'))
  expect(roleChip('버퍼').getAttribute('aria-pressed')).toBe('true')
  expect(control('선택한 캐릭터').textContent).toContain('보유 3업그레이드 1미부여 1')
  expect(control('상의 견적 포함').getAttribute('aria-checked')).toBe('false')
  expect(control('방어구').textContent).toContain('보유 중')
  expect(control('무기, 악세서리').textContent).toContain('현재 준종결')
  expect(control('칭호, 크리쳐, 오라').textContent).toContain('미부여')
  await setTier('무기', '준종결')
  expect(summary()).toContain('1부위5,400만')
  await click(button('초기화'))
  expect(summary()).toContain('2부위6억 6,600만')
  await click(preset('준종결'))
  expect(summary()).toContain('0부위0')
  await click(button('해제'))
  expect(summary()).toContain('총 예상 비용2부위1억 3,900만')
})

it('인증 모험단에서 삭제한 캐릭터를 빼고 12개씩 보여 주며 다음 페이지에서 선택할 수 있다', async () => {
  server.use(adventureHandlers.member, adventureHandlers.single, ...characterHandlers)
  await renderLoaded()
  await openPicker()
  await vi.waitFor(() => expect(cards()).toHaveLength(12))
  expect(cards()[0]?.textContent).toContain('캐릭터2')
  await click(control('마지막 페이지'))
  expect(cards()).toHaveLength(1)
  expect(cards()[0]?.textContent).toContain('캐릭터14')
  await click(cards()[0]!)
  await vi.waitFor(() => expect(control('선택한 캐릭터')?.textContent).toContain('캐릭터14'))
  expect(summary()).toContain('추가 예상 비용2부위6억 6,600만')
})

it('이름이 일치하는 한 명을 바로 불러오고 등급을 알 수 없는 장착 옵션은 견적에 남긴다', async () => {
  server.use(...characterHandlers)
  await renderLoaded()
  await openPicker()
  await searchCharacter('캐릭터1')
  await vi.waitFor(() => expect(summary()).toContain('추가 예상 비용2부위17억 4,800만'))
  expect(control('크리쳐 견적 포함').getAttribute('aria-checked')).toBe('false')
  expect(control('무기 견적 포함').getAttribute('aria-checked')).toBe('true')
  expect(control('무기, 악세서리').textContent).toContain('현재 올스탯 +100')
  expect(control('선택한 캐릭터').textContent).toContain('보유 3업그레이드 2')
})

it('상세 정보를 받지 못하면 기존 견적을 유지하고 다시 검색할 수 있다', async () => {
  server.use(
    http.get(`${API_BASE_URL}/characters/cain/story-character-1`, () => HttpResponse.error()),
    ...characterHandlers
  )
  await renderLoaded()
  await openPicker()
  await searchCharacter('캐릭터1')
  await vi.waitFor(() => expect(document.body.textContent).toContain('캐릭터를 불러오지 못했어요'))
  expect(summary()).toContain('총 예상 비용5부위19억 550만')
  await searchCharacter('캐릭터4')
  await vi.waitFor(() => expect(summary()).toContain('추가 예상 비용2부위6억 6,600만'))
})

it('개발 사이트에서 받은 가격이 있으면 예시 대신 받은 카드와 합계를 표시한다', async () => {
  developmentSite.isDevelopmentSite = true
  await renderLoaded()
  expect(button('멸절의 폭룡왕 바칼 카드')).toBeDefined()
  expect(summary()).toContain('5부위19억 550만')
  expect(container.textContent).not.toContain('가격 예시')
  expect(button('더 파이퍼 카드')).toBeUndefined()
})

it('스탯이 같아도 버프 패시브 레벨이 낮으면 추가 비용에 포함하고 목표 레벨이면 제외한다', async () => {
  const countOptionsRequests = vi.fn()
  server.use(
    http.get(`${API_BASE_URL}/lab/enchant-options`, () => {
      countOptionsRequests()
    }),
    ...characterHandlers
  )
  await renderLoaded()
  await openPicker()
  expect(countOptionsRequests).toHaveBeenCalledTimes(1)
  await searchCharacter('캐릭터9')
  await vi.waitFor(() => expect(summary()).toContain('추가 예상 비용3부위8억 9,900만'))
  expect(control('상의 견적 포함').getAttribute('aria-checked')).toBe('true')
  expect(control('방어구').textContent).toContain('버프 패시브 스킬 +3')
  await click(button('전체 서버다른 캐릭터 검색'))
  await searchCharacter('캐릭터4')
  await vi.waitFor(() => expect(summary()).toContain('추가 예상 비용2부위6억 6,600만'))
  expect(control('상의 견적 포함').getAttribute('aria-checked')).toBe('false')
  expect(countOptionsRequests).toHaveBeenCalledTimes(1)
})

it('보유 부위의 체크를 원래대로 돌린 뒤 역할을 바꾸면 새 역할의 기본 견적을 따른다', async () => {
  server.use(...characterHandlers)
  await renderLoaded()
  await openPicker()
  await searchCharacter('캐릭터4')
  await vi.waitFor(() => expect(control('선택한 캐릭터')).not.toBeNull())
  await click(control('상의 견적 포함'))
  await click(control('상의 견적 포함'))
  expect(button('초기화')).toBeUndefined()
  await click(roleChip('딜러'))
  expect(control('상의 견적 포함').getAttribute('aria-checked')).toBe('true')
  expect(summary()).toContain('추가 예상 비용3부위18억 200만')
  expect(button('초기화')).toBeUndefined()
  await click(control('방어구 전체 선택'))
  await click(roleChip('버퍼'))
  await click(roleChip('딜러'))
  expect(control('상의 견적 포함').getAttribute('aria-checked')).toBe('true')
})

it.each([
  ['합성 선택 보주', '단일 속성 강화', '15', false],
  ['합성 상급 선택 보주', '단일 속성 강화', '16', true],
  ['합성 모든 속성 카드', '모든 속성 강화', '15', true]
] as const)(
  '화속성 강화 +15 착용 시 %s %s +%s의 구매 여부를 구분한다',
  async (itemName, name, value, included) => {
    const tooltip = {
      typeDetail: null,
      availableLevel: null,
      fame: null,
      card: {
        slots: ['머리어깨'],
        enchants: [{ upgrade: 0, status: [{ name, value }], reinforceSkill: [] }]
      }
    }
    const response: LabItemsResponse = {
      groups: [
        {
          category: 'SHOULDER',
          role: 'dealer',
          tier: '종결',
          items: [samePerformanceItem(itemName, null, 1_000_000, { tooltip })]
        }
      ]
    }
    server.use(
      http.get(LAB_ITEMS_URL, () => HttpResponse.json(response)),
      ...characterHandlers
    )
    await render()
    await vi.waitFor(() => expect(control('예상 견적')).not.toBeNull())
    await openPicker()
    await searchCharacter('캐릭터1')
    await vi.waitFor(() => expect(control('선택한 캐릭터')).not.toBeNull())
    expect(control('방어구').textContent).toContain('현재 화속성 강화 +15')
    expect(control('머리어깨 견적 포함').getAttribute('aria-checked')).toBe(String(included))
    expect(summary()).toContain(included ? '1부위100만' : '0부위0')
  }
)

it('버프 패시브가 상태에만 있는 선택 상자도 핵심 옵션에 스킬 레벨을 표시한다', async () => {
  const tooltip = {
    typeDetail: null,
    availableLevel: null,
    fame: null,
    card: {
      slots: ['벨트'],
      enchants: [
        {
          upgrade: 0,
          status: [
            { name: '버프 패시브 스킬', value: '3' },
            { name: '힘', value: '30' }
          ],
          reinforceSkill: []
        }
      ]
    }
  }
  const response: LabItemsResponse = {
    groups: [
      {
        category: 'WAIST',
        role: 'buffer',
        tier: '종결',
        items: [samePerformanceItem('합성 선택 상자', null, 1_000_000, { tooltip })]
      }
    ]
  }
  server.use(http.get(LAB_ITEMS_URL, () => HttpResponse.json(response)))
  await render()
  await vi.waitFor(() => expect(container.textContent).toContain('종결 마법부여 카드가 없습니다.'))
  await click(roleChip('버퍼'))
  expect(control('방어구').textContent).toContain('버프 패시브 스킬 +3, 올스탯 +30')
})

it('옵션을 받지 못하면 보유 여부를 추정하지 않고 이전 견적을 유지한다', async () => {
  server.use(
    http.get(`${API_BASE_URL}/lab/enchant-options`, () => HttpResponse.error()),
    ...characterHandlers
  )
  await renderLoaded()
  await openPicker()
  await searchCharacter('캐릭터4')
  await vi.waitFor(() => expect(document.body.textContent).toContain('캐릭터를 불러오지 못했어요'))
  expect(summary()).toContain('총 예상 비용5부위19억 550만')
  expect(control('선택한 캐릭터')).toBeNull()
})

it('착용 크리쳐 이름과 판매 알 이름이 달라도 slotItems의 게임 아이템 이름으로 보유 중을 판정한다', async () => {
  const response: LabItemsResponse = {
    groups: [
      {
        category: 'CREATURE',
        role: 'all',
        tier: '종결',
        items: [samePerformanceItem('운명을 담는 재단사 알', null, 50_000_000)]
      }
    ]
  }
  const slotOptions = {
    slots: [],
    slotItems: [
      {
        category: 'creature',
        tiers: [
          {
            tier: '종결',
            options: [
              {
                id: 'creature-final',
                cards: [
                  {
                    itemId: 'egg-id',
                    itemName: '운명을 담는 재단사 알',
                    gameItemName: '운명을 담는 재단사',
                    itemRarity: null,
                    iconPath: null,
                    unitPrice: null,
                    cost: null
                  }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
  server.use(
    http.get(LAB_ITEMS_URL, () => HttpResponse.json(response)),
    http.get(`${API_BASE_URL}/lab/enchant-options`, () => HttpResponse.json(slotOptions)),
    ...characterHandlers
  )
  await render()
  await vi.waitFor(() => expect(control('예상 견적')).not.toBeNull())
  await openPicker()
  await searchCharacter('캐릭터1')
  await vi.waitFor(() => expect(control('선택한 캐릭터')).not.toBeNull())
  expect(control('크리쳐 견적 포함').getAttribute('aria-checked')).toBe('false')
  expect(summary()).toContain('추가 예상 비용0부위0')
})

it('캐릭터 불러오기 팝업을 열 때 자동 포커스하지 않고, 입력창을 직접 누르면 비어 있는 섹션을 빼고 최근 목록을 연다', async () => {
  useRecentCharacterStore.setState({
    recentCharacters: [
      {
        serverId: 'cain',
        characterId: 'recent-1',
        characterName: '최근캐릭',
        adventureName: '모험단1',
        level: 115,
        jobName: '귀검사(남)',
        jobGrowName: '眞 웨펀마스터',
        fame: 60_000,
        guildId: null,
        guildName: null,
        role: 'dealer',
        viewedAt: Date.UTC(2026, 10, 26, 5, 0, 0)
      }
    ]
  })
  useFavoriteCharacterStore.setState({ favoriteCharacters: [] })
  server.use(...characterHandlers)
  await renderLoaded()
  await openPicker()
  const input = document.body.querySelector<HTMLInputElement>('input[aria-label="캐릭터 이름"]')!
  expect(document.activeElement).not.toBe(input)
  expect(document.body.querySelector('[aria-label="최근 본 캐릭터와 즐겨찾기"]')).toBeNull()
  await act(async () => {
    input.focus()
  })
  await vi.waitFor(() =>
    expect(document.body.querySelector('[aria-label="최근 본 캐릭터와 즐겨찾기"]')).not.toBeNull()
  )
  const popup = document.body.querySelector('[aria-label="최근 본 캐릭터와 즐겨찾기"]')!
  expect(popup.textContent).toContain('최근캐릭')
  expect(popup.textContent).not.toContain('즐겨찾기한 캐릭터가 없습니다.')
})

function watchQuotePosition() {
  type QuoteIntersection = { isIntersecting: boolean; boundingClientRect: { bottom: number } }
  let reportQuoteIntersection: ((entries: QuoteIntersection[]) => void) | undefined
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly callback: (entries: QuoteIntersection[]) => void) {}

      observe(element: Element): void {
        if (element.classList.contains('lab-enchants-overview')) {
          reportQuoteIntersection = this.callback
        }
      }

      disconnect(): void {}
    }
  )

  return async (isIntersecting: boolean, bottom: number) => {
    await act(async () =>
      reportQuoteIntersection!([{ isIntersecting, boundingClientRect: { bottom } }])
    )
  }
}

it('견적이 화면 위로 사라지면 선택한 등급이나 직접 편집한 견적의 점수를 상단에 고정한다', async () => {
  const reportQuotePosition = watchQuotePosition()
  const bar = () => container.querySelector('.site-simulator-summary')
  const requested: string[] = []
  server.use(...comparisonHandlers((id) => requested.push(id)))
  await render()
  await vi.waitFor(() => expect(control('핵심 옵션').textContent).toContain('3%2%1%'))
  expect(requested).toHaveLength(0)
  await openPicker()
  await searchCharacter('캐릭터1')
  await vi.waitFor(() =>
    expect(control('핵심 옵션').textContent).toContain(
      '132,500(+12,500)124,300(+4,300)120,100(+100)'
    )
  )
  expect(bar()).toBeNull()
  expect(summary()).not.toContain('변경 후 점수')
  await reportQuotePosition(false, 1_200)
  expect(bar()).toBeNull()
  await reportQuotePosition(false, -1)
  expect(bar()?.textContent).toContain('카인캐릭터1장비 점수현재120,000변경 후132,500차이+12,500')
  await click(preset('배럭'))
  expect(bar()?.textContent).toContain('변경 후120,100차이+100')
  await click(preset('종결'))
  await setTier('상의', '준종결')
  await vi.waitFor(() => expect(summary()).toContain('변경 후 점수124,300(+4,300)'))
  expect(summary()).toContain('추가 예상 비용1부위200만')
  expect(summary()).not.toContain('-100만')
  expect(bar()?.textContent).toContain('카인캐릭터1장비 점수현재120,000변경 후124,300차이+4,300')
  await reportQuotePosition(true, 200)
  expect(bar()).toBeNull()
  await reportQuotePosition(false, -1)
  await click(button('초기화'))
  expect(bar()?.textContent).toContain('변경 후132,500차이+12,500')
  expect(summary()).not.toContain('변경 후 점수')
  expect(requested.toSorted()).toEqual(['jacket-0', 'jacket-1', 'jacket-2'])
  await click(roleChip('버퍼'))
  expect(control('핵심 옵션').textContent).not.toContain('132,500')
  expect(bar()).toBeNull()
})

it('보유한 버퍼 마법부여도 등급 비교에서 교체하고 후보 없는 부위는 착용 옵션을 더한다', async () => {
  const reportQuotePosition = watchQuotePosition()
  const requests: Record<string, string | null>[] = []
  server.use(
    ...bufferComparisonHandlers((equipment) =>
      requests.push(
        Object.fromEntries(equipment.map(({ slotId, enchantId }) => [slotId, enchantId]))
      )
    )
  )
  await render()
  const table = () => container.querySelector<HTMLTableElement>('table[aria-label="핵심 옵션"]')
  await vi.waitFor(() => expect(table()).not.toBeNull())
  await openPicker()
  await searchCharacter('캐릭터4')
  await vi.waitFor(() => expect(control('선택한 캐릭터')).not.toBeNull())
  expect(preset('준종결').textContent).toBe('준종결0')
  expect(preset('배럭').textContent).toBe('배럭0')

  const rows = [...table()!.tBodies[0].rows]
  expect([...rows[0].cells].map((cell) => cell.textContent)).toEqual([
    '버프 패시브 스킬',
    '4Lv(0)',
    '3Lv(-1)',
    '2Lv(-2)'
  ])
  expect([...rows[1].cells].map((cell) => cell.textContent)).toEqual([
    '올스탯',
    '310(0)',
    '280(-30)',
    '250(-60)'
  ])
  for (const row of rows) {
    expect(row.cells[3].querySelector('.text-fg-danger')).not.toBeNull()
  }

  await vi.waitFor(() =>
    expect(table()!.tFoot?.textContent).toBe('버프 점수100,000(0)99,000(-1,000)97,000(-3,000)')
  )
  expect(requests).toHaveLength(3)
  expect(requests).toEqual(
    expect.arrayContaining([
      { JACKET: 'buffer-jacket-final' },
      { JACKET: 'buffer-jacket-mid' },
      { JACKET: 'buffer-jacket-budget' }
    ])
  )
  await click(preset('배럭'))
  expect(summary()).toContain('추가 예상 비용0부위0')
  expect(control('상의 견적 포함').getAttribute('aria-checked')).toBe('false')
  await reportQuotePosition(false, -1)
  expect(container.querySelector('.site-simulator-summary')?.textContent).toContain(
    '버프 점수현재100,000변경 후97,000차이-3,000'
  )
  expect(requests).toHaveLength(3)
})

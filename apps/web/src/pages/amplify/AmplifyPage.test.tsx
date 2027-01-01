// @vitest-environment jsdom
import { Link } from '@tanstack/react-router'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as amplify from '#entities/amplify'
import { characterDisplayOf } from '#entities/character'
import { useRecentCharacterStore } from '#features/recent-characters'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter, useRouterState } from '#testing/test-support/test-router'
import { AmplifyPage } from './AmplifyPage'
import { amplifyHandlers as handlers } from './api/prices.handlers'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  server.use(handlers.prices, handlers.search, handlers.detail, handlers.simulation)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function RouteLocation() {
  const href = useRouterState({ select: (state) => state.location.href })

  return (
    <span hidden data-route={href}>
      <Link to="/amplify" search={{ kind: 'reinforce', slot: 'other:6:8' }}>
        공유 주소
      </Link>
    </span>
  )
}

function href() {
  return container.querySelector<HTMLElement>('[data-route]')!.dataset.route!
}

async function render(path = '/amplify') {
  await act(async () =>
    root.render(
      <TestQueryClient key={path}>
        <TestRouter path={path}>
          <AmplifyPage />
          <RouteLocation />
        </TestRouter>
      </TestQueryClient>
    )
  )
}

function field(name: string, scope: ParentNode = container) {
  return scope.querySelector<HTMLInputElement>(`input[aria-label="${name}"]`)!
}

async function fill(name: string, value: string, scope: ParentNode = container) {
  const input = field(name, scope)
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

function control(name: string, scope: ParentNode = container) {
  const element = [...scope.querySelectorAll<HTMLElement>('button,label')].find(
    (node) => node.getAttribute('aria-label') === name || node.textContent === name
  )
  if (!element) {
    throw new Error(name)
  }

  return element
}

async function click(name: string, scope: ParentNode = container) {
  await act(async () => control(name, scope).click())
}

function mockMobileWidth() {
  const matchMedia = window.matchMedia.bind(window)
  vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
    Object.assign(matchMedia(query), { matches: query === '(width < 768px)' })
  )
}

const pickerTriggerLabel = '전체 서버캐릭터 불러오기'

function activeDialog() {
  return document.querySelector<HTMLElement>('[role="dialog"]')!
}

async function openPicker() {
  await click(pickerTriggerLabel)
  await vi.waitFor(() => expect(activeDialog()).not.toBeNull())
}

function cards() {
  return [...activeDialog().querySelectorAll<HTMLButtonElement>('li button')]
}

async function searchCharacter(name: string) {
  const dialog = activeDialog()
  await fill('캐릭터 이름', name, dialog)
  await click('검색', dialog)
}

function characterLink(name: string) {
  return container.querySelector<HTMLAnchorElement>(`a[aria-label="${name} 캐릭터 상세 (새 탭)"]`)
}

function cost(method: string) {
  const row = [...container.querySelectorAll<HTMLTableRowElement>('tbody tr')].find((row) =>
    row.cells[0].textContent.startsWith(method)
  )

  return row?.cells[1].textContent
}

function expectedCost() {
  return container.querySelector('section[aria-busy] strong.num.text-xl')?.textContent
}

function distributionCost() {
  return field('운 분포').closest('section')!.querySelector('strong.num.text-xl')?.textContent
}

function routeLines() {
  return [...container.querySelectorAll('ol')].map((list) => list.parentElement?.textContent)
}

function ready(scope: ParentNode = container) {
  return vi.waitFor(() => expect(field('무색 큐브 조각 단가', scope)).not.toBeNull())
}

it('경매장 응답을 받기 전에는 단가와 결과에 예시 금액을 표시하지 않는다', async () => {
  server.use(handlers.loading)
  await render()
  expect(container.querySelectorAll('section[aria-busy="true"]')).toHaveLength(2)
  expect(field('모순의 결정체 단가')).toBeNull()
  expect(field('운 분포')).toBeNull()
  expect(cost('일반')).toBe('')
})

it('직접 입력은 한 부위만 계산하며 교환 단가의 역전, 동률, 0과 빈칸을 구분한다', async () => {
  await render('/amplify?slot=other:0:1')
  await ready()
  expect(control('증폭 이벤트').getAttribute('aria-pressed')).toBe('true')
  expect(field('부위 수')).toBeNull()
  expect(cost('일반')).toBe('34만 720 골드')
  expect(field('조화의 결정체 단가').value).toBe('24,000')
  const comparison = container.querySelector('[aria-live="polite"].grid')!
  await fill('무색 큐브 조각 단가', '80')
  expect([...comparison.children].map((row) => row.textContent)).toEqual([
    '모순의 결정체 1개82,000 골드',
    '무색 큐브 조각 1,000개80,000 골드'
  ])
  expect(cost('일반')).toBe('33만 8,720 골드')
  await fill('모순의 결정체 단가', '80000')
  expect(cost('일반')).toBe('33만 8,720 골드')
  await fill('모순의 결정체 단가', '0')
  expect(cost('일반')).toBe('25만 8,720 골드')
  await fill('모순의 결정체 단가', '')
  await fill('무색 큐브 조각 단가', '')
  expect(cost('일반')).toBe('미확인')
  expect(cost('안전')).toBe('57만 3,860 골드')
  await click('초기화')
  expect(cost('일반')).toBe('34만 720 골드')
})

it('현재와 목표에 소수를 입력하면 숫자 필드에서 반올림한 단계로 계산한다', async () => {
  await render('/amplify?slot=other:0:1')
  await ready()
  await fill('목표', '2.5')
  await fill('현재', '0.5')
  expect(container.textContent).toContain('방어구 +1 → +3')
  expect(cost('일반')).toBe('92만 7,440 골드')
})

it('거지증폭 비용이 미확인이어도 계산 방법을 열 수 있고 목표를 +10으로 낮추면 도움말도 사라진다', async () => {
  server.use(handlers.failure)
  await render()
  await ready()
  expect(cost('거지증폭')).toBe('미확인')
  expect(cost('안전')).toBe('미확인')
  expect(field('운 분포')).toBeNull()
  expect(container.textContent).not.toContain('마법부여 재구매')
  const help = control('거지증폭 계산 방법')
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    help.focus()
  })
  await vi.waitFor(() => {
    const tooltip = document.querySelector('[role="tooltip"]')
    expect(tooltip?.textContent).toContain('+11 이상 증폭 시 보호권을 사용하지 않아요.')
    expect(tooltip?.textContent).toContain(
      '장비가 파괴되면 이계 기운의 정화서 1개를 사용하고 +0부터 다시 증폭하는 비용으로 계산해요.'
    )
    expect(tooltip?.textContent).toContain('마법부여 재구매, 변이된 왜곡서, 초월 비용은 제외돼요.')
    expect(help.getAttribute('aria-describedby')).toBe(tooltip?.id)
  })
  await fill('목표', '10')
  expect(cost('거지증폭')).toBeUndefined()
  expect(container.querySelector('[aria-label="거지증폭 계산 방법"]')).toBeNull()
  expect(document.querySelector('[role="tooltip"]')).toBeNull()
})

it('운 분포를 바꾸면 방법마다 같은 백분위의 비용을 표시하고 경로와 평균은 유지한다', async () => {
  const estimate = vi.spyOn(amplify, 'estimatePercentiles')
  await render('/amplify?preset=normal')
  await ready()
  await fill('조화의 결정체 단가', '6500')
  const methods = ['일반', '최적 루트', '거지증폭']
  const summary = container.querySelector('h3')!.closest('section')!.firstElementChild!
  const average = summary.textContent
  const header = control('일반').closest('table')!.tHead!
  expect(field('운 분포').value).toBe('50')
  expect(header.rows[0].cells[1].textContent).toBe('상위 50% 비용')
  expect(methods.map(cost)).toEqual([
    '8,668만 2,400 골드',
    '8,638만 7,720 골드',
    '5,835만 3,040 골드'
  ])
  expect(distributionCost()).toBe(cost('최적 루트'))
  expect(estimate).toHaveBeenCalled()
  estimate.mockClear()
  await click('1%')
  expect(methods.map(cost)).toEqual([
    '825만 7,920 골드',
    '1,179만 5,700 골드',
    '1,179만 5,700 골드'
  ])
  expect(distributionCost()).toBe(cost('최적 루트'))
  expect(summary.textContent).toBe(average)
  await fill('운 분포', '99')
  expect(header.rows[0].cells[1].textContent).toBe('하위 1% 비용')
  expect(methods.map(cost)).toEqual([
    '5억 9,208만 880 골드',
    '5억 6,999만 6,100 골드',
    '3억 2,231만 6,020 골드'
  ])
  expect(cost('안전')).toBe('5,944만 7,951 골드')
  expect(summary.textContent).toBe(average)
  for (const method of methods) {
    await click(method)
    expect(field('운 분포').value).toBe('99')
    expect(distributionCost()).toBe(cost(method))
  }
  expect(estimate).not.toHaveBeenCalled()
  await fill('이계 기운의 정화서 단가', '2850000')
  expect(cost('거지증폭')).not.toBe('3억 2,231만 6,020 골드')
  expect(distributionCost()).toBe(cost('거지증폭'))
  expect(field('운 분포').value).toBe('99')
})

it('안전 증폭만 계산 가능하면 +10까지의 평균을 별도로 표시하고 목표를 낮추면 선택할 수 있다', async () => {
  server.use(handlers.missing)
  await render('/amplify?preset=normal')
  await ready()
  await fill('이계 기운의 정화서 단가', '')
  expect(field('운 분포')).toBeNull()
  expect(expectedCost()).toBe('미확인')
  expect(cost('거지증폭')).toBe('미확인')
  expect(cost('안전')).toBe('6,387만 7,980 골드')
  const table = control('거지증폭 계산 방법').closest('table')!
  expect(table.tHead?.textContent).toContain('평균 비용')
  expect(table.querySelector('button[aria-pressed]')).toBeNull()
  expect(table.textContent).not.toContain('추천')
  await fill('목표', '10')
  expect(table.tBodies).toHaveLength(1)
  await click('안전 (+10까지)')
  expect(distributionCost()).toBe(cost('안전'))
  expect(expectedCost()).toBe('6,387만 7,980 골드')
})

it('보호권 매물이 없어도 +11 거지증폭은 평균 파괴 횟수 1.5회만큼 정화서 단가 변동을 반영한다', async () => {
  server.use(handlers.missing)
  await render()
  await ready()
  expect(field('증폭 보호권 단가').placeholder).toBe('매물 없음')
  expect(cost('일반')).toBe('미확인')
  expect(expectedCost()).toBe('8,329만 1,287 골드')
  expect(container.querySelector('h3')?.textContent).toBe('거지증폭')
  expect(control('거지증폭').closest('td')?.textContent).toBe('거지증폭')
  await fill('이계 기운의 정화서 단가', '2850000')
  expect(expectedCost()).toBe('8,479만 1,287 골드')
  expect(cost('일반')).toBe('미확인')
  await fill('증폭 보호권 단가', '0')
  await click('일반')
  expect(expectedCost()).toBe('8,051만 6,287 골드')
  await click('거지증폭')
  expect(expectedCost()).toBe('8,479만 1,287 골드')
  await click('초기화')
  expect(cost('일반')).toBe('미확인')
  expect(expectedCost()).toBe('8,329만 1,287 골드')
})

it('기대 비용 제목을 터치하면 평균 비용과 운 분포 50%의 차이를 안내한다', async () => {
  await render()
  await ready()
  const title = control('기대 비용')
  await act(async () => {
    title.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }))
    title.click()
  })
  await vi.waitFor(() => {
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe(
      '목표 단계까지 도달하는 데 드는 평균 비용이에요. 운 분포 50%의 비용과는 다를 수 있어요.'
    )
  })
})

it('비교표에서 최적 루트를 터치하면 해당 루트를 선택하고 비용 기준을 보여 준다', async () => {
  await render('/amplify?slot=other:0:8')
  await ready()
  await click('일반')
  const optimal = control('최적 루트')
  await act(async () => {
    optimal.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }))
    optimal.click()
  })
  expect(optimal.getAttribute('aria-pressed')).toBe('true')
  await vi.waitFor(() => {
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe(
      '평균 기대 비용이 가장 낮은 루트예요. 운 분포에 따라 다른 방법이 더 저렴할 수 있어요.'
    )
  })
})

it('증폭 이벤트를 적용한 안전 비용과 천장, 최적 루트를 공유 주소에서 복원한다', async () => {
  await render('/amplify?preset=normal&slot=other:6:8')
  await ready()
  await fill('조화의 결정체 단가', '0')
  const normal = cost('일반')
  expect(expectedCost()).toBe('400만 913 골드')
  await click('증폭 이벤트')
  expect(cost('일반')).toBe(normal)
  expect(expectedCost()).toBe('288만 8,938 골드')
  expect(cost('최적 루트')).toBe(distributionCost())
  expect(cost('안전')).toBe(distributionCost())
  expect(routeLines()).toEqual(['+7~8 안전'])
  expect(container.textContent).toContain('100% 천장 1,145만 8,679 골드')
  const shared = href()
  await click('평상시')
  expect(expectedCost()).toBe('400만 913 골드')
  expect(new URL(href(), 'https://example.com').searchParams.get('preset')).toBe('normal')
  await render(shared)
  await ready()
  expect(control('증폭 이벤트').getAttribute('aria-pressed')).toBe('true')
  expect(expectedCost()).toBe('288만 8,938 골드')
})

it('강화 탭에서 증폭 이벤트를 적용하지 않고 공유 주소로 돌아와도 증폭 탭의 선택은 유지한다', async () => {
  await render('/amplify?kind=reinforce&preset=normal&slot=weapon:4:5')
  await ready()
  const normal = cost('일반')
  const safe = cost('안전')
  await click('증폭')
  await click('99%')
  expect(distributionCost()).toBe(cost('최적 루트'))
  await click('증폭 이벤트')
  await click('강화')
  expect(field('운 분포').value).toBe('50')
  expect(distributionCost()).toBe(cost('안전'))
  expect(cost('일반')).toBe(normal)
  expect(cost('안전')).toBe(safe)
  await render(href())
  await ready()
  expect(cost('안전')).toBe(safe)
  await click('증폭')
  expect(control('증폭 이벤트').getAttribute('aria-pressed')).toBe('true')
})

it.each([
  {
    kind: 'amplify',
    tickets: ['90프로 +7 장비 증폭권', '+8 장비 증폭권[골고라이언]', '90프로 +10 장비 증폭권'],
    protection: '증폭 보호권'
  },
  {
    kind: 'reinforce',
    tickets: ['90프로 +10 장비 강화권', '90프로 +11 장비 강화권', '90프로 +12 장비 강화권'],
    protection: '장비 보호권'
  }
])(
  '$kind 탭에서 권종 단가와 손익을 제외하고 공유 주소의 재료, 목표, 보정을 유지한다',
  async ({ kind, tickets, protection }) => {
    const materials = { '무색 큐브 조각': 0, [protection]: 1234567 }
    const prices = { ...materials, ...Object.fromEntries(tickets.map((name) => [name, 12000000])) }
    const params = new URLSearchParams({
      kind,
      slot: 'weapon:6:12',
      bonuses: '["costume"]',
      prices: JSON.stringify(prices)
    })
    await render('/amplify?' + params)
    await ready()
    for (const name of tickets) {
      expect(field(name + ' 단가')).toBeNull()
    }
    expect(container.textContent).not.toMatch(/증폭권|강화권|손익/)
    expect(field(protection + ' 단가').value).toBe('1,234,567')
    expect(field('목표').value).toBe('12')
    const search = new URL(href(), 'https://example.com').searchParams
    expect(JSON.parse(search.get('prices')!)).toEqual(materials)
    expect(search.get('slot')).toBe('weapon:6:12')
    expect(JSON.parse(search.get('bonuses')!)).toEqual(['costume'])
  }
)

it('데스크톱에서는 장비와 이벤트, 경매장 단가를 본문에서 바로 편집한다', async () => {
  await render()
  await ready()
  expect(container.querySelector('button[aria-label="증폭 설정"]')).toBeNull()
  expect(field('목표').value).toBe('11')
  expect(control('증폭 이벤트').getAttribute('aria-pressed')).toBe('true')
  expect(field('모순의 결정체 단가').closest('[inert]')).toBeNull()
  expect(field('모순의 결정체 단가').value).toBe('82,000')
  await fill('모순의 결정체 단가', '70000')
  expect(field('모순의 결정체 단가').value).toBe('70,000')
  await click('초기화')
  expect(field('모순의 결정체 단가').value).toBe('82,000')
})

it('모바일에서 장비와 이벤트, 경매장 단가를 수정하면 시트를 닫아도 요약과 입력을 유지한다', async () => {
  mockMobileWidth()
  await render('/amplify?slot=other:6:8')
  const trigger = control('증폭 설정')
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  expect(trigger.textContent).toContain('방어구 +6 → +8')
  expect(trigger.textContent).toContain('증폭 이벤트')
  expect(field('목표')).toBeNull()
  expect(field('모순의 결정체 단가')).toBeNull()
  await click('증폭 설정')
  const sheet = activeDialog()
  expect(sheet.querySelector('h2')?.textContent).toBe('증폭 설정')
  expect(trigger.getAttribute('aria-expanded')).toBe('true')
  expect(control('장비, 이벤트', sheet).getAttribute('aria-selected')).toBe('true')
  await fill('목표', '9', sheet)
  await click('평상시', sheet)
  await click('경매장 단가', sheet)
  await ready(sheet)
  expect(field('모순의 결정체 단가', sheet).value).toBe('82,000')
  const originalCost = cost('일반')
  await fill('모순의 결정체 단가', '70000', sheet)
  expect(cost('일반')).not.toBe(originalCost)
  expect(control('경매장 단가 (1)', sheet).getAttribute('aria-selected')).toBe('true')
  await click('닫기', sheet)
  await vi.waitFor(() => expect(activeDialog()).toBeNull())
  expect(document.activeElement).toBe(trigger)
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  expect(trigger.textContent).toContain('방어구 +6 → +9')
  expect(trigger.textContent).toContain('평상시')
  expect(trigger.textContent).toContain('단가 1')
  await click('강화')
  expect(control('강화 설정').textContent).not.toContain('단가 1')
  await click('증폭')
  expect(control('증폭 설정').textContent).toContain('단가 1')

  await click('증폭 설정')
  const reopened = activeDialog()
  await click('경매장 단가 (1)', reopened)
  expect(field('모순의 결정체 단가', reopened).value).toBe('70,000')
  await click('초기화', reopened)
  expect(field('모순의 결정체 단가', reopened).value).toBe('82,000')
  expect(control('경매장 단가', reopened).getAttribute('aria-selected')).toBe('true')
  expect(control('증폭 설정').textContent).not.toContain('단가 1')
  await click('장비, 이벤트', reopened)
  expect(field('목표', reopened).value).toBe('9')
  expect(control('평상시', reopened).getAttribute('aria-pressed')).toBe('true')
})

it('모바일 강화 설정의 보정은 요약과 일반 강화 비용에 반영된다', async () => {
  mockMobileWidth()
  await render('/amplify?kind=reinforce&slot=weapon:4:5&bonuses=[]')
  const trigger = control('강화 설정')
  await vi.waitFor(() => expect(field('운 분포')).not.toBeNull())
  await click('일반')
  expect(expectedCost()).toBe('44만 9,375 골드')
  expect(trigger.textContent).toContain('무기 +4 → +5')
  expect(trigger.textContent).toContain('일반 강화 +0%p')
  await click('강화 설정')
  const sheet = activeDialog()
  expect(control('장비, 성공 확률', sheet).getAttribute('aria-selected')).toBe('true')
  await click('코스튬', sheet)
  await click('닫기', sheet)
  await vi.waitFor(() => expect(activeDialog()).toBeNull())
  expect(trigger.textContent).toContain('일반 강화 +1%p')
  expect(expectedCost()).toBe('44만 3,827 골드')
  await click('안전')
  expect(expectedCost()).toBe('31만 7,675 골드')
})

it('모바일 증폭 설정의 캐릭터 요약에 강화 유지 무기의 목표를 반영한다', async () => {
  mockMobileWidth()
  const equipment = [
    { id: 'WEAPON', current: 10, currentKind: 'reinforce', amplify: 11, reinforce: 13 },
    { id: 'JACKET', current: 6, currentKind: 'amplify', amplify: 11, reinforce: 12 }
  ]
  await render('/amplify?' + new URLSearchParams({ equipment: JSON.stringify(equipment) }))
  const trigger = control('증폭 설정')
  expect(trigger.textContent).toContain('2부위 목표 +11~+13')
  await click('증폭 설정')
  const sheet = activeDialog()
  expect(field('무기 목표', sheet).value).toBe('+13')
  await fill('무기 목표', '14', sheet)
  await click('닫기', sheet)
  await vi.waitFor(() => expect(activeDialog()).toBeNull())
  expect(trigger.textContent).toContain('2부위 목표 +11~+14')
  await click('증폭 설정')
  await fill('일괄 목표', '13', activeDialog())
  await click('적용', activeDialog())
  await click('닫기', activeDialog())
  await vi.waitFor(() => expect(activeDialog()).toBeNull())
  await click('증폭 설정')
  expect(field('일괄 목표', activeDialog()).value).toBe('+13')
  expect(field('상의 목표', activeDialog()).value).toBe('+13')
  expect(field('무기 목표', activeDialog()).value).toBe('+14')
})

it('시세 조회 실패 후 직접 입력하거나 다시 조회할 수 있다', async () => {
  server.use(handlers.failure)
  await render('/amplify?kind=reinforce&slot=other:0:11')
  await ready()
  expect(field('무색 큐브 조각 단가').placeholder).toBe('미확인')
  expect(cost('일반')).toBe('미확인')
  expect(container.querySelector('h3')).toBeNull()
  expect(routeLines()).toEqual([])
  await fill('무색 큐브 조각 단가', '10')
  expect(cost('일반')).toBe('미확인')
  server.use(handlers.prices)
  await click('다시 시도')
  await vi.waitFor(() => expect(expectedCost()).toBe('3,186만 8,498 골드'))
  expect(field('무색 큐브 조각 단가').value).toBe('10')
  expect(field('라이언 코어 단가')).toBeNull()
})

it.each([
  { bonuses: ['코스튬'], normal: '44만 3,827 골드' },
  { bonuses: ['강화의 비밀'], normal: '44만 3,827 골드' },
  { bonuses: ['칭호'], normal: '44만 3,827 골드' },
  { bonuses: ['코스튬', '강화의 비밀'], normal: '43만 8,415 골드' },
  { bonuses: ['코스튬', '칭호'], normal: '43만 8,415 골드' },
  { bonuses: ['강화의 비밀', '칭호'], normal: '43만 8,415 골드' },
  { bonuses: ['코스튬', '강화의 비밀', '칭호'], normal: '43만 3,133 골드' }
])(
  '무기 +5 강화에서 $bonuses 선택 시 일반 성공률만 항목당 1%p 증가한다',
  async ({ bonuses, normal }) => {
    await render('/amplify?kind=reinforce&slot=weapon:4:5&bonuses=[]')
    await ready()
    await click('안전')
    expect(expectedCost()).toBe('31만 7,675 골드')
    await click('일반')
    expect(expectedCost()).toBe('44만 9,375 골드')
    for (const bonus of bonuses) {
      await click(bonus)
    }
    expect(expectedCost()).toBe(normal)
    await click('안전')
    expect(expectedCost()).toBe('31만 7,675 골드')
  }
)

it('단가를 입력하다 다른 계산기 주소로 이동하면 이전 입력이 새 주소를 덮지 않는다', async () => {
  await render()
  await ready()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  await fill('모순의 결정체 단가', '70000')
  await act(async () => container.querySelector<HTMLAnchorElement>('[data-route] a')!.click())
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000)
  })
  expect(href()).toContain('kind=reinforce')
  expect(href()).not.toContain('70000')
  expect(container.textContent).toContain('방어구 +6 → +8')
})

it('선택한 방법과 구간을 표시하고 최적 루트에는 추천 배지를 붙이지 않는다', async () => {
  await render('/amplify?preset=normal')
  await ready()
  await fill('조화의 결정체 단가', '6500')
  const route = '+1~4 안전+5~9 일반+10 안전+11 일반'
  expect(container.querySelector('h3')?.textContent).toBe('최적 루트')
  expect(routeLines()).toEqual([route])
  expect(container.querySelector('ol button')).toBeNull()
  const steps = [...container.querySelectorAll('ol li')]
  expect(steps.map((step) => step.textContent)).toEqual([
    '+1~4 안전',
    '+5~9 일반',
    '+10 안전',
    '+11 일반'
  ])
  expect(steps.map((step) => step.querySelector('svg[aria-hidden="true"]') !== null)).toEqual([
    true,
    true,
    true,
    false
  ])
  const table = control('거지증폭').closest('table')!
  expect(table.tBodies).toHaveLength(2)
  expect(control('최적 루트', table).closest('td')?.textContent).toBe('최적 루트')
  expect(table.tBodies[0].rows[2].cells[0].textContent).toContain('거지증폭')
  expect(table.tBodies[1].rows[0].cells[0].textContent).toBe('안전 증폭+10까지의 비용')
  expect(table.tBodies[1].querySelector('button')).toBeNull()
  expect(
    [...container.querySelectorAll('tbody button[aria-pressed]')].map(
      (button) => button.textContent
    )
  ).toEqual(['일반', '최적 루트', '거지증폭'])
  await click('일반')
  await click('거지증폭 계산 방법')
  expect(container.querySelector('h3')?.textContent).toBe('일반')
  expect(routeLines()).toEqual(['+1~11 일반'])
  await click('거지증폭')
  expect(container.querySelector('h3')?.textContent).toBe('거지증폭')
  expect(routeLines()).toEqual([route])
  await click('최적 루트', table)
  expect(container.querySelector('h3')?.textContent).toBe('최적 루트')
})

it('무기와 방어구의 같은 경로는 한 번만 표시하고 다른 목표는 부위별로 구분한다', async () => {
  const equipment = ['WEAPON', 'JACKET', 'PANTS'].map((id) => ({
    id,
    current: 0,
    amplify: 3,
    reinforce: 3
  }))
  await render('/amplify?' + new URLSearchParams({ equipment: JSON.stringify(equipment) }))
  await ready()
  await click('일반')
  expect(routeLines()).toEqual(['+1~3 일반'])
  await fill('무기 목표', '4')
  expect(routeLines()).toEqual(['무기+1~4 일반', '방어구+1~3 일반'])
  await fill('상의 목표', '2')
  expect(routeLines()).toEqual(['무기+1~4 일반', '방어구+1~2 일반', '방어구+1~3 일반'])
})

it('무기 +11 최적 경로는 실패하면 안전 강화로 복구하는 구간을 따로 표시한다', async () => {
  await render('/amplify?kind=reinforce&slot=weapon:10:11')
  await ready()
  expect(expectedCost()).toBe('850만 802 골드')
  expect(routeLines()).toEqual(['+11 일반', '복구+8~10 안전'])
  await click('일반')
  expect(routeLines()).toEqual(['+11 일반', '복구+8~10 일반'])
  await click('안전')
  expect(routeLines()).toEqual(['+11 안전'])
})

it('현재 +4와 +5인 11부위의 증폭 경로에 복구 단계를 합쳐 한 번만 표시한다', async () => {
  const equipment = [
    'JACKET',
    'SHOULDER',
    'PANTS',
    'SHOES',
    'WAIST',
    'AMULET',
    'WRIST',
    'RING',
    'SUPPORT',
    'MAGIC_STON',
    'EARRING'
  ].map((id) => ({
    id,
    current: ['JACKET', 'SHOULDER', 'WAIST', 'RING', 'MAGIC_STON'].includes(id) ? 5 : 4,
    currentKind: 'amplify',
    amplify: 12,
    reinforce: 12
  }))
  const search = new URLSearchParams({
    preset: 'normal',
    equipment: JSON.stringify(equipment),
    bonuses: JSON.stringify(['secret', 'title'])
  })
  await render('/amplify?' + search)
  await ready()
  await fill('조화의 결정체 단가', '6500')
  expect(container.textContent).toContain('11부위 합산')
  expect(container.querySelectorAll('ol')).toHaveLength(1)
  expect([...container.querySelectorAll('ol li')].map((step) => step.textContent)).toEqual([
    '+1~4 안전',
    '+5~9 일반',
    '+10 안전',
    '+11~12 일반'
  ])
})

it('증폭 복구 중 다시 실패하는 단계는 첫 확정 성공 단계까지만 한 번씩 표시한다', async () => {
  await render('/amplify?slot=other:8:10')
  await ready()
  await click('일반')
  expect(routeLines()).toEqual(['+4~10 일반'])
})

it('안전 무기 강화의 천장과 같은 표본의 재료를 표시하고 일반 강화 보정만 바꾼다', async () => {
  await render('/amplify?kind=reinforce&slot=weapon:10:11')
  await ready()
  expect(field('라이언 코어 단가').value).toBe('120')
  await click('일반')
  expect(expectedCost()).toBe('1,106만 1,615 골드')
  await click('안전')
  expect(expectedCost()).toBe('899만 4,411 골드')
  await click('1%')
  const panel = field('운 분포').closest('section')!
  expect(panel.textContent).toContain('154만 4,518 골드')
  expect(panel.textContent).toContain('라이언 코어 491개')
  expect(panel.textContent).toContain('100% 천장 7,104만 7,828 골드')
  await fill('운 분포', '98')
  expect(panel.textContent).toContain('하위 2%')
  expect(panel.textContent).not.toContain('라이언 코어 491개')
  const normal = cost('일반')
  const safe = cost('안전')
  await click('코스튬')
  expect(cost('일반')).not.toBe(normal)
  expect(cost('안전')).toBe(safe)
  expect(expectedCost()).toBe('899만 4,411 골드')
  await click('일반')
  expect(expectedCost()).toBe('1,038만 7,478 골드')
  expect(field('운 분포').value).toBe('98')
  expect(distributionCost()).toBe(cost('일반'))
  expect(container.textContent).not.toContain('100% 천장')
  await fill('무색 큐브 조각 단가', '0')
  await act(async () => {
    window.dispatchEvent(new Event('blur'))
  })
  const shared = href()
  expect(shared).toContain('kind=reinforce')
  await render(shared)
  await ready()
  expect(field('목표').value).toBe('11')
  expect(field('현재').value).toBe('10')
  expect(field('무색 큐브 조각 단가').value).toBe('0')
  expect(container.textContent).toContain('일반 강화 +3%p')
})

it('검색한 장비 12부위 중 달성한 부위를 빼고 일괄 목표와 개별 목표를 익명으로 복원한다', async () => {
  await render()
  await ready()
  await openPicker()
  await searchCharacter('캐릭터1')
  await vi.waitFor(() => expect(container.textContent).toContain('12부위 합산'))
  const link = characterLink('캐릭터1')!
  expect(link.getAttribute('href')).toBe('/c/cain/story-buffer')
  expect(link.getAttribute('target')).toBe('_blank')
  const portrait = link.querySelector('img')
  expect(portrait?.getAttribute('src')).toContain('/cain/characters/story-buffer')
  expect(portrait?.style).toMatchObject({ left: '-177.5%', top: '-227.5%', width: '500%' })
  expect(link.textContent).toContain('캐릭터1')
  expect(link.textContent).toContain('뮤즈')
  expect(link.textContent).toContain('카인')
  expect(link.textContent).toContain('125,689')
  expect(field('일괄 목표').closest('section')?.textContent).not.toContain('캐릭터1')
  expect(document.activeElement).toBe(link)
  expect(activeDialog()).toBeNull()
  expect(container.textContent).not.toContain(pickerTriggerLabel)
  expect(container.textContent).not.toContain('직접 입력')
  const median = cost('일반')
  await click('99%')
  expect(cost('일반')).not.toBe(median)
  expect(distributionCost()).toBe(cost('최적 루트'))
  await click('일반')
  expect(distributionCost()).toBe(cost('일반'))
  expect(field('운 분포').value).toBe('99')
  expect(field('보조장비 목표').closest('tr')?.cells[1].textContent).toBe('+6')
  expect(field('칭호 목표')).toBeNull()
  const price = field('모순의 결정체 단가')
  price.focus()
  await fill('모순의 결정체 단가', '81000')
  await vi.waitFor(() => expect(href()).toContain('81000'))
  expect(document.activeElement).toBe(price)
  expect(characterLink('캐릭터1')).toBe(link)
  expect(field('무기 목표').closest('tr')?.querySelector('img')).not.toBeNull()
  await click('초기화')
  await fill('일괄 목표', '3')
  await click('적용')
  expect(container.textContent).toContain('10부위 합산')
  expect(field('보조장비 목표').value).toBe('+6')
  expect(field('무기 목표').value).toBe('+12')
  await fill('무기 목표', '4')
  expect(cost('일반')).toBe('1,136만 9,000 골드')
  const distribution = field('운 분포').closest('section')!
  expect(distribution.textContent).toContain('1,136만 9,000 골드')
  expect(distribution.textContent).toContain('모순의 결정체 51개')
  const shared = href()
  expect(decodeURIComponent(shared)).not.toContain('캐릭터1')
  expect(shared).not.toContain('story-buffer')
  await render(shared)
  await ready()
  expect(field('무기 목표').value).toBe('+4')
  expect(field('상의 목표').value).toBe('+3')
  expect(control(pickerTriggerLabel).getAttribute('aria-haspopup')).toBe('dialog')
  expect(characterLink('캐릭터1')).toBeNull()
  expect(field('일괄 목표').closest('section')?.querySelector('h2')?.textContent).toBe('내 캐릭터')
  expect(container.textContent).not.toContain('직접 입력')
  expect(container.textContent).toContain('전체 합산 운 분포')
  expect(container.querySelector('dl')).toBeNull()
  await fill('일괄 목표', '0')
  await click('적용')
  expect(field('무기 목표').value).toBe('+4')
  expect(cost('일반')).toBe('71만 9,000 골드')
  expect(expectedCost()).toBe('51만 7,952 골드')
  await fill('무기 목표', '0')
  expect(field('운 분포')).toBeNull()
  expect(expectedCost()).toBe('0 골드')
  expect(routeLines()).toEqual([])
  await click('해제')
  expect(field('현재').value).toBe('0')
  expect(document.activeElement).toBe(control(pickerTriggerLabel))
  expect(href()).not.toContain('equipment')
})

it('증폭 탭에서도 강화 무기의 개별 목표를 유지하고 다른 부위만 일괄 변경한다', async () => {
  server.use(handlers.dealerSearch, handlers.dealerDetail)
  await render()
  await ready()
  expect(container.querySelector('h1.sr-only')?.textContent).toBe('던파 강화, 증폭 기댓값 계산기')
  expect(container.querySelector('h1:not(.sr-only)')).toBeNull()
  await openPicker()
  await searchCharacter('캐릭터1')
  await vi.waitFor(() => expect(field('무기 목표')?.value).toBe('+13'))
  await click('무기 목표 올리기')
  await vi.waitFor(() => expect(container.textContent).toContain('+898'))
  expect(container.textContent).toContain('장비 점수')
  expect(container.textContent).toContain('+54')
  expect(container.textContent).not.toContain('목표 효과')
  expect(field('장비 보호권 단가')).not.toBeNull()
  expect(field('증폭 보호권 단가')).not.toBeNull()
  expect(field('라이언 코어 단가')).not.toBeNull()
  expect(routeLines()).toContain('무기강화+14 일반')
  const impact = container.querySelector('section[aria-live="polite"]')!
  const previous = impact.textContent
  await fill('일괄 목표', '15')
  await click('적용')
  expect(impact.getAttribute('aria-busy')).toBe('true')
  expect(impact.textContent).toBe(previous)
  const comparisons = impact.querySelectorAll('[role="img"][aria-label="에서"]')
  expect(
    [...comparisons].map((arrow) => [
      arrow.previousElementSibling?.textContent,
      arrow.nextElementSibling?.textContent
    ])
  ).toEqual([
    ['78,050', '78,948'],
    ['1,818', '1,872']
  ])
  expect(field('상의 목표').value).toBe('+15')
  expect(field('무기 목표').value).toBe('+14')
  await click('강화')
  await click('적용')
  expect(field('무기 목표').value).toBe('+14')
  await click('증폭')
  await render(href())
  await ready()
  expect(field('무기 목표').value).toBe('+14')
  expect(container.querySelector('dl')).toBeNull()
})

it('이름 검색 결과 없음과 장비 요청 오류를 구분하고 같은 이름으로 다시 시도할 수 있다', async () => {
  await render()
  await openPicker()
  await searchCharacter('다른이름')
  await vi.waitFor(() => expect(activeDialog().textContent).toContain('검색 결과가 없어요'))
  server.use(handlers.detailFailure)
  await searchCharacter('캐릭터1')
  await vi.waitFor(() =>
    expect(activeDialog().querySelector('[role="alert"]')?.textContent).toBe(
      '캐릭터를 불러오지 못했어요'
    )
  )
  expect(activeDialog().textContent).not.toContain('검색 결과가 없어요')

  server.use(handlers.detail)
  await click('검색', activeDialog())
  await vi.waitFor(() => expect(field('무기 목표')).not.toBeNull())
  expect(characterLink('캐릭터1')?.getAttribute('href')).toBe('/c/cain/story-buffer')
  expect(activeDialog()).toBeNull()
})

it('동명이인 선택을 취소해 다시 검색하고 해제 후 다른 서버의 장비를 불러온다', async () => {
  server.use(handlers.namesakes, handlers.namesakeDetail)
  await render()
  const trigger = control(pickerTriggerLabel)
  trigger.focus()
  await openPicker()
  expect(control('검색 대상', activeDialog()).textContent).toBe('전체 서버')
  expect(activeDialog().textContent).toContain('캐릭터 이름을 검색해 주세요')
  await vi.waitFor(() => {
    expect(activeDialog().contains(document.activeElement)).toBe(true)
    expect(document.activeElement?.textContent).toBe('캐릭터 불러오기')
  })
  await searchCharacter('캐릭터1')
  await vi.waitFor(() => expect(cards()).toHaveLength(2))
  expect(cards()[0].textContent).toContain('프레이')
  expect(cards()[1].textContent).toContain('카인')
  expect(cards()[1].textContent).not.toContain('캐릭터12')
  expect(field('무기 목표')).toBeNull()
  await click('닫기', activeDialog())
  await vi.waitFor(() => {
    expect(activeDialog()).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })
  expect(field('무기 목표')).toBeNull()

  await openPicker()
  expect(field('캐릭터 이름', activeDialog()).value).toBe('')
  await searchCharacter('캐릭터1')
  await vi.waitFor(() => expect(cards()).toHaveLength(2))
  await act(async () => cards()[1].click())
  await vi.waitFor(() => expect(field('무기 목표')).not.toBeNull())
  expect(characterLink('캐릭터1')?.getAttribute('href')).toBe('/c/cain/story-buffer')
  expect(activeDialog()).toBeNull()

  await click('해제')
  expect(characterLink('캐릭터1')).toBeNull()
  expect(field('무기 목표')).toBeNull()
  expect(field('현재').value).toBe('0')
  expect(document.activeElement).toBe(control(pickerTriggerLabel))
  expect(href()).not.toContain('equipment')

  await openPicker()
  expect(field('캐릭터 이름', activeDialog()).value).toBe('')
  await searchCharacter('캐릭터1')
  await vi.waitFor(() => expect(cards()).toHaveLength(2))
  await act(async () => cards()[0].click())
  await vi.waitFor(() => expect(field('무기 목표')).not.toBeNull())
  expect(characterLink('캐릭터1')?.getAttribute('href')).toBe('/c/prey/story-namesake')
})

it('서버를 지정하고 검색하면 해당 서버에서 접두 일치하는 캐릭터를 고를 수 있다', async () => {
  server.use(handlers.namesakes, handlers.prefixDetail)
  await render()
  await openPicker()
  await click('검색 대상', activeDialog())
  const option = () =>
    [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
      (node) => node.textContent === '카인'
    )
  await vi.waitFor(() => expect(option()).toBeDefined())
  await act(async () => option()?.click())
  await searchCharacter('캐릭터')
  await vi.waitFor(() => expect(cards()).toHaveLength(2))
  expect(cards().every((card) => card.textContent.includes('카인'))).toBe(true)
  const selected = cards().find((card) => card.textContent.includes('캐릭터12'))
  await act(async () => selected?.click())
  await vi.waitFor(() =>
    expect(characterLink('캐릭터12')?.getAttribute('href')).toBe('/c/cain/story-prefix')
  )
  expect(field('무기 목표')).not.toBeNull()
})

it('접두 일치하는 캐릭터가 하나면 장비를 바로 불러온다', async () => {
  await render()
  await openPicker()
  await searchCharacter('캐릭터')
  await vi.waitFor(() =>
    expect(characterLink('캐릭터1')?.getAttribute('href')).toBe('/c/cain/story-buffer')
  )
  expect(activeDialog()).toBeNull()
})

it('빈 이름 칸의 최근 목록에서 고른 캐릭터의 장비를 계산기에 불러온다', async () => {
  const history = useRecentCharacterStore.getState()
  history.addRecentCharacter(characterDisplayOf(storyCharacterDetail('buffer'))!)
  try {
    await render()
    await openPicker()
    await act(async () => field('캐릭터 이름', activeDialog()).focus())
    const recent = () =>
      document.querySelector<HTMLButtonElement>(
        '[aria-label="최근 본 캐릭터와 즐겨찾기"] [data-search-history-item]'
      )
    await vi.waitFor(() => expect(recent()).not.toBeNull())
    await act(async () => recent()?.click())
    await vi.waitFor(() => expect(field('무기 목표')).not.toBeNull())
    expect(href()).toMatch(/^\/amplify\?/)
    expect(recent()).toBeNull()
  } finally {
    useRecentCharacterStore.setState({ recentCharacters: history.recentCharacters })
  }
})

it('현재 수치의 강화, 증폭 색은 계산 탭과 무관하며 익명 공유 주소에서도 유지된다', async () => {
  function checkColors() {
    expect(
      field('무기 목표').closest('tr')?.cells[1].querySelector('.text-game-enhance')?.textContent
    ).toBe('+0')
    expect(
      field('보조장비 목표').closest('tr')?.cells[1].querySelector('.text-game-amplify')
        ?.textContent
    ).toBe('+6')
  }

  await render()
  await openPicker()
  await searchCharacter('캐릭터1')
  await vi.waitFor(() => expect(field('무기 목표')).not.toBeNull())
  checkColors()
  await click('강화')
  checkColors()
  await render(href())
  await ready()
  checkColors()
})

it('분류를 저장하지 않은 공유 주소의 현재 수치에는 색을 지정하지 않는다', async () => {
  const equipment = [{ id: 'WEAPON', current: 7, amplify: 10, reinforce: 12 }]
  await render('/amplify?equipment=' + encodeURIComponent(JSON.stringify(equipment)))
  await ready()
  const row = field('무기 목표').closest('tr')!
  expect(row.cells[1].textContent).toBe('+7')
  expect(row.querySelector('.text-game-amplify, .text-game-enhance')).toBeNull()
})

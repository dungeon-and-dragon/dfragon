// @vitest-environment jsdom
import { Link } from '@tanstack/react-router'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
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
  server.use(handlers.prices, handlers.search, handlers.detail)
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

function field(name: string) {
  return container.querySelector<HTMLInputElement>(`input[aria-label="${name}"]`)!
}

async function fill(name: string, value: string) {
  const input = field(name)
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

function control(name: string) {
  const element = [...container.querySelectorAll<HTMLElement>('button,label')].find(
    (node) => node.getAttribute('aria-label') === name || node.textContent === name
  )
  if (!element) {
    throw new Error(name)
  }

  return element
}

async function click(name: string) {
  await act(async () => control(name).click())
}

function cost(method: string) {
  const row = [...container.querySelectorAll<HTMLTableRowElement>('tbody tr')].find((row) =>
    row.cells[0].textContent.startsWith(method)
  )

  return row?.cells[1].textContent
}

function routeLines() {
  return [...container.querySelectorAll('ol')].map((list) => list.parentElement?.textContent)
}

function ready() {
  return vi.waitFor(() => expect(field('무색 큐브 조각 단가')).not.toBeNull())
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
  expect(control('평상시').getAttribute('aria-pressed')).toBe('true')
  expect(field('부위 수')).toBeNull()
  expect(cost('일반')).toBe('34만 720 골드')
  expect(field('조화의 결정체 단가').value).toBe('24,000')
  const comparison = container.querySelector('[aria-live="polite"].grid')!
  await fill('무색 큐브 조각 단가', '80')
  expect(comparison.textContent).toContain('무색 큐브 조각 1,000개추천')
  expect(cost('일반')).toBe('33만 8,720 골드')
  await fill('모순의 결정체 단가', '80000')
  expect(comparison.textContent).not.toContain('추천')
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

it('보호권 매물이 없어도 +11 거지증폭은 평균 파괴 횟수 1.5회만큼 정화서 단가 변동을 반영한다', async () => {
  server.use(handlers.missing)
  await render()
  await ready()
  expect(field('증폭 보호권 단가').placeholder).toBe('매물 없음')
  expect(cost('일반')).toBe('미확인')
  expect(cost('거지증폭')).toBe('8,329만 1,287 골드')
  expect(container.querySelector('h3')?.textContent).toBe('거지증폭추천')
  await fill('이계 기운의 정화서 단가', '2850000')
  expect(cost('거지증폭')).toBe('8,479만 1,287 골드')
  expect(cost('일반')).toBe('미확인')
  await fill('증폭 보호권 단가', '0')
  expect(cost('일반')).toBe('8,051만 6,287 골드')
  expect(cost('거지증폭')).toBe('8,479만 1,287 골드')
  await click('초기화')
  expect(cost('일반')).toBe('미확인')
  expect(cost('거지증폭')).toBe('8,329만 1,287 골드')
})

it('증폭대란을 적용한 안전 비용과 천장, 최적 루트를 공유 주소에서 복원한다', async () => {
  await render('/amplify?slot=other:6:8')
  await ready()
  await fill('조화의 결정체 단가', '0')
  const normal = cost('일반')
  expect(cost('안전')).toBe('400만 913 골드')
  await click('증폭대란')
  expect(cost('일반')).toBe(normal)
  expect(cost('안전')).toBe('288만 8,938 골드')
  expect(cost('최적 루트')).toBe('288만 8,938 골드')
  expect(routeLines()).toEqual(['+7~8 안전'])
  expect(container.textContent).toContain('100% 천장 1,145만 8,679 골드')
  const shared = href()
  await click('평상시')
  expect(cost('안전')).toBe('400만 913 골드')
  await render(shared)
  await ready()
  expect(control('증폭대란').getAttribute('aria-pressed')).toBe('true')
  expect(cost('안전')).toBe('288만 8,938 골드')
})

it('강화 탭에서 증폭대란을 적용하지 않고 공유 주소로 돌아와도 증폭 탭의 선택은 유지한다', async () => {
  await render('/amplify?kind=reinforce&slot=weapon:4:5')
  await ready()
  const normal = cost('일반')
  const safe = cost('안전')
  await click('증폭')
  await click('증폭대란')
  await click('강화')
  expect(cost('일반')).toBe(normal)
  expect(cost('안전')).toBe(safe)
  await render(href())
  await ready()
  expect(cost('안전')).toBe(safe)
  await click('증폭')
  expect(control('증폭대란').getAttribute('aria-pressed')).toBe('true')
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

it('경매장 단가를 다시 펼치면 수동 단가가 남고 초기화로 시세를 복원한다', async () => {
  await render()
  await ready()
  const toggle = control('경매장 단가')
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(field('모순의 결정체 단가').closest('[inert]')).not.toBeNull()
  await click('경매장 단가')
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  expect(field('모순의 결정체 단가').closest('[inert]')).toBeNull()
  await fill('모순의 결정체 단가', '70000')
  await click('경매장 단가')
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(field('모순의 결정체 단가').closest('[inert]')).not.toBeNull()
  await click('경매장 단가')
  expect(field('모순의 결정체 단가').value).toBe('70,000')
  await click('초기화')
  expect(field('모순의 결정체 단가').value).toBe('82,000')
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
  await vi.waitFor(() => expect(cost('일반')).toBe('3,186만 8,498 골드'))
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
    expect(cost('일반')).toBe('44만 9,375 골드')
    expect(cost('안전')).toBe('31만 7,675 골드')
    for (const bonus of bonuses) {
      await click(bonus)
    }
    expect(cost('일반')).toBe(normal)
    expect(cost('안전')).toBe('31만 7,675 골드')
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

it('선택한 방법과 구간을 함께 표시하고 추천 행을 선택했을 때만 제목에 추천을 붙인다', async () => {
  await render()
  await ready()
  await fill('조화의 결정체 단가', '6500')
  const route = '+1~4 안전→+5~9 일반→+10 안전→+11 일반'
  expect(container.querySelector('h3')?.textContent).toBe('최적 루트추천')
  expect(routeLines()).toEqual([route])
  expect(container.querySelector('ol button')).toBeNull()
  expect(container.querySelectorAll('ol li')).toHaveLength(4)
  expect(container.querySelector('tbody')?.textContent).toContain('안전 (+10까지)')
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
  await click('최적 루트')
  expect(container.querySelector('h3')?.textContent).toBe('최적 루트추천')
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
  expect(cost('최적 루트')).toBe('850만 802 골드')
  expect(routeLines()).toEqual(['+11 일반', '복구+8~10 안전'])
  await click('일반')
  expect(routeLines()).toEqual(['+11 일반', '복구+8~10 일반'])
  await click('안전')
  expect(routeLines()).toEqual(['+11 안전'])
})

it('증폭 복구 중 다시 실패하는 단계는 첫 확정 성공 단계까지만 한 번씩 표시한다', async () => {
  await render('/amplify?slot=other:8:10')
  await ready()
  await click('일반')
  expect(routeLines()).toEqual(['+9~10 일반', '복구+4~8 일반'])
})

it('안전 무기 강화의 천장과 같은 표본의 재료를 표시하고 일반 강화 보정만 바꾼다', async () => {
  await render('/amplify?kind=reinforce&slot=weapon:10:11')
  await ready()
  expect(field('라이언 코어 단가').value).toBe('120')
  expect(cost('일반')).toBe('1,106만 1,615 골드')
  expect(cost('안전')).toBe('899만 4,411 골드')
  await click('안전')
  await click('1%')
  const panel = field('운 분포').closest('section')!
  expect(panel.textContent).toContain('154만 4,518 골드')
  expect(panel.textContent).toContain('라이언 코어 491개')
  expect(panel.textContent).toContain('100% 천장 7,104만 7,828 골드')
  await fill('운 분포', '98')
  expect(panel.textContent).toContain('하위 2%')
  expect(panel.textContent).not.toContain('라이언 코어 491개')
  await click('코스튬')
  expect(cost('일반')).toBe('1,038만 7,478 골드')
  expect(cost('안전')).toBe('899만 4,411 골드')
  await click('일반')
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
  const input = field('캐릭터 이름')
  await act(async () => input.focus())
  await fill('캐릭터 이름', '캐릭터1')
  await click('검색')
  await vi.waitFor(() => expect(container.textContent).toContain('12부위 합산'))
  expect(document.activeElement).not.toBe(input)
  expect(field('보조장비 목표').closest('tr')?.cells[1].textContent).toBe('+6')
  expect(field('칭호 목표')).toBeNull()
  await click('경매장 단가')
  const price = field('모순의 결정체 단가')
  price.focus()
  await fill('모순의 결정체 단가', '81000')
  await vi.waitFor(() => expect(href()).toContain('81000'))
  expect(document.activeElement).toBe(price)
  expect(container.querySelector('h2')?.textContent).toBe('캐릭터1')
  expect(field('무기 목표').closest('tr')?.querySelector('img')).not.toBeNull()
  await click('초기화')
  await fill('일괄 목표', '3')
  await click('적용')
  expect(container.textContent).toContain('10부위 합산')
  expect(field('보조장비 목표').value).toBe('6')
  expect(cost('일반')).toBe('1,335만 9,600 골드')
  await fill('무기 목표', '4')
  expect(cost('일반')).toBe('1,442만 6,800 골드')
  const distribution = field('운 분포').closest('section')!
  expect(distribution.textContent).toContain('1,442만 6,800 골드')
  expect(distribution.textContent).toContain('모순의 결정체 61개')
  const shared = href()
  expect(decodeURIComponent(shared)).not.toContain('캐릭터1')
  expect(shared).not.toContain('story-buffer')
  await render(shared)
  await ready()
  expect(field('무기 목표').value).toBe('4')
  expect(field('상의 목표').value).toBe('3')
  expect(container.textContent).toContain('전체 합산 운 분포')
  await fill('일괄 목표', '0')
  await click('적용')
  expect(field('운 분포')).toBeNull()
  expect(container.querySelector('.font-mono.text-signal')?.textContent).toBe('0 골드')
  expect(routeLines()).toEqual([])
  await click('직접 입력')
  expect(field('현재').value).toBe('0')
  expect(href()).not.toContain('equipment')
})

it('이름 검색 결과 없음과 장비 요청 오류를 구분한다', async () => {
  await render()
  await fill('캐릭터 이름', '다른이름')
  await click('검색')
  await vi.waitFor(() => expect(container.textContent).toContain('검색 결과가 없어요'))
  server.use(handlers.detailFailure)
  await fill('캐릭터 이름', '캐릭터1')
  await click('검색')
  await vi.waitFor(() => expect(container.textContent).toContain('캐릭터를 불러오지 못했어요'))
  expect(container.textContent).not.toContain('검색 결과가 없어요')
})

it('전체 서버에 동명이인이 있으면 서버를 선택한 뒤에만 장비를 불러온다', async () => {
  server.use(handlers.namesakes)
  await render()
  expect(control('검색 대상').textContent).toBe('전체 서버')
  await fill('캐릭터 이름', '캐릭터1')
  const submit = control('검색')
  submit.focus()
  await click('검색')
  await vi.waitFor(() => expect(control('프레이').textContent).toBe('프레이'))
  expect(document.activeElement).not.toBe(submit)
  expect(field('무기 목표')).toBeNull()
  await click('카인')
  await vi.waitFor(() => expect(field('무기 목표')).not.toBeNull())
  expect(container.querySelector('[role="group"][aria-label="서버"]')).toBeNull()
})

it('현재 수치의 강화, 증폭 색은 계산 탭과 무관하며 익명 공유 주소에서도 유지된다', async () => {
  function checkColors() {
    expect(field('무기 목표').closest('tr')?.querySelector('.text-game-enhance')?.textContent).toBe(
      '+0'
    )
    expect(
      field('보조장비 목표').closest('tr')?.querySelector('.text-game-amplify')?.textContent
    ).toBe('+6')
  }

  await render()
  await fill('캐릭터 이름', '캐릭터1')
  await click('검색')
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

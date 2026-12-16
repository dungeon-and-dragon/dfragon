// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useMyAdventureStore } from '#entities/adventure-guild'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { auctionHandlers, catalogUrl, compareUrl, storyOrbs } from './api/auction-orbs.handlers'
import { http, HttpResponse } from 'msw'
import { categoryOf, type Change } from './auction-orbs'
import { LabAuctionOrbsPage } from './LabAuctionOrbsPage'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  server.use(...auctionHandlers)
  useMyAdventureStore.setState({ adventureName: null })
})

afterEach(async () => {
  server.events.removeAllListeners()
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

async function render(): Promise<void> {
  await act(async () =>
    root.render(
      <TestQueryClient>
        <TestRouter path="/lab/auction-orbs">
          <LabAuctionOrbsPage />
        </TestRouter>
      </TestQueryClient>
    )
  )
}

async function search(name = '모험단1'): Promise<void> {
  const form = container.querySelector<HTMLFormElement>('form')!
  const input = form.querySelector<HTMLInputElement>('input[aria-label="모험단"]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, name)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => form.requestSubmit())
}

async function choose(label: string) {
  const button = [...container.querySelectorAll('button')].find((node) =>
    node.textContent?.includes(label)
  )
  if (!button) {
    throw new Error(label)
  }
  await act(async () => button.click())
}

async function waitFor(label: string) {
  await vi.waitFor(() => expect(container.textContent).toContain(label))
}

it('모험단에서 명성 또는 장비 점수가 오르는 캐릭터를 추천하고 현재 값과 변화량을 표시한다', async () => {
  await render()
  await waitFor('디레지에')
  await search()
  await waitFor('동일 이상 1')
  await waitFor('확인 필요 1')
  expect(container.querySelectorAll('tbody tr')).toHaveLength(4)
  const first = container.querySelector('tbody tr')
  expect(first?.textContent).toContain('136,647+11')
  expect(first?.textContent).toContain('1,388,832+4,100')
  expect(container.querySelector('tbody')?.textContent).toContain('미부여')
  expect(container.querySelector('tbody')?.textContent).toContain('캐릭터5')
  await choose('동일 이상 1')
  expect(container.querySelector('tbody')?.textContent).toContain('-1,400')
  await choose('확인 필요 1')
  expect(container.querySelector('tbody')?.textContent).toContain('캐릭터7')
  await choose('더러운 피를 흘리는 자')
  expect(container.querySelectorAll('tbody tr')).toHaveLength(1)
  expect(container.querySelector('tbody')?.textContent).toContain('캐릭터4')
})

it('검색하기 전에 고른 보주를 모험단 조회 뒤에도 유지한다', async () => {
  await render()
  await waitFor('더러운 피를 흘리는 자')
  await choose('더러운 피를 흘리는 자')
  await search()
  await waitFor('캐릭터4')
  expect(container.querySelector('h1')?.textContent).toBe('더러운 피를 흘리는 자 보주')
})

it('캐릭터 계산 실패를 변화 없음으로 처리하지 않는다', async () => {
  server.use(http.get(compareUrl, () => HttpResponse.error()))
  await render()
  await waitFor('디레지에')
  await search()
  await waitFor('확인 필요 6')
  expect(container.textContent).toContain('동일 이상 0')
  expect(container.querySelector('tbody')).toBeNull()
  server.use(...auctionHandlers)
  await search()
  await waitFor('동일 이상 1')
  expect(container.querySelectorAll('tbody tr')).toHaveLength(4)
})

it('던전 내 모든 보주를 한 번씩 표시하고 캐릭터마다 던전 전체를 한 번 비교한다', async () => {
  const requests: URL[] = []
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url)
    if (url.pathname.includes('/characters/') && url.pathname.endsWith('/auction-orbs')) {
      requests.push(url)
    }
  })
  await render()
  await waitFor('제6사도 디레지에')
  const diregieCards = [...container.querySelectorAll('button[aria-pressed]')].filter((button) =>
    button.textContent?.includes('제6사도 디레지에')
  )
  expect(diregieCards).toHaveLength(1)
  expect(container.querySelector('[aria-label="경매 종류"]')).toBeNull()
  await choose('아포칼립스')
  expect(container.textContent).toContain('정직한 픽툼')
  expect(container.textContent).toContain('종말의 칼날 로페즈')
  expect(container.textContent).not.toContain('제6사도 디레지에')
  await search()
  await waitFor('캐릭터1')
  await choose('종말의 칼날 로페즈')
  await waitFor('캐릭터1')
  await choose('신실한 소코르스')
  await waitFor('캐릭터4')
  expect(new Set(requests.map((url) => url.pathname)).size).toBe(7)
  expect(requests.map((url) => url.search)).toEqual(Array(7).fill('?content=antienbi'))
})

it('선택한 던전의 보주에 카드 정보가 없으면 캐릭터 계산을 요청하지 않는다', async () => {
  const compare = vi.fn(() => HttpResponse.error())
  const orbs = storyOrbs
    .filter((orb) => orb.name === '정직한 픽툼 보주')
    .map((orb) => ({ ...orb, effect: null }))
  server.use(
    http.get(catalogUrl, () => HttpResponse.json({ orbs })),
    http.get(compareUrl, compare)
  )
  await render()
  await waitFor('카드 정보 미확인')
  await search()
  await waitFor('확인 필요 6')
  expect(compare).not.toHaveBeenCalled()
})

it.each([
  [100, 100, 200, 211, 'recommended'],
  [null, null, 200, 211, 'recommended'],
  [100, null, 200, 211, 'recommended'],
  [100, 99, 200, 211, 'recommended'],
  [100, 101, 200, null, 'recommended'],
  [100, 100, 200, 200, 'same'],
  [100, 100, 200, null, 'unknown'],
  [100, 99, null, 211, 'unknown'],
  [100, null, 200, 200, 'unknown'],
  [null, null, null, 211, 'unknown']
] as const)(
  '장비 점수 %s → %s, 명성 %s → %s이면 %s로 분류한다',
  (before, after, fame, nextFame, expected) => {
    const change: Change = {
      id: 1,
      effectId: 'necklace',
      current: null,
      score: { baseline: before, simulated: after },
      fame: { baseline: fame, simulated: nextFame }
    }
    expect(categoryOf(change)).toBe(expected)
  }
)

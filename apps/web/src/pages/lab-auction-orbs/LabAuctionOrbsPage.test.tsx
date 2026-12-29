// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'
import { AccountSessionProvider } from '#entities/account'
import {
  adventureHandlers,
  publicAdventureHandlers,
  ownedCharactersUrl
} from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { API_BASE_URL } from '#shared/api/dfragon-api'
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
  server.use(adventureHandlers.member, adventureHandlers.single)
  server.use(...auctionHandlers)
})

afterEach(async () => {
  server.events.removeAllListeners()
  await act(async () => root.unmount())
  container.remove()
  localStorage.removeItem('dfragon:lab:public-adventure-name')
  vi.unstubAllGlobals()
})

async function render(path = '/lab/auction-orbs'): Promise<void> {
  await act(async () =>
    root.render(
      <TestQueryClient>
        <TestRouter path={path}>
          <AccountSessionProvider>
            <LabAuctionOrbsPage />
          </AccountSessionProvider>
        </TestRouter>
      </TestQueryClient>
    )
  )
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

function orbButton(name: string, dungeon = 'diregie') {
  const rows = container.querySelectorAll<HTMLButtonElement>(`[data-dungeon="${dungeon}"] button`)

  return [...rows].find((node) => node.textContent?.includes(name))
}

async function selectOrb(name = storyOrbs[0].name, dungeon = 'diregie') {
  await vi.waitFor(() => expect(orbButton(name, dungeon)).toBeDefined())
  await act(async () => orbButton(name, dungeon)?.click())
}

function summary() {
  return container.querySelector('.auction-orbs-summary')
}

async function waitFor(label: string) {
  await vi.waitFor(() => expect(container.textContent).toContain(label))
}

it('공개 검색 결과에서 공개 캐릭터만 비교하고 새로고침한다', async () => {
  const refreshes: Request[] = []
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url)
    if (
      url.pathname.endsWith('/characters/auction-orbs') &&
      url.searchParams.get('refresh') === 'true'
    ) {
      refreshes.push(request.clone())
    }
  })
  server.use(adventureHandlers.guest, ...publicAdventureHandlers)
  localStorage.setItem('dfragon:lab:public-adventure-name', '모험단1')
  await render()
  await selectOrb()
  await waitFor('캐릭터1')
  const input = container.querySelector<HTMLInputElement>('input[aria-label="모험단 이름"]')!
  expect(input.value).toBe('모험단1')
  expect(input.closest('.site-panel')?.querySelector('h1')).toBeNull()
  expect(container.querySelector('.site-panel-fill')).toBeNull()
  expect(container.querySelector('tbody')?.textContent).not.toContain('캐릭터5')
  await selectOrb('더러운 피를 흘리는 자')
  await waitFor('캐릭터4')
  expect(container.querySelector('tbody .text-score-buffer')?.textContent).toBe('1,386,993+1,250')
  await choose('새로고침')
  await vi.waitFor(() => expect(refreshes).toHaveLength(1))
  expect(refreshes[0].url).toBe(compareUrl + '?content=diregie&orbId=2&refresh=true')
  expect(await refreshes[0].json()).toEqual([
    { serverId: 'casillas', characterId: 'story-character-4' }
  ])
})

it('내 모험단의 저장 순서를 명성 내림차순, 오름차순 뒤에 복원한다', async () => {
  const [first, second, third, fourth] = storyRankedCharacters(4)
  server.use(
    http.get(ownedCharactersUrl, () =>
      HttpResponse.json({
        adventureName: '모험단1',
        customOrder: true,
        characters: [second, third, first, fourth]
      })
    )
  )
  const names = () =>
    [...container.querySelectorAll('tbody tr a')].map((character) => character.textContent)
  await render()
  await selectOrb()
  await vi.waitFor(() => expect(names()).toEqual(['캐릭터2', '캐릭터3', '캐릭터1']))
  await choose('명성')
  expect(names()).toEqual(['캐릭터1', '캐릭터2', '캐릭터3'])
  await choose('명성')
  expect(names()).toEqual(['캐릭터3', '캐릭터2', '캐릭터1'])
  await choose('명성')
  expect(names()).toEqual(['캐릭터2', '캐릭터3', '캐릭터1'])
  expect(container.querySelector('thead [aria-sort]')).toBeNull()
})

it('공개 비교 결과 그룹은 응답 순서를 따르고 명성을 누르면 선택한 방향으로 정렬한다', async () => {
  const [first, second, third, fourth] = storyRankedCharacters(4)
  server.use(
    adventureHandlers.guest,
    http.get(`${API_BASE_URL}/public/adventures/31/characters`, () =>
      HttpResponse.json({
        adventureId: '31',
        adventureName: '모험단1',
        characters: [second, third, first, fourth]
      })
    ),
    ...publicAdventureHandlers
  )
  const names = () =>
    [...container.querySelectorAll('tbody tr a')].map((character) => character.textContent)
  await render('/lab/auction-orbs?adventureName=모험단1')
  await selectOrb()
  await vi.waitFor(() => expect(names()).toEqual(['캐릭터2', '캐릭터3', '캐릭터1']))
  expect(container.querySelector('thead [aria-sort]')).toBeNull()

  await choose('명성')
  expect(names()).toEqual(['캐릭터1', '캐릭터2', '캐릭터3'])
  await choose('명성')
  expect(names()).toEqual(['캐릭터3', '캐릭터2', '캐릭터1'])
})

it('마부 현황 데스크톱 표는 캐릭터 이름을 한 줄로 표시할 폭을 확보한다', async () => {
  await render()
  await selectOrb()
  await waitFor('캐릭터1')

  expect(container.querySelector('thead [aria-sort]')?.getAttribute('aria-sort')).toBe('descending')
  const name = container.querySelector('.auction-orbs-table tbody a')
  expect(name?.closest('.md\\:min-w-max')).toBeTruthy()
  expect(name?.classList.contains('md:whitespace-normal')).toBe(false)
})

it('모험단에서 명성 또는 장비 점수가 오르는 캐릭터와 현재 값, 변화량을 표시한다', async () => {
  await render()
  await selectOrb()
  await waitFor('상승 없음 1')
  await waitFor('비교 불가 1')
  expect(container.querySelector('form[role="search"]')).toBeNull()
  expect(container.querySelectorAll('tbody tr')).toHaveLength(4)
  const first = container.querySelector('tbody tr')
  expect(first?.textContent).toContain('136,647+11')
  expect(first?.querySelector('.text-score-dealer')?.textContent).toBe('1,388,832+4,100')
  expect(container.querySelector('thead')?.textContent).toContain('명성, 장비 점수')
  const second = container.querySelector('tbody tr:nth-child(2) .text-score-dealer')
  expect(second?.textContent).toBe('1,388,219+8,200')
  expect([...second!.querySelectorAll('.border-dotted')].map((value) => value.textContent)).toEqual(
    ['1,388,219', '+8,200']
  )
  expect(second?.querySelector('[title]')?.getAttribute('title')).toContain('이전 시즌 융합석')
  expect(container.querySelector('tbody')?.textContent).toContain('미부여')
  expect(container.querySelector('tbody')?.textContent).toContain('캐릭터5')
  await choose('상승 없음 1')
  expect(container.querySelector('tbody')?.textContent).toContain('-1,400')
  await choose('비교 불가 1')
  expect(container.querySelector('tbody')?.textContent).toContain('캐릭터7')
  await selectOrb('더러운 피를 흘리는 자')
  await waitFor('캐릭터4')
  const header = container.querySelector('thead')
  expect(header?.textContent).toContain('명성, 버프 점수')
  expect(header?.textContent).not.toContain('장비 점수')
  expect(container.querySelector('tbody .text-score-buffer')?.textContent).toBe('1,386,993+1,250')
  expect(container.querySelectorAll('tbody tr')).toHaveLength(1)
  expect(container.querySelector('tbody')?.textContent).toContain('캐릭터4')
})

it('인증한 모험단끼리 전환하면 선택한 보주를 유지하고 새 모험단의 캐릭터만 표시한다', async () => {
  server.use(adventureHandlers.multiple)
  await render()
  await selectOrb('더러운 피를 흘리는 자')
  await waitFor('캐릭터4')
  const rosterTabs = container.querySelectorAll('[aria-label="모험단 선택"] [role="tab"]')
  expect([...rosterTabs].map((tab) => tab.textContent)).toEqual(['모험단1', '모험단2', '검색'])
  await choose('모험단2')
  await waitFor('캐릭터9')
  expect(container.querySelector('tbody')?.textContent).not.toContain('캐릭터4')
  expect(orbButton('더러운 피를 흘리는 자')?.getAttribute('aria-pressed')).toBe('true')
})

it('첫 보주의 효과와 가격 하나를 먼저 보여 주고 선택하면 해당 보주의 상세와 비교를 표시한다', async () => {
  await render()
  await waitFor('1,930만 골드')
  expect(summary()?.textContent).toContain('제6사도 디레지에 보주')
  expect(summary()?.textContent).toContain('모든 속성 강화 +35')
  expect(summary()?.textContent).toContain('카드 최저가1,930만 골드')
  expect(
    container.querySelector('button[aria-pressed="true"], [aria-label="비교 결과"], table')
  ).toBeNull()
  expect(container.textContent).not.toContain('새로고침')
  expect([...container.querySelectorAll('h1')].map((node) => node.textContent)).toEqual([
    '마부 현황'
  ])
  const cardPriceLabel = /카드 최저가/g
  expect(container.textContent?.match(cardPriceLabel)).toHaveLength(1)

  await selectOrb('붕괴한 광신, 마흐나발 보주')
  expect(summary()?.textContent).toContain('카드 최저가700만 골드')
  const main = summary()?.querySelector('.text-game-enchant')
  expect(main?.textContent).toBe('모든 속성 강화 +25')
  expect(main?.nextElementSibling?.textContent).toBe('올스탯 +100')
  expect(main?.nextElementSibling?.classList.contains('text-fg-muted')).toBe(true)
  const toggle = container.querySelector<HTMLButtonElement>('.auction-orbs-toggle')!
  const panel = container.querySelector<HTMLElement>('.auction-orbs-picker > .collapsible-panel')!

  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(panel.hidden).toBe(true)
  expect(document.activeElement).toBe(toggle)
  await act(async () => toggle.click())
  expect(panel.hidden).toBe(false)
  expect(toggle.getAttribute('aria-controls')).toBe(panel.id)

  await selectOrb('더러운 피를 흘리는 자')
  await waitFor('캐릭터4')
  expect(orbButton('더러운 피를 흘리는 자')?.getAttribute('aria-pressed')).toBe('true')
  expect(summary()?.textContent).toContain('카드 최저가1,640만 골드')
  expect(container.querySelector('tbody')?.textContent).toContain('캐릭터4')
  expect(container.querySelector('tbody')?.textContent).not.toContain('캐릭터1')
})

it('집계 가격이 없거나 이전 API가 가격을 생략하면 대시로 표시한다', async () => {
  const orbs = [
    { ...storyOrbs[0], unitPrice: null },
    { ...storyOrbs[1], unitPrice: undefined }
  ]
  server.use(http.get(catalogUrl, () => HttpResponse.json({ orbs })))
  await render()
  await waitFor('카드 최저가')
  expect(summary()?.textContent).toContain('카드 최저가—')
  await selectOrb('더러운 피를 흘리는 자')
  expect(summary()?.textContent).toContain('카드 최저가—')
})

it('캐릭터 계산 실패를 변화 없음으로 처리하지 않는다', async () => {
  server.use(http.post(compareUrl, () => HttpResponse.error()))
  await render()
  await selectOrb()
  await waitFor('비교 불가 6')
  expect(container.textContent).toContain('상승 없음 0')
  expect(container.querySelector('[role="alert"]')?.textContent).toBe(
    '비교 결과를 받지 못했습니다.'
  )
  expect(container.querySelector('tbody')).toBeNull()
  server.use(...auctionHandlers)
  await choose('새로고침')
  await waitFor('상승 없음 1')
  expect(container.querySelectorAll('tbody tr')).toHaveLength(4)
})

it('던전 이동과 포커스는 비교를 시작하지 않고 직접 고른 보주만 역할에 맞춰 요청한다', async () => {
  const requests: Request[] = []
  server.events.on('request:start', ({ request }) => {
    if (request.url.startsWith(compareUrl)) {
      requests.push(request.clone())
    }
  })
  await render()
  await waitFor('1,930만 골드')
  expect(requests).toEqual([])
  const diregieList = container.querySelector('[data-dungeon="diregie"]')
  expect(diregieList?.querySelectorAll('button[aria-pressed]')).toHaveLength(4)

  await choose('아포칼립스')
  expect(container.querySelector('nav button[aria-current="location"]')?.textContent).toBe(
    '아포칼립스'
  )
  await act(async () => {
    orbButton('종말의 칼날 로페즈', 'antienbi')?.focus()
    container.querySelector('.auction-orbs-list')?.dispatchEvent(new Event('scroll'))
  })
  expect(requests).toEqual([])
  expect(summary()?.textContent).toContain('제6사도 디레지에 보주')

  await selectOrb('종말의 칼날 로페즈', 'antienbi')
  await waitFor('캐릭터1')
  await selectOrb('신실한 소코르스', 'antienbi')
  await waitFor('캐릭터4')
  expect(requests.map((request) => request.url)).toEqual([
    compareUrl + '?content=antienbi&orbId=8',
    compareUrl + '?content=antienbi&orbId=9'
  ])
  const roster = storyRankedCharacters(7)
  expect(await requests[0].json()).toEqual(
    roster
      .filter(({ role }) => role === 'dealer')
      .map(({ serverId, characterId }) => ({ serverId, characterId }))
  )
  expect(await requests[1].json()).toEqual([
    { serverId: 'casillas', characterId: 'story-character-4' }
  ])

  await choose('미카엘라')
  expect(summary()?.textContent).toContain('신실한 소코르스 보주')
  expect(requests).toHaveLength(2)
  await selectOrb(storyOrbs[0].name, 'michaela')
  await waitFor('캐릭터1')
  expect(requests[2].url).toBe(compareUrl + '?content=michaela&orbId=1')
  await selectOrb('종말의 칼날 로페즈', 'antienbi')
  await waitFor('캐릭터1')
  expect(requests).toHaveLength(3)

  await act(async () => root.render(null))
  await render()
  await waitFor('1,930만 골드')
  expect(container.querySelector('table')).toBeNull()
  expect(requests).toHaveLength(3)
})

it('먼저 선택한 보주의 조회가 늦어도 현재 선택한 보주의 결과에 섞이지 않는다', async () => {
  const [character] = storyRankedCharacters(1)
  const started = Promise.withResolvers<Request>()
  const finish = Promise.withResolvers<void>()
  const responded = Promise.withResolvers<void>()
  server.use(
    http.get(ownedCharactersUrl, () =>
      HttpResponse.json({ adventureName: '모험단1', characters: [character] })
    ),
    http.post(compareUrl, async ({ request }) => {
      const orbId = new URL(request.url).searchParams.get('orbId')
      const orb = storyOrbs.find(({ id }) => String(id) === orbId)!
      if (orb.id === 1) {
        started.resolve(request)
        await finish.promise
        responded.resolve()
      }

      const fetchedAt = new Date().toISOString()

      return HttpResponse.json({
        comparisons: [
          {
            serverId: character.serverId,
            characterId: character.characterId,
            comparison: {
              role: character.role,
              fetchedAt,
              results: [
                {
                  id: orb.id,
                  effectId: orb.effect?.id,
                  current: null,
                  fame: { baseline: 10000, simulated: orb.id === 1 ? 10011 : 10033 },
                  score: { baseline: 200, simulated: 200 }
                }
              ]
            }
          }
        ]
      })
    })
  )

  try {
    await render()
    await selectOrb()
    const firstRequest = await started.promise
    await selectOrb('붕괴한 광신, 마흐나발 보주')
    await waitFor('10,000+33')
    expect(firstRequest.signal.aborted).toBe(true)
    await act(async () => {
      finish.resolve()
      await responded.promise
    })
    expect(container.querySelector('tbody')?.textContent).toContain('10,000+33')
    expect(container.querySelector('tbody')?.textContent).not.toContain('10,000+11')
  } finally {
    finish.resolve()
  }
})

it('30명을 다섯 번에 나눠 요청하고 응답 순서가 달라도 실패한 한 명만 비교 불가로 분류한다', async () => {
  const characters = storyRankedCharacters(30).map((character) => ({
    ...character,
    role: 'dealer',
    adventureName: '모험단1'
  }))
  const sizes: number[] = []
  const first = Promise.withResolvers<void>()
  const comparison = {
    role: 'dealer',
    fetchedAt: new Date().toISOString(),
    results: [
      {
        id: storyOrbs[0].id,
        effectId: storyOrbs[0].effect?.id,
        current: null,
        fame: { baseline: 10000, simulated: 10011 },
        score: { baseline: 200, simulated: 200 }
      }
    ]
  }
  server.use(
    http.get(ownedCharactersUrl, () => HttpResponse.json({ adventureName: '모험단1', characters })),
    http.post(compareUrl, async ({ request }) => {
      const batch = (await request.json()) as { serverId: string; characterId: string }[]
      sizes.push(batch.length)
      await first.promise
      const comparisons = batch.reverse().map((identity) => ({
        ...identity,
        comparison: identity.characterId === characters[0].characterId ? null : comparison
      }))

      return HttpResponse.json({ comparisons })
    })
  )
  await render()
  await selectOrb()
  try {
    await waitFor('30명 조회 중')
    await vi.waitFor(() => expect(sizes).toEqual([6]))
    first.resolve()
    await waitFor('상승 29')
    expect(sizes).toEqual([6, 6, 6, 6, 6])
    await choose('비교 불가 1')
    expect(container.querySelectorAll('tbody tr')).toHaveLength(1)
    expect(container.querySelector('tbody')?.textContent).toContain('캐릭터1')
  } finally {
    first.resolve()
  }
})

it('새로고침에 실패한 행은 유지하고 같은 던전의 다른 보주도 성공한 캐릭터만 다시 읽는다', async () => {
  const characters = storyRankedCharacters(7)
  const missed = characters[6].characterId
  const failed = characters[1].characterId
  const refreshed = new Set<string>()
  const firstRefresh = Promise.withResolvers<void>()
  const otherComparison = Promise.withResolvers<void>()
  const requests: { url: string; size: number }[] = []
  server.use(
    http.post(compareUrl, async ({ request }) => {
      const identities = (await request.json()) as { serverId: string; characterId: string }[]
      const query = new URL(request.url).searchParams
      const refresh = query.get('refresh') === 'true'
      const orb = storyOrbs.find(({ id }) => String(id) === query.get('orbId'))!
      requests.push({ url: request.url, size: identities.length })
      if (refresh) {
        await firstRefresh.promise
      }

      if (orb.id === 3 && refreshed.size > 0) {
        await otherComparison.promise
      }

      const comparisons = identities.map((identity) => {
        const { characterId } = identity
        const character = characters.find((row) => row.characterId === characterId)!
        if (refresh && characterId !== failed) {
          refreshed.add(characterId)
        }

        if (
          (refresh && characterId === failed) ||
          (characterId === missed && !refreshed.has(missed))
        ) {
          return { ...identity, comparison: null }
        }

        return {
          ...identity,
          comparison: {
            role: character.role,
            fetchedAt: new Date().toISOString(),
            results: [
              {
                id: orb.id,
                effectId: orb.effect?.id,
                current: null,
                fame: { baseline: 10000, simulated: refreshed.has(characterId) ? 10099 : 10011 },
                score: { baseline: 200, simulated: 200 }
              }
            ]
          }
        }
      })

      return HttpResponse.json({ comparisons })
    })
  )
  await render()
  try {
    await selectOrb('붕괴한 광신, 마흐나발 보주')
    await waitFor('상승 5')
    await selectOrb()
    await waitFor('상승 5')
    expect(container.querySelector('tbody')?.textContent).toContain('10,000+11')

    await choose('새로고침')
    await waitFor('새로고침 중')
    await vi.waitFor(() => expect(requests).toHaveLength(3))
    expect(container.querySelector('tbody')?.textContent).toContain('10,000+11')
    await choose('새로고침 중')
    expect(requests).toHaveLength(3)
    firstRefresh.resolve()
    await waitFor('1명 새로고침 실패')
    expect(container.querySelector('tbody')?.textContent).toContain('10,000+99')
    expect(container.querySelector('tbody')?.textContent).toContain('10,000+11')
    expect(container.textContent).toContain('상승 6')
    expect(requests).toEqual([
      { url: compareUrl + '?content=diregie&orbId=3', size: 6 },
      { url: compareUrl + '?content=diregie&orbId=1', size: 6 },
      { url: compareUrl + '?content=diregie&orbId=1&refresh=true', size: 6 }
    ])

    await selectOrb('붕괴한 광신, 마흐나발 보주')
    await waitFor('5명 조회 중')
    expect([...container.querySelectorAll('tbody a')].map((node) => node.textContent)).toEqual([
      '캐릭터2'
    ])
    otherComparison.resolve()
    await waitFor('상승 6')
    expect(container.querySelector('tbody')?.textContent).toContain('10,000+99')
    expect(requests.slice(3)).toEqual([{ url: compareUrl + '?content=diregie&orbId=3', size: 5 }])
  } finally {
    firstRefresh.resolve()
    otherComparison.resolve()
  }
})

it('다른 보주를 보고 돌아와도 앞서 실행한 새로고침 실패를 선택한 보주에 표시한다', async () => {
  const refresh = Promise.withResolvers<void>()
  const complete = Promise.withResolvers<void>()
  await render()
  await selectOrb('붕괴한 광신, 마흐나발 보주')
  await waitFor('상승 없음 6')
  await selectOrb()
  await waitFor('상승 4')
  server.use(
    http.post(compareUrl, async () => {
      refresh.resolve()
      await complete.promise

      return HttpResponse.error()
    })
  )

  try {
    await choose('새로고침')
    await refresh.promise
    await selectOrb('붕괴한 광신, 마흐나발 보주')
    expect(container.querySelector('[role="alert"]')).toBeNull()
    await selectOrb()
    await waitFor('새로고침 중')
    complete.resolve()
    await waitFor('6명 새로고침 실패')
    await selectOrb('붕괴한 광신, 마흐나발 보주')
    expect(container.querySelector('[role="alert"]')).toBeNull()
  } finally {
    complete.resolve()
  }
})

it('새로고침 도중 모험단을 바꾸면 새 모험단의 비교만 표시한다', async () => {
  const first = { ...storyRankedCharacters(1)[0], adventureName: '모험단1' }
  const next = {
    ...first,
    characterId: 'other',
    characterName: '다른캐릭터',
    adventureName: '모험단2'
  }
  const pendingRefresh = Promise.withResolvers<void>()
  server.use(
    adventureHandlers.multiple,
    http.get(ownedCharactersUrl, ({ params }) =>
      HttpResponse.json({
        adventureName: params.adventureId === '31' ? '모험단1' : '모험단2',
        characters: [params.adventureId === '31' ? first : next]
      })
    ),
    http.post(compareUrl, async ({ request }) => {
      const refresh = new URL(request.url).searchParams.get('refresh') === 'true'
      if (refresh) {
        await pendingRefresh.promise
      }

      const identities = (await request.json()) as { serverId: string; characterId: string }[]

      return HttpResponse.json({
        comparisons: identities.map((identity) => ({
          ...identity,
          comparison: refresh
            ? null
            : {
                role: 'dealer',
                fetchedAt: new Date().toISOString(),
                results: [
                  {
                    id: storyOrbs[0].id,
                    effectId: storyOrbs[0].effect?.id,
                    current: null,
                    fame: { baseline: 10000, simulated: 10011 },
                    score: { baseline: 200, simulated: 200 }
                  }
                ]
              }
        }))
      })
    })
  )
  await render()
  await selectOrb()
  await waitFor('캐릭터1')
  await choose('새로고침')
  await waitFor('새로고침 중')
  await choose('모험단2')
  await waitFor('다른캐릭터')
  pendingRefresh.resolve()
  await vi.waitFor(() =>
    expect(
      [...container.querySelectorAll('button')].find((button) => button.textContent === '새로고침')
        ?.disabled
    ).toBe(false)
  )
  expect(container.querySelector('tbody')?.textContent).toContain('다른캐릭터')
  expect(container.querySelector('tbody')?.textContent).not.toContain('캐릭터1')
  expect(container.querySelector('[role="alert"]')).toBeNull()
})

it('선택한 보주에 카드 정보가 없으면 캐릭터 계산을 요청하지 않는다', async () => {
  const compare = vi.fn(() => HttpResponse.error())
  const orbs = storyOrbs
    .filter((orb) => orb.name === '정직한 픽툼 보주')
    .map((orb) => ({ ...orb, effect: null }))
  server.use(
    http.get(catalogUrl, () => HttpResponse.json({ orbs })),
    http.post(compareUrl, compare)
  )
  await render()
  await waitFor('카드 정보 미확인')
  expect(container.querySelector('[aria-label="비교 결과"]')).toBeNull()
  await selectOrb('정직한 픽툼 보주', 'antienbi')
  await waitFor('비교 불가 6')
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

it.each([
  ['slot_contributions', 'slot_contributions', 101, 0, 'recommended'],
  ['slot_contributions', 'slot_contributions', 100, 0, 'same'],
  ['slot_contributions', 'slot_contributions', 99, 0, 'same'],
  ['slot_contributions', 'legacy_fusion_policy_a', 101, 0, 'unknown'],
  ['legacy_fusion_policy_a', 'legacy_fusion_policy_a_input_gate_diagnostic', 99, 0, 'unknown'],
  ['slot_contributions', undefined, 101, 0, 'unknown'],
  [undefined, 'slot_contributions', 101, 0, 'unknown'],
  ['slot_contributions', 'legacy_fusion_policy_a', 99, 1, 'recommended']
] as const)(
  '근사 방식 %s → %s, 점수 100 → %s, 명성 변화 %s이면 %s로 분류한다',
  (before, after, simulated, fameGain, expected) => {
    const change: Change = {
      id: 1,
      effectId: 'necklace',
      current: null,
      score: {
        baseline: 100,
        simulated,
        ...(before && { baselineSource: before }),
        ...(after && { simulatedSource: after })
      },
      fame: { baseline: 10000, simulated: 10000 + fameGain }
    }

    expect(categoryOf(change)).toBe(expected)
  }
)

it('교체 후에만 근사값이 있으면 증감에만 근사 표시를 붙이고 비교 불가로 분류한다', async () => {
  const character = { ...storyRankedCharacters(1)[0], adventureName: '모험단1' }
  const comparison = {
    role: 'dealer',
    fetchedAt: new Date().toISOString(),
    results: [
      {
        id: storyOrbs[0].id,
        effectId: storyOrbs[0].effect?.id,
        current: null,
        fame: { baseline: 10000, simulated: 10000 },
        score: {
          baseline: 1000,
          simulated: null,
          simulatedApproximate: { value: 1500, source: 'slot_contributions' }
        }
      }
    ]
  }
  server.use(
    http.get(ownedCharactersUrl, () =>
      HttpResponse.json({ adventureName: '모험단1', characters: [character] })
    ),
    http.post(compareUrl, () => HttpResponse.json({ comparisons: [{ ...character, comparison }] }))
  )
  await render()
  await selectOrb()
  await waitFor('비교 불가 1')
  await choose('비교 불가 1')
  const score = container.querySelector('tbody .text-score-dealer')
  expect(score?.textContent).toBe('1,000+500')
  expect(score?.querySelector('.border-dotted')?.textContent).toBe('+500')
})

it('모험단에 역할이 없어도 비교 응답이 버퍼면 현재 마법부여의 올스탯을 강조한다', async () => {
  const characters = [{ ...storyRankedCharacters(4)[3], role: null, adventureName: '모험단1' }]
  const current = {
    status: [
      { name: '지능', value: 110 },
      { name: '캐스트속도', value: '7%' }
    ]
  }
  const results = [
    {
      id: 2,
      effectId: 'buffer',
      current,
      fame: { baseline: 10000, simulated: 10011 },
      score: { baseline: 200, simulated: 200 }
    }
  ]
  const fetchedAt = new Date().toISOString()
  server.use(
    http.get(ownedCharactersUrl, () => HttpResponse.json({ adventureName: '모험단1', characters })),
    http.post(compareUrl, () =>
      HttpResponse.json({
        comparisons: [{ ...characters[0], comparison: { role: 'buffer', fetchedAt, results } }]
      })
    )
  )
  await render()
  await selectOrb('더러운 피를 흘리는 자')
  await waitFor('캐릭터4')
  const main = container.querySelector('tbody .text-game-enchant')
  expect(main?.textContent).toBe('올스탯 +110')
  expect(main?.nextElementSibling?.textContent).toBe('캐스트속도 +7%')
  expect(main?.nextElementSibling?.classList.contains('text-fg-muted')).toBe(true)
  expect(container.querySelector('thead')?.textContent).not.toContain('갱신')
})

it('새로고침은 모험단 목록이나 저장된 결과에서 역할을 확인한 캐릭터만 요청한다', async () => {
  const roster = storyRankedCharacters(4).map((character, index) => {
    const role = index < 2 ? null : character.role

    return { ...character, role }
  })

  const requests: string[][] = []
  server.use(
    http.get(ownedCharactersUrl, () =>
      HttpResponse.json({ adventureName: '모험단1', characters: roster })
    ),
    http.post(compareUrl, async ({ request }) => {
      const refresh = new URL(request.url).searchParams.get('refresh') === 'true'
      const identities = (await request.json()) as { serverId: string; characterId: string }[]
      requests.push(identities.map(({ characterId }) => characterId))
      const comparisons = identities.map((identity) => {
        if (!refresh && identity.characterId !== roster[1].characterId) {
          return { ...identity, comparison: null }
        }

        const fetchedAt = new Date().toISOString()

        return {
          ...identity,
          comparison: {
            role: 'buffer',
            fetchedAt,
            results: [
              {
                id: 2,
                effectId: 'buffer',
                current: null,
                fame: { baseline: 10000, simulated: 10011 },
                score: { baseline: 200, simulated: 200 }
              }
            ]
          }
        }
      })

      return HttpResponse.json({ comparisons })
    })
  )

  await render()
  await selectOrb('더러운 피를 흘리는 자')
  await waitFor('비교 불가 2')
  await choose('새로고침')
  await waitFor('상승 2')
  expect(requests).toEqual([
    ['story-character-1', 'story-character-2', 'story-character-4'],
    ['story-character-2', 'story-character-4']
  ])
})

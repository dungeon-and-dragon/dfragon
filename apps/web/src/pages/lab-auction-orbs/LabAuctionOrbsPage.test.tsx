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

function orbCard(name: string) {
  const heading = [...container.querySelectorAll('article h2')].find(
    (node) => node.textContent === name
  )

  return heading?.closest('article')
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
  await waitFor('캐릭터1')
  const input = container.querySelector<HTMLInputElement>('input[aria-label="모험단 이름"]')!
  expect(input.value).toBe('모험단1')
  expect(input.closest('.site-panel')?.querySelector('h1')).toBeNull()
  expect(container.querySelector('.site-panel-fill')).toBeNull()
  expect(container.querySelector('tbody')?.textContent).not.toContain('캐릭터5')
  await choose('더러운 피를 흘리는 자')
  await waitFor('캐릭터4')
  expect(container.querySelector('tbody .text-score-buffer')?.textContent).toBe('1,386,993+1,250')
  await choose('새로고침')
  await vi.waitFor(() => expect(refreshes).toHaveLength(1))
  expect(await refreshes[0].json()).toEqual(
    storyRankedCharacters(4).map(({ serverId, characterId }) => ({ serverId, characterId }))
  )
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
  await vi.waitFor(() => expect(names()).toEqual(['캐릭터2', '캐릭터3', '캐릭터1']))
  expect(container.querySelector('thead [aria-sort]')).toBeNull()

  await choose('명성')
  expect(names()).toEqual(['캐릭터1', '캐릭터2', '캐릭터3'])
  await choose('명성')
  expect(names()).toEqual(['캐릭터3', '캐릭터2', '캐릭터1'])
})

it('모험단에서 명성 또는 장비 점수가 오르는 캐릭터를 추천하고 현재 값과 변화량을 표시한다', async () => {
  await render()
  await waitFor('디레지에')
  await waitFor('동일 이상 1')
  await waitFor('확인 필요 1')
  expect(container.querySelector('form[role="search"], [role="tablist"]')).toBeNull()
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
  await choose('동일 이상 1')
  expect(container.querySelector('tbody')?.textContent).toContain('-1,400')
  await choose('확인 필요 1')
  expect(container.querySelector('tbody')?.textContent).toContain('캐릭터7')
  await choose('더러운 피를 흘리는 자')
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
  await waitFor('더러운 피를 흘리는 자')
  await choose('더러운 피를 흘리는 자')
  await waitFor('캐릭터4')
  expect([...container.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent)).toEqual([
    '모험단1',
    '모험단2'
  ])
  await choose('모험단2')
  await waitFor('캐릭터9')
  expect(container.querySelector('tbody')?.textContent).not.toContain('캐릭터4')
  expect(container.querySelector('article h2 button[aria-pressed="true"]')?.textContent).toBe(
    '더러운 피를 흘리는 자 보주'
  )
})

it('선택 여부에 관계없이 카드에 최저가와 마법부여를 표시하고 선택한 보주의 비교 결과를 보여 준다', async () => {
  await render()
  await waitFor('1,930만 골드')
  const first = orbCard('제6사도 디레지에 보주')
  const earring = orbCard('붕괴한 광신, 마흐나발 보주')
  const main = earring?.querySelector('.text-game-enchant')
  expect(first?.querySelector('button')?.getAttribute('aria-pressed')).toBe('true')
  expect(earring?.querySelector('button')?.getAttribute('aria-pressed')).toBe('false')
  expect(first?.textContent).toContain('카드 최저가1,930만 골드')
  expect(earring?.textContent).toContain('카드 최저가700만 골드')
  expect(main?.textContent).toBe('모든 속성 강화 +25')
  expect(main?.nextElementSibling?.textContent).toBe('올스탯 +100')
  expect(main?.nextElementSibling?.classList.contains('text-fg-muted')).toBe(true)
  expect([...container.querySelectorAll('h1')].map((node) => node.textContent)).toEqual([
    '마부 현황'
  ])
  expect(container.textContent?.match(/카드 최저가/g)).toHaveLength(4)

  await waitFor('캐릭터1')
  await choose('더러운 피를 흘리는 자')

  const buffer = orbCard('더러운 피를 흘리는 자 보주')
  expect(buffer?.querySelector('button')?.getAttribute('aria-pressed')).toBe('true')
  expect(buffer?.textContent).toContain('카드 최저가1,640만 골드')
  expect(orbCard('제6사도 디레지에 보주')?.textContent).toContain('카드 최저가1,930만 골드')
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
  expect(orbCard('제6사도 디레지에 보주')?.textContent).toContain('카드 최저가—')
  expect(orbCard('더러운 피를 흘리는 자 보주')?.textContent).toContain('카드 최저가—')
})

it('캐릭터 계산 실패를 변화 없음으로 처리하지 않는다', async () => {
  server.use(http.post(compareUrl, () => HttpResponse.error()))
  await render()
  await waitFor('디레지에')
  await waitFor('확인 필요 6')
  expect(container.textContent).toContain('동일 이상 0')
  expect(container.querySelector('tbody')).toBeNull()
  server.use(...auctionHandlers)
  await choose('새로고침')
  await waitFor('동일 이상 1')
  expect(container.querySelectorAll('tbody tr')).toHaveLength(4)
})

it('자동 조회, 던전 전환과 다시 열기에서는 저장된 비교를 읽고 보주 선택에는 재사용한다', async () => {
  const requests: Request[] = []
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url)
    if (url.pathname.includes('/characters/') && url.pathname.endsWith('/auction-orbs')) {
      requests.push(request.clone())
    }
  })
  await render()
  await waitFor('확인 필요 1')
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
  await waitFor('캐릭터1')
  await choose('종말의 칼날 로페즈')
  await waitFor('캐릭터1')
  await choose('신실한 소코르스')
  await waitFor('캐릭터4')
  expect(requests.map((request) => request.url)).toEqual([
    ...Array(2).fill(compareUrl + '?content=diregie'),
    ...Array(2).fill(compareUrl + '?content=antienbi')
  ])
  const batches = await Promise.all(requests.slice(2).map((request) => request.json()))
  expect(batches.map((batch) => batch.length)).toEqual([6, 1])
  expect(batches.flat()).toEqual(
    storyRankedCharacters(7).map(({ serverId, characterId }) => ({ serverId, characterId }))
  )

  await choose('미카엘라')
  await waitFor('캐릭터1')
  await act(async () => root.render(null))
  await render()
  await waitFor('캐릭터1')
  await waitFor('확인 필요 1')
  expect(requests.map((request) => request.url)).toEqual([
    ...Array(2).fill(compareUrl + '?content=diregie'),
    ...Array(2).fill(compareUrl + '?content=antienbi'),
    compareUrl + '?content=michaela',
    ...Array(2).fill(compareUrl + '?content=diregie')
  ])
})

it('30명을 다섯 번에 나눠 요청하고 응답 순서가 달라도 실패한 한 명만 확인 필요로 분류한다', async () => {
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
  await waitFor('디레지에')
  await waitFor('30명 조회 중')
  expect(sizes).toEqual([6])
  first.resolve()
  await waitFor('추천 29')
  expect(sizes).toEqual([6, 6, 6, 6, 6])
  await choose('확인 필요 1')
  expect(container.querySelectorAll('tbody tr')).toHaveLength(1)
  expect(container.querySelector('tbody')?.textContent).toContain('캐릭터1')
})

it('새로고침은 순서대로 요청하고 실패한 캐릭터의 이전 결과를 유지한다', async () => {
  const characters = storyRankedCharacters(7)
  const missed = characters[6].characterId
  const failed = characters[1].characterId
  const refreshed = new Set<string>()
  const firstRefresh = Promise.withResolvers<void>()
  const requests: { url: string; size: number }[] = []
  server.use(
    http.post(compareUrl, async ({ request }) => {
      const identities = (await request.json()) as { serverId: string; characterId: string }[]
      const refresh = new URL(request.url).searchParams.get('refresh') === 'true'
      requests.push({ url: request.url, size: identities.length })
      if (refresh) {
        await firstRefresh.promise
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
                id: storyOrbs[0].id,
                effectId: storyOrbs[0].effect?.id,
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
  await waitFor('디레지에')
  await waitFor('확인 필요 1')
  await choose('미카엘라')
  await waitFor('확인 필요 1')
  await choose('디레지에')
  await waitFor('추천 5')
  expect(container.querySelector('tbody')?.textContent).toContain('10,000+11')

  await choose('새로고침')
  await waitFor('새로고침 중')
  await vi.waitFor(() => expect(requests).toHaveLength(4))
  expect(container.querySelector('tbody')?.textContent).toContain('10,000+11')
  await choose('새로고침 중')
  expect(requests).toHaveLength(4)
  firstRefresh.resolve()
  await waitFor('1명 새로고침 실패')
  expect(container.querySelector('tbody')?.textContent).toContain('10,000+99')
  expect(container.querySelector('tbody')?.textContent).toContain('10,000+11')
  expect(container.textContent).toContain('추천 6')
  expect(requests).toEqual([
    { url: compareUrl + '?content=diregie', size: 6 },
    { url: compareUrl + '?content=diregie', size: 1 },
    { url: compareUrl + '?content=michaela', size: 6 },
    { url: compareUrl + '?content=diregie&refresh=true', size: 6 },
    { url: compareUrl + '?content=diregie&refresh=true', size: 1 }
  ])

  await choose('미카엘라')
  await waitFor('추천 6')
  expect(container.querySelector('tbody')?.textContent).toContain('10,000+99')
  expect(requests.slice(5)).toEqual([{ url: compareUrl + '?content=michaela', size: 5 }])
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
  await waitFor('디레지에')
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

it('선택한 던전의 보주에 카드 정보가 없으면 캐릭터 계산을 요청하지 않는다', async () => {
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

it('교체 후에만 근사값이 있으면 증감에만 근사 표시를 붙이고 확인 필요로 분류한다', async () => {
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
  await waitFor('디레지에')
  await waitFor('확인 필요 1')
  await choose('확인 필요 1')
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
  await waitFor('더러운 피를 흘리는 자')
  await choose('더러운 피를 흘리는 자')
  await waitFor('캐릭터4')
  const main = container.querySelector('tbody .text-game-enchant')
  expect(main?.textContent).toBe('올스탯 +110')
  expect(main?.nextElementSibling?.textContent).toBe('캐스트속도 +7%')
  expect(main?.nextElementSibling?.classList.contains('text-fg-muted')).toBe(true)
  expect(container.querySelector('thead')?.textContent).not.toContain('갱신')
})

// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterContextProvider
} from '@tanstack/react-router'
import { delay, HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { searchedCharacterRow } from './api/character-search.fixture'
import { CHARACTER_SEARCH_URL } from './api/character-search.handlers'
import {
  WORLD_BOSS_RANKINGS_URL,
  worldBossRankingsFixture,
  worldBossRankingsHandler
} from '#entities/ranking/api/world-boss-rankings.handlers'
import { CharacterSearchScreen } from './CharacterSearchScreen'

let container: HTMLDivElement
let root: Root
let queries: Record<string, string>[]

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  queries = []
  container = document.createElement('div')
  document.body.append(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

function respond(reply: () => Response | Promise<Response>): void {
  server.use(
    http.get(CHARACTER_SEARCH_URL, ({ request }) => {
      const { searchParams } = new URL(request.url)
      queries.push(Object.fromEntries(searchParams))

      return reply()
    })
  )
}

function renderScreen(
  screen: React.JSX.Element,
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
): Promise<void> {
  root = createRoot(container)

  return act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <TestRouter>{screen}</TestRouter>
      </QueryClientProvider>
    )
  )
}

function render(): Promise<void> {
  return renderScreen(<CharacterSearchScreen query={{ characterName: '합성', serverId: 'prey' }} />)
}

it('처음에는 본문 중앙보다 위에 전체 서버 검색창을 그리고 hydration 후에 닫은 모험단 이름을 복원한다', async () => {
  function screen(adventureDraft?: string) {
    const history = createMemoryHistory({ initialEntries: ['/'] })

    if (adventureDraft !== undefined) {
      history.replace('/', { adventureDraft })
    }

    const routeTree = createRootRoute()
    const router = createRouter({ routeTree, history })

    return (
      <TestQueryClient>
        <RouterContextProvider router={router}>
          <CharacterSearchScreen />
        </RouterContextProvider>
      </TestQueryClient>
    )
  }

  container.innerHTML = renderToString(screen())
  const panel = container.querySelector(':scope > .site-panel.site-panel-fill')
  expect(panel?.classList.contains('site-empty-search')).toBe(true)
  expect(panel?.querySelector('form[role="search"] [aria-label="검색 대상"]')?.textContent).toBe(
    '전체 서버'
  )
  expect(panel?.querySelector('a[href="/amplify"]')?.textContent).toBe('강화, 증폭 기댓값 계산기')
  expect(container.querySelector('.site-panels')).toBeNull()

  const onRecoverableError = vi.fn()
  await act(async () => {
    root = hydrateRoot(container, screen('모험단1'), { onRecoverableError })
  })
  expect(onRecoverableError).not.toHaveBeenCalled()
  expect(container.querySelector<HTMLInputElement>('input[aria-label="모험단 이름"]')?.value).toBe(
    '모험단1'
  )
})

it('응답을 기다리는 동안 카드 스켈레톤 10개를 표시하고 고른 서버를 제목 상자에 보인다', async () => {
  const requestRankings = vi.fn(() => HttpResponse.json(worldBossRankingsFixture))
  server.use(http.get(WORLD_BOSS_RANKINGS_URL, requestRankings))
  respond(async () => {
    await delay('infinite')

    return HttpResponse.json({ rows: [] })
  })
  await render()

  await vi.waitFor(() =>
    expect(queries).toEqual([{ characterName: '합성', serverId: 'prey', limit: '20' }])
  )
  expect(container.querySelector('.site-panel-fill')).toBeNull()
  expect(container.querySelector('header')?.textContent).toBe('검색서버프레이')
  const busy = container.querySelector('section[aria-label="합성"] [aria-busy="true"]')!
  expect(
    busy.querySelectorAll('li[aria-hidden="true"] .skeleton.search-card-skeleton-figure')
  ).toHaveLength(10)
  expect(busy.querySelector('a, button, table')).toBeNull()
  expect(requestRankings).not.toHaveBeenCalled()
})

function worldBossRows(): HTMLLIElement[] {
  return [...container.querySelectorAll<HTMLLIElement>('section:has(h2) ol > li')]
}

it('홈의 통합 순위는 점수순이며 확인된 캐릭터만 이미지와 상세 링크를 표시한다', async () => {
  server.use(worldBossRankingsHandler)
  await renderScreen(<CharacterSearchScreen />)

  await vi.waitFor(() => expect(worldBossRows()).toHaveLength(10))
  expect(container.querySelector('h2')?.textContent).toBe('월드보스 : 감염지')
  expect(container.querySelector('section :is(select, button, [role="combobox"])')).toBeNull()
  expect(
    worldBossRows()
      .slice(0, 4)
      .map((row) => row.dataset.rarity)
  ).toEqual(['primordial', 'epic', 'legendary', undefined])
  const rows = worldBossRows()
  const first = rows[0]
  const missing = rows[8]
  expect(first?.textContent).toBe('순위 1캐릭터1점수 5,100,000카인버서커')
  expect(missing?.textContent).toBe('순위 9—캐릭터9점수 5,004,000카인뮤즈')
  expect(rows[5]?.textContent).toContain('순위 6')
  expect(first?.querySelector('a')?.getAttribute('href')).toBe(
    '/c/cain/00000000000000000000000000000010'
  )
  expect(first?.querySelector('img')?.getAttribute('src')).toContain(
    '/df/servers/cain/characters/00000000000000000000000000000010?zoom=1'
  )
  expect(missing?.querySelector('a, img')).toBeNull()
  expect(missing?.querySelector('[role="img"][aria-label="캐릭터 이미지 없음"]')).not.toBeNull()
})

it.each([
  ['데이터가 없을 때', () => HttpResponse.json({ weekStart: null, entries: [] })],
  ['요청이 실패할 때', () => new HttpResponse(null, { status: 503 })]
])('홈 순위 %s 검색창을 표시한다', async (_, reply) => {
  const requestRankings = vi.fn(reply)
  server.use(http.get(WORLD_BOSS_RANKINGS_URL, requestRankings))
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await renderScreen(<CharacterSearchScreen />, client)

  await act(async () => {
    await vi.waitFor(() => {
      expect(requestRankings).toHaveBeenCalled()
      expect(client.isFetching()).toBe(0)
    })
  })
  expect(
    container.querySelector('form[role="search"] input[aria-label="캐릭터 이름"]')
  ).not.toBeNull()
  expect(container.querySelector('h2')).toBeNull()
})

it('검색이 실패하면 오류를 알린다', async () => {
  respond(() =>
    HttpResponse.json(
      { error: { code: 'INVALID_SEARCH_QUERY', message: 'API가 보낸 검색 조건 문구' } },
      { status: 400 }
    )
  )
  await render()

  await vi.waitFor(() =>
    expect(container.querySelector('section[aria-label="합성"] [role="alert"]')?.textContent).toBe(
      'API가 보낸 검색 조건 문구'
    )
  )
})

it('카드 전체를 상세로 연결하고 직업과 점수가 없는 캐릭터도 표시한다', async () => {
  const first = searchedCharacterRow({ characterId: 'dealer', adventureName: '합성 모험단' })
  respond(() => {
    const second = searchedCharacterRow({ characterId: 'unknown' })
    const rows = [
      {
        ...first,
        jobName: '귀검사(남)',
        jobGrowName: '眞 웨펀마스터',
        score: { calculator: 'equipment', value: 1_388_832 }
      },
      { ...second, fame: null, score: null }
    ]

    return HttpResponse.json({ rows })
  })
  await render()

  const list = container.querySelector('section[aria-label="합성"]')!
  await vi.waitFor(() => expect(list.querySelectorAll('li > a')).toHaveLength(2))
  expect(list.querySelector('table, button, [aria-busy="true"], [aria-current]')).toBeNull()
  const dealer = list.querySelector('a[href="/c/prey/dealer"]')!
  expect(dealer.textContent).toBe('합성프레이웨펀마스터명성1,000장비 점수1,388,832')
  const unknown = list.querySelector('a[href="/c/prey/unknown"]')!
  expect(unknown.textContent).toBe('합성프레이명성-점수-')
  expect(unknown.querySelector('.character-card-job')).toBeNull()

  const image = dealer.querySelector('img')!
  expect(image.src).toBe(first.imageUrl)
  await act(async () => image.dispatchEvent(new Event('error')))
  expect(dealer.querySelector('[role="img"][aria-label="캐릭터 이미지 없음"]')?.textContent).toBe(
    '-'
  )
  expect(unknown.querySelector('img')).not.toBeNull()
})

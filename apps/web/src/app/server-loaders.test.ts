import { QueryClient } from '@tanstack/react-query'
import { createMemoryHistory, isNotFound } from '@tanstack/react-router'
import { HttpResponse, http } from 'msw'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { server } from '#testing/test-support/msw-server'

// 브라우저 밖(node 환경)에서 route의 loader를 직접 불러, 서버가 화면을 그리기 전에 하는 일을 확인한다.
const API_ORIGIN = 'http://api.internal.test:3000'
const CHARACTER_URL = `${API_ORIGIN}/characters/prey/buffer-1`
const GUILD_URL = `${API_ORIGIN}/guilds/guild-1`
const LAB_ITEMS_URL = `${API_ORIGIN}/lab/items`

type Loader = (match: {
  context: { queryClient: QueryClient }
  location?: { pathname: string }
  params: Record<string, string>
  deps: Record<string, unknown>
}) => Promise<unknown>

let queryClient: QueryClient
let requested: URL[]

function recordRequest({ request }: { request: Request }): void {
  requested.push(new URL(request.url))
}

beforeEach(() => {
  vi.stubEnv('DFRAGON_API_ORIGIN', API_ORIGIN)
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  requested = []
  server.events.on('request:start', recordRequest)
})

afterEach(() => {
  server.events.removeListener('request:start', recordRequest)
  queryClient.clear()
  vi.unstubAllEnvs()
  vi.resetModules()
})

async function loadCharacter(
  params = { serverId: 'prey', characterId: 'buffer-1' }
): Promise<unknown> {
  const { Route } = await import('./routes/c.$serverId.$characterId')
  const loader = Route.options.loader as Loader

  return loader({
    context: { queryClient },
    params,
    location: { pathname: `/c/${params.serverId}/${params.characterId}` },
    deps: {}
  })
}

async function loadGuild(): Promise<unknown> {
  const { Route } = await import('./routes/guilds.$guildId')
  const loader = Route.options.loader as Loader

  return loader({ context: { queryClient }, params: { guildId: 'guild-1' }, deps: {} })
}

it('캐릭터 loader는 서버에서 상세를 받아 캐시에 두고 제목에 쓸 이름을 돌려준다', async () => {
  server.use(
    http.get(CHARACTER_URL, () =>
      HttpResponse.json({
        character: { serverId: 'prey', characterId: 'buffer-1', characterName: '하늘', fame: 1 },
        freshness: { lastSuccessfulFetchAt: '2026-11-09T05:08:00.000Z' },
        card: null
      })
    )
  )

  await expect(loadCharacter()).resolves.toEqual({ characterName: '하늘' })
  expect(queryClient.getQueryData(['character', 'prey', 'buffer-1', 'detail'])).toMatchObject({
    character: { characterName: '하늘' }
  })
})

it.each([
  { serverId: 'invalid', characterId: 'sample' },
  { serverId: 'prey', characterId: 'sample!' }
])('캐릭터 loader는 잘못된 주소 $serverId/$characterId를 조회 전에 거절한다', async (params) => {
  const failure = await loadCharacter(params).catch((error: unknown) => error)

  expect(isNotFound(failure)).toBe(true)
  expect(requested).toEqual([])
})

it('캐릭터 loader는 네트워크 오류가 나면 이름 없이 화면을 그리게 둔다', async () => {
  server.use(http.get(CHARACTER_URL, () => HttpResponse.error()))

  await expect(loadCharacter()).resolves.toEqual({ characterName: null })
})

it('캐릭터 loader는 API가 없는 캐릭터라고 답하면 없는 주소로 처리한다', async () => {
  server.use(
    http.get(CHARACTER_URL, () =>
      HttpResponse.json(
        { error: { code: 'CHARACTER_NOT_FOUND', message: '캐릭터를 찾을 수 없습니다.' } },
        { status: 404 }
      )
    )
  )

  const failure = await loadCharacter().catch((error: unknown) => error)

  expect(isNotFound(failure)).toBe(true)
})

it('캐릭터 loader는 그 밖의 실패에는 이름 없이 끝나 화면을 그리게 둔다', async () => {
  server.use(
    http.get(CHARACTER_URL, () =>
      HttpResponse.json(
        { error: { code: 'INTERNAL_SERVER_ERROR', message: '서버 오류' } },
        { status: 500 }
      )
    )
  )

  await expect(loadCharacter()).resolves.toEqual({ characterName: null })
})

it('길드 loader는 서버에서 길드를 받아 캐시에 두고 제목에 쓸 이름을 돌려준다', async () => {
  server.use(
    http.get(GUILD_URL, () =>
      HttpResponse.json({ guildId: 'guild-1', guildName: '길드1', memberCount: 0, members: [] })
    )
  )

  await expect(loadGuild()).resolves.toEqual({ guildName: '길드1' })
  expect(queryClient.getQueryData(['guild', 'guild-1'])).toMatchObject({ guildName: '길드1' })
})

it('길드 loader는 받지 못하면 이름 없이 끝나 화면을 그리게 둔다', async () => {
  server.use(http.get(GUILD_URL, () => HttpResponse.error()))

  await expect(loadGuild()).resolves.toEqual({ guildName: null })
})

it('실험실 loader가 서버에서 받아 둔 재화와 아이템 아이콘 주소는 내부 API 주소가 아니라 같은 origin의 /api 경로다', async () => {
  const iconPath = '/lab/currencies/1/icon?v=1'
  server.use(
    http.get(LAB_ITEMS_URL, () =>
      HttpResponse.json({
        groups: [
          {
            category: 'WEAPON',
            role: 'dealer',
            tier: '준종결',
            items: [
              {
                itemName: '합성 보주',
                itemId: null,
                itemRarity: null,
                iconPath: '/lab/item-icon?itemName=x&v=1',
                description: null,
                unitPrice: null,
                checkedAt: null,
                cost: { currencyName: '합성 주화', description: null, count: 5, iconPath }
              }
            ]
          }
        ]
      })
    )
  )
  const { Route } = await import('./routes/lab.enchants')
  const { labItemsQuery } = await import('#pages/lab')
  const loader = Route.options.loader as Loader

  await loader({ context: { queryClient }, params: {}, deps: {} })

  const cached = queryClient.getQueryData(labItemsQuery.queryKey)
  expect(cached).toMatchObject({
    groups: [
      {
        items: [
          { iconUrl: '/api/lab/item-icon?itemName=x&v=1', cost: { iconUrl: `/api${iconPath}` } }
        ]
      }
    ]
  })
  expect(JSON.stringify(cached)).not.toContain(API_ORIGIN)
})

function requestedSearches(): string[] {
  return requested.map((url) => `${url.pathname}${url.search}`)
}

it('랭킹 loader는 주소의 필터로 첫 쪽을 서버에서 받아 캐시에 두고 구조화 데이터에 쓸 캐릭터를 돌려준다', async () => {
  const { fameRankingHandlers } = await import('#entities/ranking/api/fame-ranking.handlers')
  const { fameRankingFixture } = await import('#entities/ranking/api/fame-ranking.fixture')
  const { fameRankingQuery } = await import('#entities/ranking')
  const { Route } = await import('./routes/find')
  const loader = Route.options.loader as Loader
  const { queryKey } = fameRankingQuery({ jobId: 'job-1', role: 'buffer' })

  const expectedCharacters = fameRankingFixture.firstPage.characters.map(
    ({ serverId, characterId, characterName }) => ({ serverId, characterId, characterName })
  )

  server.use(fameRankingHandlers.pages)

  await expect(
    loader({ context: { queryClient }, params: {}, deps: { jobId: 'job-1', role: 'buffer' } })
  ).resolves.toEqual({ characters: expectedCharacters })
  expect(requestedSearches()).toEqual(['/rankings/fame?jobId=job-1&role=buffer'])
  expect(queryClient.getQueryData(queryKey)).toEqual({ ...fameRankingFixture.firstPage, page: 1 })
})

it.each([{}, { sort: 'equipmentScore' }, { utm_source: 'share' }, { foo: 'bar' }])(
  '랭킹 loader는 검색 조건이 없는 %j에서 목록을 받지 않는다',
  async (deps) => {
    const { Route } = await import('./routes/find')
    const loader = Route.options.loader as Loader

    await expect(loader({ context: { queryClient }, params: {}, deps })).resolves.toEqual({
      characters: []
    })
    expect(requestedSearches()).toEqual([])
  }
)

it('서버에서 아카이브 주소를 열면 통계 API나 정적 파일을 미리 요청하지 않는다', async () => {
  const { getRouter } = await import('./router')

  for (const path of [
    '/archive',
    '/stats/jobs',
    '/stats/skills-before-after',
    '/clears',
    '/clears/michaela',
    '/clears/closed/nightmare?tab=2'
  ]) {
    const router = getRouter()
    const history = createMemoryHistory({ initialEntries: [path] })
    router.update({ history, context: { queryClient } })
    await router.load()

    expect(router.state.matches.at(-1)?.status, path).toBe('success')
    expect(requestedSearches(), path).toEqual([])
  }
})

it('클리어 상세는 정적 데이터 요청 전에 알 수 없는 콘텐츠를 거절한다', async () => {
  const { Route } = await import('./routes/clears.$content')
  const beforeLoad = Route.options.beforeLoad as (context: object) => void
  const failure = await Promise.resolve()
    .then(() => beforeLoad({ params: { content: 'no-such-content' }, search: {} }))
    .catch((error: unknown) => error)

  expect(isNotFound(failure)).toBe(true)
  expect(requestedSearches()).toEqual([])
})

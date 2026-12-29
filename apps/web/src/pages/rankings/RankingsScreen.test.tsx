// @vitest-environment jsdom
import { useIsFetching } from '@tanstack/react-query'
import { type HttpHandler, HttpResponse, http } from 'msw'
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ItemStats } from '#entities/ranking'
import type { OathCatalog } from '#entities/catalog'
import type { FameRanking, FameRankingFilter, RankedCharacter, SetStats } from '#entities/ranking'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { FAME_RANKING_URL, fameRankingFailure } from '#entities/ranking/api/fame-ranking.handlers'
import {
  FILTER_VISIBILITY_URL,
  filterVisibilityHandlers
} from '#entities/ranking/api/filter-visibility.handlers'
import { ITEM_STATS_URL, itemStatsHandlers } from '#entities/ranking/api/item-stats.handlers'
import { SET_STATS_URL, setStatsHandlers } from '#entities/ranking/api/set-stats.handlers'
import {
  evolutionSkillStats,
  SKILL_STATS_URL,
  skillStatsHandlers
} from '#entities/ranking/api/skill-stats.handlers'
import { storyWeaponMasterCatalog } from '#entities/catalog/api/skill-window.fixture'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import { RANKING_COLUMN_SIZES } from '#shared/ui/table-preferences'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { RankingsScreen } from './RankingsScreen'
import { RANKING_JOBS } from '#entities/character'

let container: HTMLDivElement
let root: Root
let requests: URLSearchParams[]
let setStatsQueries: Record<string, string>[]
let itemStatsQueries: Record<string, string>[]

beforeEach(() => {
  localStorage.clear()
  requests = []
  setStatsQueries = []
  itemStatsQueries = []
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  localStorage.clear()
  vi.unstubAllGlobals()
})

function rankedCharacter(order: number, overrides: Partial<RankedCharacter> = {}): RankedCharacter {
  return {
    serverId: 'cain',
    characterId: `character-${order}`,
    characterName: `합성${order}`,
    adventureName: `모험단${order}`,
    level: 115,
    jobId: 'job-1',
    jobGrowId: 'grow-1',
    jobName: '합성 직업',
    jobGrowName: '眞 합성 전직',
    fame: 100000 - order,
    guildId: null,
    guildName: null,
    role: null,
    score: null,
    equipmentSet: null,
    oathSet: null,
    ...overrides
  }
}

function rankingOf(count: number): FameRanking {
  const characters = Array.from({ length: count }, (_, index) => rankedCharacter(index + 1))
  const pageCount = count > 0 ? 1 : 0

  return { characters, pageCount }
}

// page는 요청에 붙은 쪽 번호이고, 붙지 않은 첫 쪽 요청이면 1이다.
type RankingResponse = (page: number) => FameRanking | Response | Promise<FameRanking | Response>

const PAGE_SIZE = 20

function rankingPage(page: number, total: number): FameRanking {
  const from = (page - 1) * PAGE_SIZE + 1
  const count = Math.max(0, Math.min(PAGE_SIZE, total - from + 1))
  const characters = Array.from({ length: count }, (_, index) => rankedCharacter(from + index))
  const pageCount = Math.ceil(total / PAGE_SIZE)

  return { characters, pageCount }
}

// API처럼 쪽 번호의 20명과 전체 쪽 수를 준다.
function rankingOfTotal(total: number): RankingResponse {
  return (page) => rankingPage(page, total)
}

function respondRanking(response: RankingResponse): void {
  server.use(
    http.get(FAME_RANKING_URL, async ({ request }) => {
      const params = new URL(request.url).searchParams
      requests.push(params)
      const page = Number(params.get('page') ?? '1')
      const body = await response(page)

      if (body instanceof Response) {
        return body
      }

      return HttpResponse.json(body)
    })
  )
}

function queries(): Record<string, string>[] {
  return requests.map((params) => Object.fromEntries(params))
}

type StatsResponses = Readonly<{
  filterVisibility?: HttpHandler
  setStats?: HttpHandler
  oathCatalog?: HttpHandler
  itemStats?: HttpHandler
  skillStats?: HttpHandler
  skillWindow?: readonly HttpHandler[]
}>

async function render(
  ranking: RankingResponse,
  filter: FameRankingFilter = {},
  onFilterChange: (filter: FameRankingFilter) => void = () => {},
  {
    setStats = setStatsHandlers.loading,
    oathCatalog = oathCatalogHandlers.notUploaded,
    itemStats = itemStatsHandlers.loading,
    filterVisibility = filterVisibilityHandlers.choices([]),
    skillStats = skillStatsHandlers.loading,
    skillWindow = skillWindowHandlers([])
  }: StatsResponses = {},
  queryTracker?: ReactNode
): Promise<void> {
  respondRanking(ranking)
  server.use(setStats, oathCatalog, itemStats, filterVisibility, skillStats, ...skillWindow)
  await act(async () =>
    root.render(
      <TestQueryClient>
        <TestRouter>
          <RankingsScreen filter={filter} onFilterChange={onFilterChange} />
          {queryTracker}
        </TestRouter>
      </TestQueryClient>
    )
  )
  await vi.waitFor(() => expect(container.textContent).not.toContain('검색 결과를 받는 중입니다.'))
}

function bodyRows(): HTMLTableRowElement[] {
  return [...container.querySelectorAll<HTMLTableRowElement>('tbody tr:not([aria-hidden])')]
}

function findButton(label: string): HTMLButtonElement | undefined {
  return [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    (button) => button.textContent === label
  )
}

function chip(label: string): HTMLButtonElement {
  return findButton(label)!
}

// 조건 없는 검색은 목록을 그리지 않으므로, 목록 동작을 보는 테스트는 이 조건으로 검색한 화면을 그린다.
const LISTED: FameRankingFilter = { fameFrom: 1 }
const LISTED_QUERY = { fameFrom: '1' }

function confirmButton(): HTMLButtonElement {
  return chip('확인')
}

function confirm(): Promise<void> {
  return act(async () => confirmButton().click())
}

function listSection(): Element | null {
  return container.querySelector('section[aria-label$="검색 결과"]')
}

function pagination(): HTMLElement {
  return container.querySelector<HTMLElement>('nav[aria-label="페이지"]')!
}

function pageButton(label: '이전' | '다음'): HTMLButtonElement {
  return [...pagination().querySelectorAll('button')].find(
    (button) => button.textContent === label
  )!
}

function currentPage(): string | null | undefined {
  return pagination().querySelector('[aria-current="page"]')?.textContent
}

function showNext(): Promise<void> {
  return act(async () => pageButton('다음').click())
}

function showPrevious(): Promise<void> {
  return act(async () => pageButton('이전').click())
}

function firstCharacterName(): string | undefined {
  return bodyRows()[0]?.querySelector('a[href^="/c/"]')?.textContent
}

async function showPageOf(firstName: string, click: () => Promise<void>): Promise<void> {
  await click()
  await vi.waitFor(() => expect(firstCharacterName()).toBe(firstName))
}

it('조건 없는 주소에서는 귀검사(남)를 고른 채 두고 확인을 누르면 목록을 받는다', async () => {
  const onFilterChange = vi.fn()
  await render(
    async () => rankingOf(1),
    {},
    onFilterChange,
    itemResponses(itemStatsOf([['weapon-a', 3]]))
  )
  // 목록 요청은 아이템 통계 요청과 같은 때 나가므로, 아이템 통계 요청이 닿은 뒤에 목록 요청이 없음을 본다.
  await vi.waitFor(() => expect(itemStatsQueries).toHaveLength(1))

  expect(listSection()).toBeNull()
  expect(container.querySelector('table')).toBeNull()
  expect(queries()).toEqual([])
  expect(onFilterChange).not.toHaveBeenCalled()
  expect(chip('귀검사(남)').hasAttribute('data-pressed')).toBe(true)
  expect(chip('웨펀마스터').hasAttribute('data-pressed')).toBe(false)
  expect(chip('초기화').disabled).toBe(true)
  expect(confirmButton().disabled).toBe(false)

  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({ jobId: WEAPON_MASTER.jobId })
  await render(async () => rankingOf(1), onFilterChange.mock.lastCall?.[0])
  expect(queries()).toEqual([{ jobId: WEAPON_MASTER.jobId }])
})

it('기본 직업을 다시 눌러 해제할 수 있고 초기화하면 귀검사(남)로 돌아간다', async () => {
  await render(async () => rankingOf(1))

  await act(async () => chip('귀검사(남)').click())
  expect(chip('귀검사(남)').hasAttribute('data-pressed')).toBe(false)
  expect(confirmButton().disabled).toBe(true)
  expect(chip('초기화').disabled).toBe(false)

  await act(async () => chip('초기화').click())
  expect(chip('귀검사(남)').hasAttribute('data-pressed')).toBe(true)
  expect(confirmButton().disabled).toBe(false)
  expect(chip('초기화').disabled).toBe(true)
  expect(queries()).toEqual([])
})

it('검색 기준만 고른 주소는 목록을 그리지 않고 받지 않으며, 검색 기준만 바꾼 조건으로는 확인을 막는다', async () => {
  const onFilterChange = vi.fn()
  await render(
    async () => rankingOf(1),
    { sort: 'equipmentScore' },
    onFilterChange,
    itemResponses(itemStatsOf([['weapon-a', 3]]))
  )
  // 목록 요청은 아이템 통계 요청과 같은 때 나가므로, 아이템 통계 요청이 닿은 뒤에 목록 요청이 없음을 본다.
  await vi.waitFor(() => expect(itemStatsQueries).toHaveLength(1))

  expect(listSection()).toBeNull()
  expect(queries()).toEqual([])
  expect(confirmButton().disabled).toBe(true)
  expect(chip('초기화').disabled).toBe(false)

  await act(async () => chip('명성').click())
  await act(async () => chip('점수').click())
  expect(confirmButton().disabled).toBe(true)
  await act(async () => chip(RANKING_JOBS[0].name).click())
  expect(confirmButton().disabled).toBe(false)
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith(
    expect.objectContaining({ jobId: RANKING_JOBS[0].jobId, sort: 'equipmentScore' })
  )
})

it('쪽마다 20명을 받아 보이고, 이전은 받아 둔 앞 쪽을 다시 받지 않는다', async () => {
  await render(rankingOfTotal(100), LISTED)

  expect(bodyRows()).toHaveLength(20)
  expect(firstCharacterName()).toBe('합성1')
  expect(pagination().textContent).toBe('이전12345다음')
  expect(pageButton('이전').disabled).toBe(true)
  expect(currentPage()).toBe('1')
  await showPageOf('합성21', showNext)
  expect(currentPage()).toBe('2')
  await showPageOf('합성41', showNext)
  await showPageOf('합성61', showNext)
  await showPageOf('합성81', showNext)
  expect(pageButton('다음').disabled).toBe(true)
  await showPageOf('합성61', showPrevious)

  expect(bodyRows()).toHaveLength(20)
  expect(queries()).toEqual([
    LISTED_QUERY,
    { ...LISTED_QUERY, page: '2' },
    { ...LISTED_QUERY, page: '3' },
    { ...LISTED_QUERY, page: '4' },
    { ...LISTED_QUERY, page: '5' }
  ])
})

it('번호를 누르면 그 쪽을 받아 보이고, API가 준 쪽 수로 누른 쪽을 가운데 둔다', async () => {
  await render(rankingOfTotal(1000), LISTED)

  await showPageOf('합성81', () => act(async () => findButton('5')!.click()))

  expect(currentPage()).toBe('5')
  expect(pagination().textContent).toBe('이전34567다음')
  expect(queries()).toEqual([LISTED_QUERY, { ...LISTED_QUERY, page: '5' }])
})

it('결과가 한 쪽이면 이전과 다음을 모두 막는다', async () => {
  await render(async () => rankingOf(20), LISTED)

  expect(pageButton('이전').disabled).toBe(true)
  expect(pageButton('다음').disabled).toBe(true)
})

it('3쪽에서 필터를 바꾸면 1쪽을 보인다', async () => {
  const weapon = { ...LISTED, itemIds: ['synthetic-weapon'] }
  await render(rankingOfTotal(100), LISTED)
  await render(rankingOfTotal(100), weapon)
  await vi.waitFor(() => expect(firstCharacterName()).toBe('합성1'))
  await showPageOf('합성21', showNext)
  await showPageOf('합성41', showNext)
  expect(currentPage()).toBe('3')

  await render(rankingOfTotal(100), LISTED)

  expect(currentPage()).toBe('1')
  expect(firstCharacterName()).toBe('합성1')
  expect(queries()).toEqual([
    LISTED_QUERY,
    { ...LISTED_QUERY, itemIds: 'synthetic-weapon' },
    { ...LISTED_QUERY, itemIds: 'synthetic-weapon', page: '2' },
    { ...LISTED_QUERY, itemIds: 'synthetic-weapon', page: '3' }
  ])
})

it('열은 캐릭터, 세트, 명성, 점수, 모험단이고 기준인 명성 헤더에 내림차순을 표시하며, 세트 값이나 점수가 없는 행은 그 칸을 -로 그린다', async () => {
  await render(
    async () => ({
      characters: [
        rankedCharacter(1, {
          guildName: '합성 길드',
          equipmentSet: {
            id: '7f788a703a87d783079b41d0fe6448c9',
            name: '영원히 이어지는 황금향 세트'
          },
          oathSet: { id: 16204, name: '야망의 용투 서약', option: '용투 : 용제 강림' },
          score: { calculator: 'equipment', value: 1_388_832, approximate: null }
        }),
        rankedCharacter(2, {
          role: 'buffer',
          score: { calculator: 'buff', value: 4_120_000, approximate: null }
        }),
        rankedCharacter(4, { level: null, jobGrowName: null, jobName: '합성 직업' })
      ],
      pageCount: 1
    }),
    LISTED
  )

  expect([...container.querySelectorAll('thead th')].map((cell) => cell.textContent)).toEqual([
    '캐릭터',
    '세트',
    '명성',
    '점수',
    '모험단'
  ])
  expect(
    [...container.querySelectorAll('thead th[aria-sort="descending"]')].map(
      (cell) => cell.textContent
    )
  ).toEqual(['명성'])
  const [first, second, fourth] = bodyRows().map((row) =>
    [...row.querySelectorAll('td')].map((cell) => cell.textContent)
  )
  expect(first).toEqual([
    '카인합성1합성 전직99,9991,388,832모험단1',
    '황금향용투 : 용제 강림',
    '99,999',
    '1,388,832',
    '모험단1'
  ])
  expect(second?.[3]).toBe('4,120,000')
  expect(fourth).toEqual(['카인합성4합성 직업99,996-모험단4', '-', '99,996', '-', '모험단4'])
  expect(bodyRows()[0].querySelector('a')?.getAttribute('href')).toBe('/c/cain/character-1')
})

function characterLines(row: Element): (string | null)[] {
  const lines = row.querySelector('a[href^="/c/"]')?.closest('span.flex-col')?.children
  const nameLine = lines?.[0]?.textContent ?? null
  const levelLine = lines?.[1]?.textContent ?? null

  return [nameLine, levelLine]
}

it('서버, 이름, 직업명을 한 줄로 두고 만렙이 아니면 직업명 오른쪽 같은 줄에 레벨을, 다음 줄에 명성, 점수, 모험단을 둔다', async () => {
  await render(
    async () => ({
      characters: [rankedCharacter(1), rankedCharacter(2, { level: 110 })],
      pageCount: 1
    }),
    LISTED
  )

  const [maxLevel, belowMax] = bodyRows()
  expect(characterLines(maxLevel!)).toEqual(['카인합성1합성 전직', '99,999-모험단1'])
  expect(characterLines(belowMax!)).toEqual(['카인합성2합성 전직Lv 110', '99,998-모험단2'])
})

it('동명 전직에는 성별을 붙이고 남성 크루세이더는 역할을 알면 함께 표시한다', async () => {
  const maleCrusader = { jobName: '프리스트(남)', jobGrowName: '眞 크루세이더' }
  await render(
    async () => ({
      characters: [
        rankedCharacter(1, { ...maleCrusader, role: 'dealer' }),
        rankedCharacter(2, { ...maleCrusader, role: 'buffer' }),
        rankedCharacter(3, { ...maleCrusader, role: null }),
        rankedCharacter(4, {
          jobName: '프리스트(여)',
          jobGrowName: '眞 크루세이더',
          role: 'buffer'
        }),
        rankedCharacter(5, { jobName: '프리스트(남)', jobGrowName: '眞 인파이터', role: 'dealer' }),
        rankedCharacter(6, { jobName: '격투가(여)', jobGrowName: '眞 넨마스터' })
      ],
      pageCount: 1
    }),
    LISTED
  )

  expect(bodyRows().map((row) => characterLines(row)[0])).toEqual([
    '카인합성1크루세이더(남, 딜러)',
    '카인합성2크루세이더(남, 버퍼)',
    '카인합성3크루세이더(남)',
    '카인합성4크루세이더(여)',
    '카인합성5인파이터(남)',
    '카인합성6넨마스터(여)'
  ])
})

it('빈 결과는 목록 상자에 빈 문구만 둔다', async () => {
  await render(async () => ({ characters: [], pageCount: 0 }), LISTED)

  expect(container.querySelector('section[aria-label="검색 결과"] p')?.textContent).toBe(
    '조건에 맞는 캐릭터가 없습니다.'
  )
  expect(container.querySelector('table')).toBeNull()
})

it('고른 직업으로 목록 이름을 바꾸고, 앞의 眞을 뺀 전직 이름 칩을 고르면 확인을 누를 때만 그 조건으로 검색하며, 고른 직업 칩을 다시 누르면 직업 전체로 돌려 확인을 막는다', async () => {
  const [job] = RANKING_JOBS
  const onFilterChange = vi.fn()
  await render(async () => rankingOf(1), { jobId: job.jobId }, onFilterChange)

  expect(container.querySelector(`section[aria-label="${job.name} 검색 결과"]`)).not.toBeNull()
  expect(chip(job.name).hasAttribute('data-pressed')).toBe(true)
  expect(chip('직업 전체')).toBeUndefined()
  await act(async () => chip('웨펀마스터').click())
  expect(chip('웨펀마스터').hasAttribute('data-pressed')).toBe(true)
  expect(onFilterChange).not.toHaveBeenCalled()
  expect(queries()).toEqual([{ jobId: job.jobId }])
  await confirm()
  expect(onFilterChange).toHaveBeenCalledTimes(1)
  expect(onFilterChange).toHaveBeenLastCalledWith({
    jobId: job.jobId,
    jobGrowId: job.grows[0].jobGrowId
  })
  await act(async () => chip(job.name).click())
  expect(chip(job.name).hasAttribute('data-pressed')).toBe(false)
  expect(rowLabels()).not.toContain('전직')
  expect(confirmButton().disabled).toBe(true)
  expect(chip('초기화').disabled).toBe(false)
  expect(onFilterChange).toHaveBeenCalledTimes(1)
})

it('소울브링어로 검색하면 목록 제목에 전직 이름을 쓴다', async () => {
  await render(async () => rankingOf(1), {
    jobId: '41f1cdc2ff58bb5fdc287be0db2a8df3',
    jobGrowId: '618326026de1a1f1cfba5dbd0b8396e7'
  })

  expect(listSection()?.querySelector('h2')?.textContent).toBe('소울브링어 검색 결과')
})

it('전직이 하나뿐인 제국기사 칩을 고르면 그 전직까지 넘기고, 전직 줄에는 전직 전체 없이 브레이커만 고른 채로 보인다', async () => {
  const jobId = '8d4d2001cdb357e41633c234eb7501b5'
  const breaker = { jobId, jobGrowId: '37495b941da3b1661bc900e68ef3b2c6' }
  const onFilterChange = vi.fn()
  await render(async () => rankingOf(1), {}, onFilterChange)

  await act(async () => chip('제국기사').click())
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith(breaker)

  await render(async () => rankingOf(1), breaker, onFilterChange)
  expect(container.querySelector('section[aria-label="브레이커 검색 결과"]')).not.toBeNull()
  expect(chipLabels()).toEqual(['브레이커'])
  expect(chip('브레이커').getAttribute('aria-pressed')).toBe('true')
})

it('예전 주소처럼 전직이 하나뿐인 직업만 있어도 그 전직을 고른 채로 보인다', async () => {
  await render(async () => rankingOf(1), { jobId: '8d4d2001cdb357e41633c234eb7501b5' })

  expect(chipLabels()).toEqual(['브레이커'])
  expect(chip('브레이커').getAttribute('aria-pressed')).toBe('true')
})

it('필터에 맞춰 직업, 전직을 넘겨 조회하고 실패하면 API 문구 대신 받지 못했다고 알린다', async () => {
  const [job] = RANKING_JOBS
  await render(() => fameRankingFailure('합성 API 오류'), {
    jobId: job.jobId,
    jobGrowId: job.grows[0].jobGrowId
  })

  expect(queries()).toEqual([{ jobId: job.jobId, jobGrowId: job.grows[0].jobGrowId }])
  expect(container.querySelector('[role="alert"]')?.textContent).toBe(
    '검색 결과를 받지 못했습니다.'
  )
})

const MALE_PRIEST = 'f6a4ad30555b99b499c07835f87ce522'
const CRUSADER = '37495b941da3b1661bc900e68ef3b2c6'

function chipLabels(): string[] {
  const growRow = [...container.querySelectorAll('h2')].find(
    (heading) => heading.textContent === '전직'
  )

  return [...(growRow?.parentElement?.querySelectorAll('button[aria-pressed]') ?? [])].map(
    (button) => button.textContent ?? ''
  )
}

it('프리스트(남)는 크루세이더 칩 대신 딜러, 버퍼 칩을 두고 고른 역할을 필터로 넘긴다', async () => {
  const onFilterChange = vi.fn()
  await render(async () => rankingOf(1), { jobId: MALE_PRIEST }, onFilterChange)

  expect(chipLabels()).toEqual([
    '크루세이더(딜러)',
    '크루세이더(버퍼)',
    '인파이터',
    '퇴마사',
    '어벤저'
  ])
  await act(async () => chip('크루세이더(버퍼)').click())
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({
    jobId: MALE_PRIEST,
    jobGrowId: CRUSADER,
    role: 'buffer'
  })
  await act(async () => chip('인파이터').click())
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({
    jobId: MALE_PRIEST,
    jobGrowId: '618326026de1a1f1cfba5dbd0b8396e7'
  })
})

it('크루세이더(딜러)를 고르면 역할로 조회하고 그 칩만 눌린 채 목록 이름에 전직과 역할을 쓰며, 다시 누르면 전직 전체로 돌린다', async () => {
  const onFilterChange = vi.fn()
  await render(
    async () => rankingOf(1),
    { jobId: MALE_PRIEST, jobGrowId: CRUSADER, role: 'dealer' },
    onFilterChange
  )

  expect(queries()).toEqual([{ jobId: MALE_PRIEST, jobGrowId: CRUSADER, role: 'dealer' }])
  expect(listSection()?.getAttribute('aria-label')).toBe('크루세이더(딜러) 검색 결과')
  expect(chip('크루세이더(딜러)').hasAttribute('data-pressed')).toBe(true)
  expect(chip('크루세이더(버퍼)').hasAttribute('data-pressed')).toBe(false)
  await act(async () => chip('크루세이더(딜러)').click())
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({ jobId: MALE_PRIEST })
})

function characterLinks(): string[] {
  return bodyRows().map((row) => row.querySelector('a[href^="/c/"]')?.getAttribute('href') ?? '')
}

it('다른 쪽을 받는 동안 표 자리에 빈 줄을 두고 이전, 번호, 다음을 막으며, 받으면 그 쪽을 보인다', async () => {
  let finish: (page: FameRanking) => void = () => {}
  await render(async (page) => {
    if (page === 1) {
      return rankingPage(1, 25)
    }

    return new Promise<FameRanking>((resolve) => {
      finish = resolve
    })
  }, LISTED)
  await showNext()

  await vi.waitFor(() => expect(container.querySelectorAll('tr[aria-hidden]')).toHaveLength(5))
  expect(bodyRows()).toHaveLength(0)
  expect(pagination().textContent).toBe('이전12다음')
  expect(currentPage()).toBe('2')
  expect([...pagination().querySelectorAll('button')].map((button) => button.disabled)).toEqual([
    true,
    true,
    true
  ])
  await act(async () => finish(rankingPage(2, 25)))
  await vi.waitFor(() => expect(container.querySelectorAll('tr[aria-hidden]')).toHaveLength(0))
  expect(firstCharacterName()).toBe('합성21')
  expect(characterLinks()).toHaveLength(5)
  expect(pageButton('이전').disabled).toBe(false)
  expect(pageButton('다음').disabled).toBe(true)
})

function headings(): string[] {
  return [...container.querySelectorAll('thead th')].map((th) => th.textContent ?? '')
}

it('명성 범위를 query로 보내고, 최고 명성이 있든 없든 순위 열 없이 그린다', async () => {
  await render(async () => rankingOf(3), { fameFrom: 136000, fameTo: 138000 })

  expect(queries()).toEqual([{ fameFrom: '136000', fameTo: '138000' }])
  expect(headings()).toEqual(['캐릭터', '세트', '명성', '점수', '모험단'])
  await render(async () => rankingOf(3), { fameFrom: 136000 })
  expect(queries()).toEqual([{ fameFrom: '136000', fameTo: '138000' }, { fameFrom: '136000' }])
  expect(headings()).toEqual(['캐릭터', '세트', '명성', '점수', '모험단'])
})

it('검색 후 초기화하면 개화 선택을 지우고 기본 직업을 고른 채 목록을 비운다', async () => {
  const onFilterChange = vi.fn()
  await render(
    async () => rankingOf(1),
    {
      jobId: MALE_PRIEST,
      jobGrowId: CRUSADER,
      role: 'buffer',
      equipmentSetId: GOLDEN,
      itemIds: ['synthetic-weapon'],
      evolutions: [{ name: '발도', type: 1 }],
      fameFrom: 136000,
      fameTo: 138000
    },
    onFilterChange
  )
  expect(chip('초기화').disabled).toBe(false)
  await act(async () => chip('초기화').click())
  expect(onFilterChange).toHaveBeenLastCalledWith({})
  await render(async () => rankingOf(1), onFilterChange.mock.lastCall?.[0])
  expect(chip('귀검사(남)').hasAttribute('data-pressed')).toBe(true)
  expect(rowLabels()).not.toContain('스킬 개화')
  expect(chip('초기화').disabled).toBe(true)
  expect(listSection()).toBeNull()
})

it('다른 쪽을 받지 못하면 오류와 함께 이전만 누를 수 있게 두고, 이전을 누르면 앞 쪽을 보인다', async () => {
  await render(async (page) => {
    if (page === 1) {
      return rankingPage(1, 25)
    }

    return fameRankingFailure('합성 API 오류')
  }, LISTED)
  await showNext()

  await vi.waitFor(() =>
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      '검색 결과를 받지 못했습니다.'
    )
  )
  expect(pageButton('이전').disabled).toBe(false)
  expect(pageButton('다음').disabled).toBe(true)
  await showPageOf('합성1', showPrevious)

  expect(container.querySelector('[role="alert"]')).toBeNull()
  expect(currentPage()).toBe('1')
})

const GOLDEN = '7f788a703a87d783079b41d0fe6448c9'
const FAIRY = '4ee7bd5912cda6e2a24c1f36d5202b46'
const DRAGON = 16204
const DIMENSION = 'b9403caf99c157682d1d468d899e9aaa'

// 합성 세트 통계와 서약 카탈로그다. 세트 id, 이름, 선택지 이름은 게임 데이터 그대로다.
const setStats: SetStats = {
  computedAt: '2026-11-18T11:00:27.845Z',
  sampleSize: 6,
  equipmentSets: [
    { setId: FAIRY, name: '소울 페어리 세트', count: 1 },
    { setId: GOLDEN, name: '영원히 이어지는 황금향 세트', count: 2 },
    { setId: DIMENSION, name: '차원 속의 이야기 세트', count: 1 },
    { setId: '13f6edd6dc195fdb8bc76b8349078ef6', name: '오디세이 고급 세트', count: 1 },
    { setId: null, name: null, count: 1 }
  ],
  oathSets: [
    {
      setId: DRAGON,
      name: '야망의 용투 서약',
      count: 4,
      options: [{ name: '용투 : 용제 강림', count: 4 }]
    },
    { setId: null, name: null, count: 2, options: [{ name: null, count: 2 }] }
  ],
  combos: [{ equipmentSetId: null, oathSetId: null, count: 6 }]
}

const oathCatalog: OathCatalog = {
  version: 'synthetic',
  sets: [
    {
      setId: DRAGON,
      name: '야망의 용투 서약',
      icon: null,
      options: ['용제 강림', '세계를 태우는 불꽃', '싸워야만 하는 운명'].map((name) => ({
        name: `용투 : ${name}`,
        icon: '',
        effects: { rare: null, unique: null, legendary: null, epic: null, primitive: null }
      }))
    }
  ],
  items: []
}

function setStatsOf(body: SetStats): HttpHandler {
  return http.get(SET_STATS_URL, ({ request }) => {
    setStatsQueries.push(Object.fromEntries(new URL(request.url).searchParams))

    return HttpResponse.json(body)
  })
}

function setResponses(): StatsResponses {
  return {
    filterVisibility: filterVisibilityHandlers.choices([
      { kind: 'equipmentSet', id: GOLDEN, option: null },
      { kind: 'equipmentSet', id: FAIRY, option: null },
      { kind: 'oathSet', id: String(DRAGON), option: null }
    ]),
    setStats: setStatsOf(setStats),
    oathCatalog: oathCatalogHandlers.catalog(oathCatalog)
  }
}

function setSelect(label: string): HTMLButtonElement {
  return container.querySelector<HTMLButtonElement>(`[role="combobox"][aria-label="${label}"]`)!
}

async function pickOption(label: string, optionText: string): Promise<void> {
  const select = setSelect(label)
  if (select.getAttribute('aria-expanded') !== 'true') {
    await act(async () => select.click())
  }
  const option = await vi.waitFor(() => {
    const listbox = document.querySelector(`[role="listbox"][aria-label="${label}"]`)!
    const found = [...listbox.querySelectorAll<HTMLElement>('[role="option"]')].find(
      (item) => item.textContent === optionText
    )
    expect(found).toBeDefined()

    return found!
  })
  await act(async () => option.click())
}

function optionTexts(label: string): string[] {
  const listbox = document.querySelector(`[role="listbox"][aria-label="${label}"]`)

  return [...(listbox?.querySelectorAll('[role="option"]') ?? [])].map(
    (item) => item.textContent ?? ''
  )
}

it('승인한 세트는 착용 수 순서로 두고 서약 선택지는 처음 카탈로그 위치와 순서를 유지한다', async () => {
  await render(
    async () => rankingOf(1),
    { jobId: RANKING_JOBS[0].jobId, oathSetId: DRAGON },
    () => {},
    {
      ...setResponses(),
      filterVisibility: filterVisibilityHandlers.choices([
        { kind: 'equipmentSet', id: DIMENSION, option: null },
        { kind: 'equipmentSet', id: GOLDEN, option: null },
        { kind: 'oathSet', id: String(DRAGON), option: null },
        { kind: 'oathOption', id: String(DRAGON), option: '용투 : 싸워야만 하는 운명' },
        { kind: 'oathOption', id: String(DRAGON), option: '용투 : 용제 강림' }
      ])
    }
  )

  await act(async () => setSelect('장비 세트').click())
  await vi.waitFor(() =>
    expect(optionTexts('장비 세트')).toEqual(['장비 전체', '황금향', '차원 속의 이야기 세트'])
  )
  expect(setStatsQueries).toEqual([{ sample: 'all' }])
  await act(async () => setSelect('서약 선택지').click())
  await vi.waitFor(() =>
    expect(optionTexts('서약 선택지')).toEqual(['선택지 전체', '용투장 : 왼쪽', '용투장 : 오른쪽'])
  )
})

it('숨긴 장비 세트와 서약 세트, 선택지는 주소의 값으로 표시하고 검색하지만 후보에서는 제외한다', async () => {
  const filter = { equipmentSetId: GOLDEN, oathSetId: DRAGON, oathSetOption: '용투 : 용제 강림' }
  await render(
    async () => rankingOf(1),
    filter,
    () => {},
    {
      ...setResponses(),
      filterVisibility: filterVisibilityHandlers.choices([
        { kind: 'equipmentSet', id: FAIRY, option: null },
        { kind: 'oathOption', id: String(DRAGON), option: '용투 : 용제 강림' },
        { kind: 'oathOption', id: String(DRAGON), option: '용투 : 싸워야만 하는 운명' }
      ])
    }
  )

  await vi.waitFor(() => expect(setSelect('서약 선택지').textContent).toBe('용투장 : 왼쪽'))
  expect(setSelect('장비 세트').textContent).toBe('황금향')
  expect(setSelect('서약 세트').textContent).toBe('용투장')
  expect(queries()).toEqual([{ ...filter, oathSetId: String(DRAGON) }])

  for (const [label, options] of [
    ['장비 세트', ['장비 전체', '페어리']],
    ['서약 선택지', ['선택지 전체']],
    ['서약 세트', ['서약 전체']]
  ] as const) {
    await act(async () => setSelect(label).click())
    await vi.waitFor(() => expect(optionTexts(label)).toEqual(options))
    await pickOption(label, options[0])
    expect(setSelect(label).dataset.filterActive).toBe('false')
  }
})

it('세트를 고르면 직업 필터와 함께 넘기고, 서약 세트를 바꾸면 고른 선택지를 지운다', async () => {
  const onFilterChange = vi.fn()
  const jobId = RANKING_JOBS[0].jobId
  await render(
    async () => rankingOf(1),
    { jobId, oathSetId: DRAGON, oathSetOption: '용투 : 용제 강림' },
    onFilterChange,
    setResponses()
  )

  expect(setSelect('장비 세트').dataset.filterActive).toBe('false')
  expect(setSelect('서약 세트').dataset.filterActive).toBe('true')
  expect(setSelect('서약 선택지').dataset.filterActive).toBe('true')
  await pickOption('장비 세트', '황금향')
  expect(setSelect('장비 세트').dataset.filterActive).toBe('true')
  expect(onFilterChange).not.toHaveBeenCalled()
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({
    jobId,
    equipmentSetId: GOLDEN,
    oathSetId: DRAGON,
    oathSetOption: '용투 : 용제 강림'
  })
  await pickOption('서약 세트', '서약 전체')
  expect(setSelect('서약 세트').dataset.filterActive).toBe('false')
  expect(setSelect('서약 선택지').dataset.filterActive).toBe('false')
  expect(setSelect('서약 선택지').disabled).toBe(true)
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({ jobId, equipmentSetId: GOLDEN })
  await act(async () => chip(RANKING_JOBS[0].name).click())
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({ equipmentSetId: GOLDEN })
})

it('세트로 거르면 세트를 query로 보내고 목록 띠 제목에 고른 세트를 쓴다', async () => {
  const filter = { equipmentSetId: GOLDEN, oathSetId: DRAGON, oathSetOption: '용투 : 용제 강림' }
  await render(
    async () => rankingOf(1),
    filter,
    () => {},
    setResponses()
  )

  expect(queries()).toEqual([{ ...filter, oathSetId: String(DRAGON) }])
  await vi.waitFor(() =>
    expect(
      container.querySelector('section[aria-label="황금향 용투장 : 왼쪽 검색 결과"]')
    ).not.toBeNull()
  )
  expect(setSelect('장비 세트').textContent).toContain('황금향')
  expect(setSelect('서약 선택지').textContent).toContain('용투장 : 왼쪽')
})

it('거른 결과가 비면 조건에 맞는 캐릭터가 없다고 알린다', async () => {
  await render(
    async () => ({ characters: [], pageCount: 0 }),
    { oathSetId: DRAGON },
    () => {},
    setResponses()
  )

  expect(container.querySelector('p.state')?.textContent).toBe('조건에 맞는 캐릭터가 없습니다.')
})

// 합성 아이템 통계다. 유일 장비 이름은 게임 데이터 그대로다. 칭호, 크리쳐, 무기 아바타는 유일 장비 셀렉트에 들지 않아야 하는 부위다.
function itemStatsOf(weapons: readonly [string, number][]): ItemStats {
  return {
    computedAt: '2026-11-18T15:38:47.900Z',
    sampleSize: 10,
    oathUpgrades: [],
    slots: [
      {
        slotId: 'WEAPON',
        items: weapons.map(([itemId, count]) => ({
          itemId,
          name: `무기 ${itemId}`,
          typeDetail: null,
          rarity: '태초',
          level: 115,
          count
        }))
      },
      {
        slotId: 'TITLE',
        items: [
          {
            itemId: 'title-1',
            name: '합성 칭호[30Lv]',
            typeDetail: '칭호',
            rarity: null,
            level: null,
            count: 5
          }
        ]
      },
      {
        slotId: 'RING',
        items: [
          {
            itemId: 'ring-1',
            name: '광휘를 머금은 눈동자',
            typeDetail: null,
            rarity: null,
            level: null,
            count: 7
          }
        ]
      },
      {
        slotId: 'SUPPORT',
        items: [
          {
            itemId: 'support-2',
            name: '합성 보조장비',
            typeDetail: null,
            rarity: null,
            level: null,
            count: 2
          },
          {
            itemId: 'support-1',
            name: '만병을 잉태한 역병의 심장',
            typeDetail: null,
            rarity: null,
            level: null,
            count: 6
          }
        ]
      },
      {
        slotId: 'CREATURE',
        items: [
          {
            itemId: 'creature-1',
            name: '합성 크리쳐[75Lv]',
            typeDetail: null,
            rarity: null,
            level: null,
            count: 4
          }
        ]
      },
      {
        slotId: 'WEAPON_AVATAR',
        items: [
          {
            itemId: 'avatar-1',
            name: '합성 무기 아바타[30Lv]',
            typeDetail: null,
            rarity: null,
            level: null,
            count: 3
          }
        ]
      }
    ]
  }
}

function itemResponses(stats: ItemStats): StatsResponses {
  return {
    filterVisibility: filterVisibilityHandlers.choices(
      stats.slots.flatMap(({ slotId, items }) =>
        items.map(({ itemId }) => ({
          kind: slotId === 'WEAPON' ? 'weapon' : 'uniqueItem',
          id: itemId,
          option: null
        }))
      )
    ),
    itemStats: http.get(ITEM_STATS_URL, ({ request }) => {
      itemStatsQueries.push(Object.fromEntries(new URL(request.url).searchParams))

      return HttpResponse.json(stats)
    })
  }
}

function optionGroups(label: string): string[][] {
  const listbox = document.querySelector(`[role="listbox"][aria-label="${label}"]`)

  return [...(listbox?.querySelectorAll('[role="group"]') ?? [])].map((group) =>
    [...group.children].map((child) => child.textContent ?? '')
  )
}

function optionIcons(label: string): number[] {
  const listbox = document.querySelector(`[role="listbox"][aria-label="${label}"]`)

  return [...(listbox?.querySelectorAll('[role="option"]') ?? [])].map(
    (option) => option.querySelectorAll('img').length
  )
}

it('무기 셀렉트는 많이 낀 순에 무기마다 아이콘을 두고, 유일 장비 셀렉트는 부위별로 묶어 많이 낀 순으로 두며 칭호, 크리쳐, 무기 아바타는 두지 않는다', async () => {
  const jobId = RANKING_JOBS[0].jobId
  await render(
    async () => rankingOf(1),
    { jobId },
    () => {},
    itemResponses(
      itemStatsOf([
        ['weapon-b', 1],
        ['weapon-a', 3]
      ])
    )
  )

  await act(async () => setSelect('무기').click())
  await vi.waitFor(() =>
    expect(optionTexts('무기')).toEqual(['무기 전체', '무기 weapon-a', '무기 weapon-b'])
  )
  expect(optionIcons('무기')).toEqual([0, 1, 1])
  expect(itemStatsQueries).toEqual([{ jobId, sample: 'all' }])
  await act(async () => setSelect('유일 장비').click())
  await vi.waitFor(() =>
    expect(optionGroups('유일 장비')).toEqual([
      ['반지', '광휘를 머금은 눈동자'],
      ['보조장비', '만병을 잉태한 역병의 심장', '합성 보조장비']
    ])
  )
  expect(optionIcons('유일 장비')).toEqual([1, 1, 1])
})

it('무기는 하나만 골라 바꾸고, 유일 장비는 다른 부위를 더하고 고른 것을 다시 누르면 뺀다', async () => {
  const onFilterChange = vi.fn()
  const responses = itemResponses(
    itemStatsOf([
      ['weapon-a', 3],
      ['weapon-b', 1]
    ])
  )
  await render(
    async () => rankingOf(1),
    { itemIds: ['ring-1', 'weapon-a'] },
    onFilterChange,
    responses
  )

  await pickOption('무기', '무기 weapon-b')
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({ itemIds: ['ring-1', 'weapon-b'] })
  await pickOption('유일 장비', '만병을 잉태한 역병의 심장')
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({
    itemIds: ['ring-1', 'support-1', 'weapon-b']
  })
  await pickOption('유일 장비', '광휘를 머금은 눈동자')
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({ itemIds: ['support-1', 'weapon-b'] })
})

it('처음부터 고른 무기와 유일 장비를 각각 해제하면 강조가 사라진다', async () => {
  const responses = itemResponses(itemStatsOf([['weapon-a', 3]]))
  await render(
    async () => rankingOf(1),
    { itemIds: ['ring-1', 'weapon-a'] },
    () => {},
    responses
  )

  await vi.waitFor(() => expect(setSelect('무기').textContent).toBe('무기 weapon-a'))
  expect(setSelect('무기').dataset.filterActive).toBe('true')
  expect(setSelect('유일 장비').dataset.filterActive).toBe('true')

  await pickOption('무기', '무기 전체')
  expect(setSelect('무기').dataset.filterActive).toBe('false')
  expect(setSelect('유일 장비').dataset.filterActive).toBe('true')

  await pickOption('유일 장비', '광휘를 머금은 눈동자')
  expect(setSelect('유일 장비').dataset.filterActive).toBe('false')
})

it('숨긴 무기와 유일 장비는 주소의 값대로 검색하고 각각의 셀렉트에서 해제할 수 있다', async () => {
  const jobId = RANKING_JOBS[0].jobId
  const onFilterChange = vi.fn()
  await render(
    async () => rankingOf(1),
    { jobId, itemIds: ['weapon-a', 'ring-1'] },
    onFilterChange,
    {
      ...itemResponses(
        itemStatsOf([
          ['weapon-a', 3],
          ['weapon-b', 2]
        ])
      ),
      filterVisibility: filterVisibilityHandlers.choices([
        { kind: 'weapon', id: 'weapon-b', option: null },
        { kind: 'uniqueItem', id: 'support-1', option: null }
      ])
    }
  )

  await vi.waitFor(() => expect(setSelect('유일 장비').textContent).toBe('광휘를 머금은 눈동자'))
  expect(setSelect('무기').textContent).toBe('무기 weapon-a')
  expect(queries()).toEqual([{ jobId, itemIds: 'weapon-a,ring-1' }])
  expect(onFilterChange).not.toHaveBeenCalled()

  await act(async () => setSelect('무기').click())
  expect(optionTexts('무기')).toEqual(['무기 전체', '무기 weapon-b'])
  await pickOption('무기', '무기 전체')
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({ jobId, itemIds: ['ring-1'] })

  await act(async () => setSelect('유일 장비').click())
  expect(optionTexts('유일 장비')).toEqual(['유일 장비 전체', '만병을 잉태한 역병의 심장'])
  await pickOption('유일 장비', '유일 장비 전체')
  expect(setSelect('유일 장비').dataset.filterActive).toBe('false')
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({ jobId, itemIds: [] })
})

function FilterVisibilityRequestState() {
  const fetching = useIsFetching({ queryKey: ['ranking-filter-visibility'] })

  return <div hidden data-filter-visibility-fetching={fetching} />
}

it.each([
  ['빈 응답', () => HttpResponse.json({ choices: [] })],
  ['오류 응답', () => new HttpResponse(null, { status: 500 })],
  [
    '잘못된 응답',
    () =>
      HttpResponse.json({
        choices: [
          { kind: 'equipmentSet', id: GOLDEN, option: null },
          { kind: 'weapon', id: 'weapon-a', option: null },
          { kind: 'uniqueItem', id: 'ring-1', option: null },
          { kind: 'oathSet', id: String(DRAGON), option: null },
          { kind: 'oathOption', id: String(DRAGON), option: '용투 : 용제 강림' },
          { kind: 'equipmentSet', id: FAIRY, option: '지원하지 않는 값' }
        ]
      })
  ]
])(
  '승인 목록을 기다리는 중이거나 %s을 받으면 통계에 있는 후보도 보이지 않는다',
  async (_, respond) => {
    const approval = Promise.withResolvers<Response>()
    await render(
      async () => rankingOf(1),
      {
        equipmentSetId: GOLDEN,
        oathSetId: DRAGON,
        oathSetOption: '용투 : 용제 강림',
        itemIds: ['ring-1']
      },
      () => {},
      {
        ...setResponses(),
        ...itemResponses(itemStatsOf([['weapon-a', 3]])),
        filterVisibility: http.get(FILTER_VISIBILITY_URL, () => approval.promise)
      },
      <FilterVisibilityRequestState />
    )

    const dropdowns = [
      ['장비 세트', ['장비 전체']],
      ['무기', ['무기 전체']],
      ['유일 장비', ['유일 장비 전체']],
      ['서약 선택지', ['선택지 전체']],
      ['서약 세트', ['서약 전체']]
    ] as const
    async function expectChoicesHidden() {
      for (const [label, options] of dropdowns) {
        const select = setSelect(label)
        if (select.getAttribute('aria-expanded') !== 'true') {
          await act(async () => select.click())
        }
        expect(optionTexts(label)).toEqual(options)
      }
    }

    await vi.waitFor(() => {
      expect(container.querySelector('[data-filter-visibility-fetching="1"]')).not.toBeNull()
      expect(setSelect('유일 장비').textContent).toBe('광휘를 머금은 눈동자')
      expect(setSelect('서약 선택지').textContent).toBe('용투장 : 왼쪽')
    })
    await expectChoicesHidden()

    await act(async () => approval.resolve(respond()))
    await vi.waitFor(() =>
      expect(container.querySelector('[data-filter-visibility-fetching="0"]')).not.toBeNull()
    )
    await expectChoicesHidden()
  }
)

it('같은 부위의 다른 유일 장비를 고르면 그 부위의 선택을 바꾸고 개수는 늘리지 않는다', async () => {
  const onFilterChange = vi.fn()
  await render(
    async () => rankingOf(1),
    { itemIds: ['support-2', 'ring-1'] },
    onFilterChange,
    itemResponses(itemStatsOf([['weapon-a', 3]]))
  )

  await pickOption('유일 장비', '만병을 잉태한 역병의 심장')
  await confirm()

  expect(onFilterChange).toHaveBeenLastCalledWith({ itemIds: ['ring-1', 'support-1'] })
})

it('itemIds가 든 주소로 들어오면 닫힌 셀렉트에 고른 무기의 아이콘과 이름, 유일 장비의 아이콘과 이름이나 개수를 보인다', async () => {
  const responses = itemResponses(itemStatsOf([['weapon-a', 3]]))
  await render(
    async () => rankingOf(1),
    { itemIds: ['ring-1', 'weapon-a'] },
    () => {},
    responses
  )

  await vi.waitFor(() => expect(setSelect('유일 장비').textContent).toBe('광휘를 머금은 눈동자'))
  expect(setSelect('유일 장비').querySelectorAll('img')).toHaveLength(1)
  expect(setSelect('무기').textContent).toBe('무기 weapon-a')
  expect(setSelect('무기').querySelectorAll('img')).toHaveLength(1)
  await render(
    async () => rankingOf(1),
    { itemIds: ['ring-1', 'support-1'] },
    () => {},
    responses
  )

  await vi.waitFor(() => expect(setSelect('유일 장비').textContent).toBe('2개'))
  expect(setSelect('유일 장비').querySelectorAll('img')).toHaveLength(2)
  expect(setSelect('무기').querySelectorAll('img')).toHaveLength(0)
})

it('무기를 포함해 5개를 고르면 고르지 않은 부위의 유일 장비는 막고, 고른 부위의 다른 아이템은 둔다', async () => {
  const base = itemStatsOf([['weapon-a', 3]])
  // 무기와 유일 장비 넷으로 한도에 닿은 뒤에도 고르지 않은 부위가 남도록 합성 부위 셋을 더해 다섯 부위로 만든다.
  const stats: ItemStats = {
    ...base,
    slots: [
      ...base.slots,
      ...['EARRING', 'MAGIC_STONE', 'SYNTHETIC'].map((slotId) => ({
        slotId,
        items: [
          {
            itemId: `${slotId}-1`,
            name: `합성 ${slotId}`,
            typeDetail: null,
            rarity: null,
            level: null,
            count: 1
          }
        ]
      }))
    ]
  }
  await render(
    async () => rankingOf(1),
    { itemIds: ['weapon-a', 'ring-1', 'support-2', 'EARRING-1', 'MAGIC_STONE-1'] },
    () => {},
    itemResponses(stats)
  )

  await act(async () => setSelect('유일 장비').click())
  const option = (name: string) =>
    [...document.querySelectorAll('[role="listbox"][aria-label="유일 장비"] [role="option"]')].find(
      (item) => item.textContent === name
    )
  await vi.waitFor(() => expect(option('합성 SYNTHETIC')).toBeDefined())

  expect(option('합성 SYNTHETIC')?.hasAttribute('data-disabled')).toBe(true)
  expect(option('만병을 잉태한 역병의 심장')?.hasAttribute('data-disabled')).toBe(false)
})

it('아이템 아이콘을 받지 못해도 옵션 이름은 보인다', async () => {
  await render(
    async () => rankingOf(1),
    {},
    () => {},
    itemResponses(itemStatsOf([['weapon-a', 3]]))
  )

  await act(async () => setSelect('유일 장비').click())
  await vi.waitFor(() => expect(optionIcons('유일 장비')).toEqual([1, 1, 1]))
  const icon = document.querySelector('[role="listbox"][aria-label="유일 장비"] img')!
  await act(async () => icon.dispatchEvent(new Event('error')))

  expect(optionIcons('유일 장비')).toEqual([0, 1, 1])
  expect(optionTexts('유일 장비')).toEqual([
    '광휘를 머금은 눈동자',
    '만병을 잉태한 역병의 심장',
    '합성 보조장비'
  ])
})

it('검색한 전직의 아이템 통계에 없는 무기는 고르던 조건과 검색 조건에서 지우고 유일 장비는 남긴다', async () => {
  const onFilterChange = vi.fn()
  const responses = itemResponses(itemStatsOf([['weapon-a', 3]]))
  const jobId = RANKING_JOBS[0].jobId
  await render(
    async () => rankingOf(1),
    { jobId, itemIds: ['ring-1', 'other-job-weapon'] },
    onFilterChange,
    responses
  )

  await vi.waitFor(() => expect(setSelect('무기').textContent).toBe('무기 전체'))
  expect(setSelect('유일 장비').textContent).toBe('광휘를 머금은 눈동자')
  expect(onFilterChange).toHaveBeenCalledTimes(1)
  expect(onFilterChange).toHaveBeenLastCalledWith({ jobId, itemIds: ['ring-1'] })
})

it('아이템 통계가 비어 있으면 주소의 아이템 필터를 지우지 않는다', async () => {
  const onFilterChange = vi.fn()
  const empty: ItemStats = { computedAt: null, sampleSize: 0, slots: [], oathUpgrades: [] }
  let answered: () => void = () => {}
  const itemStatsAnswered = new Promise<void>((resolve) => {
    answered = resolve
  })
  const itemStats = http.get(ITEM_STATS_URL, () => {
    answered()

    return HttpResponse.json(empty)
  })
  // 빈 아이템 통계를 받은 뒤 화면이 필터를 지우지 않았는지 보려고, 랭킹은 아이템 통계에 응답한 뒤에 돌려준다.
  await render(
    async () => {
      await itemStatsAnswered

      return rankingOf(1)
    },
    { itemIds: ['weapon-x'] },
    onFilterChange,
    { itemStats }
  )

  expect(queries()).toEqual([{ itemIds: 'weapon-x' }])
  expect(onFilterChange).not.toHaveBeenCalled()
})

const SEPARATOR = '---'

// 셀렉트 목록의 줄을 위에서부터 [묶음 라벨, ...무기]로 읽는다. 묶음이 아닌 무기는 라벨이 null이고 구분선은 SEPARATOR다.
function weaponOptionGroups(): (string | null)[][] {
  const listbox = document.querySelector('[role="listbox"][aria-label="무기"]')!

  return [...listbox.children].map((child) => {
    if (child.classList.contains('listbox-separator')) {
      return [SEPARATOR]
    }

    if (child.getAttribute('role') === 'option') {
      return [null, child.textContent]
    }

    const label = child.querySelector('.listbox-group-label')?.textContent ?? null
    const options = [...child.querySelectorAll('[role="option"]')].map(
      (option) => option.textContent
    )

    return [label, ...options]
  })
}

it('직업을 고르지 않으면 무기를 종류별로 묶고, 종류는 그 안 최다 무기 순이며 종류를 모르는 무기는 묶음 없이 맨 끝이다', async () => {
  const stats: ItemStats = {
    computedAt: '2026-11-19T05:26:46.665Z',
    sampleSize: 25,
    oathUpgrades: [],
    slots: [
      {
        slotId: 'WEAPON',
        items: [
          {
            itemId: 'scythe-1',
            name: '낫1',
            typeDetail: '낫',
            rarity: '태초',
            level: 115,
            count: 5
          },
          {
            itemId: 'unknown-1',
            name: '모름1',
            typeDetail: null,
            rarity: '태초',
            level: 115,
            count: 9
          },
          {
            itemId: 'sword-1',
            name: '도1',
            typeDetail: '도',
            rarity: '태초',
            level: 115,
            count: 6
          },
          {
            itemId: 'scythe-2',
            name: '낫2',
            typeDetail: '낫',
            rarity: '태초',
            level: 115,
            count: 4
          },
          { itemId: 'sword-2', name: '도2', typeDetail: '도', rarity: '태초', level: 115, count: 1 }
        ]
      }
    ]
  }
  await render(
    async () => rankingOf(1),
    {},
    () => {},
    itemResponses(stats)
  )

  await act(async () => setSelect('무기').click())
  await vi.waitFor(() =>
    expect(weaponOptionGroups()).toEqual([
      [null, '무기 전체'],
      ['도', '도1', '도2'],
      ['낫', '낫1', '낫2'],
      [SEPARATOR],
      [null, '모름1']
    ])
  )
})

it('직업을 고르면 무기를 종류별로 묶어 게임의 무기 종류 순으로 두고, 묶음 안은 많이 낀 순이며 종류를 모르는 무기는 묶음 없이 맨 끝이다', async () => {
  const weapon = (itemId: string, typeDetail: string | null, count: number) => ({
    itemId,
    name: itemId,
    typeDetail,
    rarity: '태초',
    level: 115,
    count
  })
  const stats: ItemStats = {
    computedAt: '2026-11-19T05:26:46.665Z',
    sampleSize: 40,
    oathUpgrades: [],
    slots: [
      {
        slotId: 'WEAPON',
        items: [
          weapon('모름', null, 10),
          weapon('광검', '광검', 9),
          weapon('도-적게', '도', 2),
          weapon('대검', '대검', 8),
          weapon('도-많이', '도', 7),
          weapon('소검', '소검', 1),
          weapon('둔기', '둔기', 3)
        ]
      }
    ]
  }
  await render(
    async () => rankingOf(1),
    { jobId: RANKING_JOBS[0].jobId },
    () => {},
    itemResponses(stats)
  )

  await act(async () => setSelect('무기').click())
  await vi.waitFor(() =>
    expect(weaponOptionGroups()).toEqual([
      [null, '무기 전체'],
      ['소검', '소검'],
      ['도', '도-많이', '도-적게'],
      ['둔기', '둔기'],
      ['대검', '대검'],
      ['광검', '광검'],
      [SEPARATOR],
      [null, '모름']
    ])
  )
})

it('접두사만 다른 공개 무기를 합치고 같은 종류에 이름이 겹치면 등급과 레벨을 표시한다', async () => {
  const stats: ItemStats = {
    computedAt: '2026-11-19T05:26:46.665Z',
    sampleSize: 60,
    oathUpgrades: [],
    slots: [
      {
        slotId: 'WEAPON',
        items: [
          {
            itemId: 'sick-sword-1',
            name: '검은 질병의 도1',
            typeDetail: '도',
            rarity: '태초',
            level: 115,
            count: 5
          },
          {
            itemId: 'scythe-1',
            name: '낫1',
            typeDetail: '낫',
            rarity: '태초',
            level: 115,
            count: 6
          },
          {
            itemId: 'sword-1',
            name: '도1',
            typeDetail: '도',
            rarity: '태초',
            level: 115,
            count: 4
          },
          {
            itemId: 'scythe-named-sword',
            name: '도1',
            typeDetail: '낫',
            rarity: '태초',
            level: 115,
            count: 1
          },
          {
            itemId: 'epic-1',
            name: '에픽 무기',
            typeDetail: '도',
            rarity: '에픽',
            level: null,
            count: 9
          },
          {
            itemId: 'last-season-1',
            name: '도1',
            typeDetail: '도',
            rarity: '태초',
            level: 110,
            count: 8
          },
          {
            itemId: 'legend-1',
            name: '도1',
            typeDetail: '도',
            rarity: '레전더리',
            level: 115,
            count: 7
          },
          {
            itemId: 'unknown-rarity',
            name: '도1',
            typeDetail: '도',
            rarity: null,
            level: 120,
            count: 3
          },
          {
            itemId: 'unknown-level',
            name: '도1',
            typeDetail: '도',
            rarity: '유니크',
            level: null,
            count: 2
          },
          {
            itemId: 'unknown-1',
            name: '모르는 무기',
            typeDetail: '도',
            rarity: null,
            level: null,
            count: 1
          }
        ]
      }
    ]
  }
  const onFilterChange = vi.fn()
  await render(async () => rankingOf(1), { jobId: RANKING_JOBS[0].jobId }, onFilterChange, {
    ...itemResponses(stats),
    filterVisibility: filterVisibilityHandlers.choices(
      [
        'sick-sword-1',
        'sword-1',
        'scythe-1',
        'scythe-named-sword',
        'last-season-1',
        'legend-1',
        'unknown-rarity',
        'unknown-level'
      ].map((id) => ({ kind: 'weapon', id, option: null }))
    )
  })

  await act(async () => setSelect('무기').click())
  await vi.waitFor(() =>
    expect(weaponOptionGroups()).toEqual([
      [null, '무기 전체'],
      [
        '도',
        '도1 (태초, Lv.115)',
        '도1 (태초, Lv.110)',
        '도1 (레전더리, Lv.115)',
        '도1 (Lv.120)',
        '도1 (유니크)'
      ],
      ['낫', '낫1', '도1']
    ])
  )

  await pickOption('무기', '도1 (태초, Lv.115)')
  expect(setSelect('무기').textContent).toBe('도1 (태초, Lv.115)')
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith(expect.objectContaining({ itemIds: ['sword-1'] }))

  await pickOption('무기', '도1 (Lv.120)')
  expect(setSelect('무기').textContent).toBe('도1 (Lv.120)')
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith(
    expect.objectContaining({ itemIds: ['unknown-rarity'] })
  )
})

it.each(['typeDetail', 'rarity', 'level'] as const)(
  '%s 값이 없는 공개 무기는 접두사만 달라도 각각의 ID로 검색한다',
  async (unknownField) => {
    const weapons = [
      { itemId: 'sword-1', name: '도1', count: 4 },
      { itemId: 'sick-sword-1', name: '검은 질병의 도1', count: 3 }
    ]
    const stats: ItemStats = {
      computedAt: '2026-11-19T05:26:46.665Z',
      sampleSize: 10,
      oathUpgrades: [],
      slots: [
        {
          slotId: 'WEAPON',
          items: weapons.map((weapon) => ({
            ...weapon,
            typeDetail: '도',
            rarity: '태초',
            level: 115,
            [unknownField]: null
          }))
        }
      ]
    }
    let filter: FameRankingFilter = {}
    const onFilterChange = (next: FameRankingFilter) => {
      filter = next
    }
    const response = async () => rankingOf(1)
    const responses = itemResponses(stats)
    await render(response, filter, onFilterChange, responses)

    await act(async () => chip('귀검사(남)').click())
    await act(async () => setSelect('무기').click())
    await vi.waitFor(() =>
      expect(optionTexts('무기')).toEqual(['무기 전체', '도1', '검은 질병의 도1'])
    )

    for (const { itemId, name } of weapons) {
      await pickOption('무기', name)
      await confirm()
      expect(filter).toEqual({ itemIds: [itemId] })

      await render(response, filter, onFilterChange, responses)
      await vi.waitFor(() => expect(queries().at(-1)).toEqual({ itemIds: itemId }))
    }
  }
)

it('접두사가 붙은 무기만 승인하면 미승인 기본형의 ID와 착용 수를 쓰지 않는다', async () => {
  const stats: ItemStats = {
    computedAt: '2026-11-19T05:26:46.665Z',
    sampleSize: 20,
    oathUpgrades: [],
    slots: [
      {
        slotId: 'WEAPON',
        items: [
          {
            itemId: 'sword-1',
            name: '도1',
            typeDetail: '도',
            rarity: '태초',
            level: 115,
            count: 10
          },
          {
            itemId: 'sick-sword-1',
            name: '검은 질병의 도1',
            typeDetail: '도',
            rarity: '태초',
            level: 115,
            count: 2
          },
          {
            itemId: 'sword-2',
            name: '도2',
            typeDetail: '도',
            rarity: '태초',
            level: 115,
            count: 5
          }
        ]
      }
    ]
  }
  const onFilterChange = vi.fn()
  await render(async () => rankingOf(1), {}, onFilterChange, {
    ...itemResponses(stats),
    filterVisibility: filterVisibilityHandlers.choices([
      { kind: 'weapon', id: 'sick-sword-1', option: null },
      { kind: 'weapon', id: 'sword-2', option: null }
    ])
  })

  await act(async () => setSelect('무기').click())
  await vi.waitFor(() =>
    expect(weaponOptionGroups()).toEqual([
      [null, '무기 전체'],
      ['도', '도2', '도1']
    ])
  )
  await pickOption('무기', '도1')
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({
    jobId: WEAPON_MASTER.jobId,
    itemIds: ['sick-sword-1']
  })
})

const WEAPON_MASTER = RANKING_JOBS[0]
const GROW_FILTER: FameRankingFilter = {
  jobId: WEAPON_MASTER.jobId,
  jobGrowId: WEAPON_MASTER.grows[0].jobGrowId
}

function evolutionResponses(names: readonly string[] = ['발도', '환영검무']): StatsResponses {
  return {
    skillStats: skillStatsHandlers.of(evolutionSkillStats(names)),
    skillWindow: skillWindowHandlers([storyWeaponMasterCatalog])
  }
}

function rowLabels(): string[] {
  return [...container.querySelectorAll('h2')].map((heading) => heading.textContent ?? '')
}

function evolutionButton(label: string): HTMLButtonElement {
  return container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!
}

it('직업이나 전직을 고르지 않으면 스킬 개화 줄을 두지 않고 개화 스킬도 받지 않는다', async () => {
  let skillStatsRequests = 0
  const responses: StatsResponses = {
    ...evolutionResponses(),
    skillStats: http.get(SKILL_STATS_URL, () => {
      skillStatsRequests += 1

      return HttpResponse.json(evolutionSkillStats(['발도']))
    })
  }
  await render(
    async () => rankingOf(1),
    {},
    () => {},
    responses
  )
  await render(
    async () => rankingOf(1),
    { jobId: WEAPON_MASTER.jobId },
    () => {},
    responses
  )

  expect(rowLabels()).not.toContain('스킬 개화')
  expect(skillStatsRequests).toBe(0)
})

it('전직을 고르면 스킬 개화 줄에 스킬마다 개화 이름 두 개를 두고, 개화를 고르면 그 선택을 필터로 넘긴다', async () => {
  const onFilterChange = vi.fn()
  await render(async () => rankingOf(1), GROW_FILTER, onFilterChange, evolutionResponses())

  await vi.waitFor(() => expect(evolutionButton('발도 명가의 손놀림')).not.toBeNull())
  expect(rowLabels()).toContain('스킬 개화')
  expect(
    [...container.querySelectorAll('button[aria-pressed]')]
      .map((button) => button.getAttribute('aria-label'))
      .filter((label) => label?.startsWith('발도') || label?.startsWith('환영검무'))
  ).toEqual(['발도 명가의 손놀림', '발도 속전속결', '환영검무 그림자 유희', '환영검무 무형검무'])
  await act(async () => evolutionButton('발도 명가의 손놀림').click())
  await confirm()

  expect(onFilterChange).toHaveBeenLastCalledWith({
    ...GROW_FILTER,
    evolutions: [{ name: '발도', type: 1 }]
  })
})

it('스킬 개화의 갈래 버튼에 마우스를 올리면 그 갈래의 개화 이름과 설명을 Tooltip으로 보인다', async () => {
  await render(
    async () => rankingOf(1),
    GROW_FILTER,
    () => {},
    evolutionResponses()
  )
  await vi.waitFor(() => expect(evolutionButton('발도 속전속결')).not.toBeNull())

  await act(async () => {
    evolutionButton('발도 속전속결').dispatchEvent(new MouseEvent('mouseenter'))
  })

  const popup = await vi.waitFor(() => {
    const open = document.querySelector('[data-base-ui-portal] > [data-open]')
    if (open === null) {
      throw new Error('Tooltip이 열리지 않았다')
    }

    return open
  })
  expect(popup.textContent).toBe('Ⅱ 속전속결합성 설명합성 설명')
})

it('고른 개화가 든 필터로 들어오면 그 개화를 눌린 채 두고 목록 요청에 개화를 붙이며, 다른 개화를 누르면 그 스킬의 선택만 바꾼다', async () => {
  const onFilterChange = vi.fn()
  const filter: FameRankingFilter = {
    ...GROW_FILTER,
    evolutions: [
      { name: '발도', type: 1 },
      { name: '환영검무', type: 2 }
    ]
  }
  await render(async () => rankingOf(1), filter, onFilterChange, evolutionResponses())

  await vi.waitFor(() =>
    expect(evolutionButton('발도 명가의 손놀림').getAttribute('aria-pressed')).toBe('true')
  )
  expect(evolutionButton('발도 속전속결').getAttribute('aria-pressed')).toBe('false')
  expect(evolutionButton('환영검무 무형검무').getAttribute('aria-pressed')).toBe('true')
  expect(queries()).toEqual([{ ...GROW_FILTER, evolutions: '발도~1,환영검무~2' }])
  await act(async () => evolutionButton('발도 속전속결').click())
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({
    ...filter,
    evolutions: [
      { name: '환영검무', type: 2 },
      { name: '발도', type: 2 }
    ]
  })
  await act(async () => evolutionButton('환영검무 무형검무').click())
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({
    ...filter,
    evolutions: [{ name: '발도', type: 2 }]
  })
})

it('전직을 바꾸면 개화 선택을 지운 필터를 넘긴다', async () => {
  const onFilterChange = vi.fn()
  await render(
    async () => rankingOf(1),
    { ...GROW_FILTER, evolutions: [{ name: '발도', type: 1 }] },
    onFilterChange,
    evolutionResponses()
  )

  await act(async () => chip(WEAPON_MASTER.grows[1].name).click())
  await confirm()

  expect(onFilterChange).toHaveBeenLastCalledWith({
    jobId: WEAPON_MASTER.jobId,
    jobGrowId: WEAPON_MASTER.grows[1].jobGrowId
  })
})

it('개화를 다섯 스킬에서 고르면 고르지 않은 스킬의 개화는 막는다', async () => {
  const names = ['가', '나', '다', '라', '마', '바']
  const evolutions = names.slice(0, 5).map((name) => ({ name, type: 1 as const }))
  await render(
    async () => rankingOf(1),
    { ...GROW_FILTER, evolutions },
    () => {},
    evolutionResponses(names)
  )

  await vi.waitFor(() => expect(evolutionButton('바 개화 Ⅰ')).not.toBeNull())
  expect(evolutionButton('바 개화 Ⅰ').disabled).toBe(true)
  expect(evolutionButton('가 개화 Ⅱ').disabled).toBe(false)
})

it('그 전직에 개화 스킬이 없으면 스킬 개화 줄을 두지 않는다', async () => {
  await render(
    async () => rankingOf(1),
    GROW_FILTER,
    () => {},
    evolutionResponses([])
  )
  await vi.waitFor(() => expect(container.querySelector('[aria-busy="true"]')).toBeNull())
  expect(rowLabels()).not.toContain('스킬 개화')
})

it('개화 스킬을 받지 못하면 문구와 다시 시도를 두고, 다시 시도하면 다시 받아 개화를 보인다', async () => {
  let skillStatsRequests = 0
  await render(
    async () => rankingOf(1),
    GROW_FILTER,
    () => {},
    {
      skillStats: http.get(SKILL_STATS_URL, () => {
        skillStatsRequests += 1

        if (skillStatsRequests > 1) {
          return HttpResponse.json(evolutionSkillStats(['발도']))
        }

        return HttpResponse.json(
          { error: { code: 'INTERNAL_SERVER_ERROR', message: '실패' } },
          { status: 500 }
        )
      }),
      skillWindow: skillWindowHandlers([storyWeaponMasterCatalog])
    }
  )

  await vi.waitFor(() =>
    expect(
      [...container.querySelectorAll('[role="alert"]')].map((alert) => alert.textContent)
    ).toContain('개화 스킬을 받지 못했습니다.')
  )
  await act(async () => chip('다시 시도').click())
  await vi.waitFor(() => expect(evolutionButton('발도 명가의 손놀림')).not.toBeNull())
})

function rangeInputs(): HTMLInputElement[] {
  return [...container.querySelectorAll<HTMLInputElement>('input[inputmode="numeric"]')]
}

it('검색 기준을 바꾸면 넣어 둔 범위를 비우고 그 기준으로 넘긴다', async () => {
  const onFilterChange = vi.fn()
  await render(
    async () => rankingOf(1),
    { jobId: WEAPON_MASTER.jobId, fameFrom: 136000 },
    onFilterChange
  )

  expect(
    [...container.querySelectorAll('[aria-label="검색 기준"] button')].map(
      (button) => button.textContent
    )
  ).toEqual(['명성', '점수'])
  expect(chip('명성').getAttribute('aria-pressed')).toBe('true')
  await act(async () => chip('명성').click())
  expect(rangeInputs()[0]?.value).toBe('136,000')
  await act(async () => chip('점수').click())
  expect(rangeInputs().map((input) => input.value)).toEqual(['', ''])
  expect(onFilterChange).not.toHaveBeenCalled()
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({
    jobId: WEAPON_MASTER.jobId,
    sort: 'equipmentScore',
    scoreFrom: undefined,
    scoreTo: undefined
  })

  await render(
    async () => rankingOf(1),
    { sort: 'equipmentScore', scoreFrom: 1300000 },
    onFilterChange
  )
  await act(async () => chip('명성').click())
  expect(chip('명성').getAttribute('aria-pressed')).toBe('true')
  expect(rangeInputs().map((input) => input.value)).toEqual(['', ''])
  expect(confirmButton().disabled).toBe(true)
  expect(onFilterChange).toHaveBeenCalledTimes(1)
})

it('점수 범위를 유지하면서 남성 크루세이더의 역할과 직업 전체에 맞는 점수로 검색한다', async () => {
  const onFilterChange = vi.fn()
  await render(
    async () => rankingOf(1),
    { jobId: MALE_PRIEST, jobGrowId: CRUSADER, role: 'buffer' },
    onFilterChange
  )

  await act(async () => chip('점수').click())
  const [from] = rangeInputs()
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(from, '240000')
    from!.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({
    jobId: MALE_PRIEST,
    jobGrowId: CRUSADER,
    role: 'buffer',
    sort: 'buffScore',
    scoreFrom: 240000
  })

  await act(async () => chip('크루세이더(딜러)').click())
  expect(rangeInputs()[0]?.value).toBe('240,000')
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({
    jobId: MALE_PRIEST,
    jobGrowId: CRUSADER,
    role: 'dealer',
    sort: 'equipmentScore',
    scoreFrom: 240000
  })

  await act(async () => chip('크루세이더(버퍼)').click())
  await act(async () => chip('프리스트(남)').click())
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({ sort: 'equipmentScore', scoreFrom: 240000 })
})

function headingButton(label: string): HTMLButtonElement {
  const button = [...container.querySelectorAll<HTMLButtonElement>('thead th button')].find(
    (candidate) => candidate.textContent === label
  )

  if (button === undefined) {
    throw new Error(`${label} 헤더 버튼이 없습니다.`)
  }

  return button
}

it('헤더에서 명성과 점수를 바꾸면 전직에 맞는 기준으로 넘기고 넣어 둔 범위를 비운다', async () => {
  const onFilterChange = vi.fn()
  await render(
    async () => rankingOf(1),
    { jobId: WEAPON_MASTER.jobId, fameFrom: 136000 },
    onFilterChange
  )

  await act(async () => headingButton('점수').click())
  expect(onFilterChange).toHaveBeenLastCalledWith({
    jobId: WEAPON_MASTER.jobId,
    sort: 'equipmentScore',
    scoreFrom: undefined,
    scoreTo: undefined
  })

  await render(
    async () => rankingOf(1),
    { jobId: MALE_PRIEST, jobGrowId: CRUSADER, role: 'buffer', fameFrom: 136000 },
    onFilterChange
  )
  await act(async () => headingButton('점수').click())
  expect(onFilterChange).toHaveBeenLastCalledWith({
    jobId: MALE_PRIEST,
    jobGrowId: CRUSADER,
    role: 'buffer',
    sort: 'buffScore',
    fameFrom: undefined,
    fameTo: undefined,
    scoreFrom: undefined,
    scoreTo: undefined
  })

  await render(
    async () => rankingOf(1),
    {
      jobId: MALE_PRIEST,
      jobGrowId: CRUSADER,
      role: 'buffer',
      sort: 'buffScore',
      scoreFrom: 240000
    },
    onFilterChange
  )
  await act(async () => headingButton('명성').click())
  expect(onFilterChange).toHaveBeenLastCalledWith({
    jobId: MALE_PRIEST,
    jobGrowId: CRUSADER,
    role: 'buffer',
    sort: undefined,
    fameFrom: undefined,
    fameTo: undefined,
    scoreFrom: undefined,
    scoreTo: undefined
  })
})

it('범위만으로 검색한 목록에서 다른 기준 헤더를 누르면 조건이 남지 않으므로 기준을 바꾸지 않고 목록을 둔다', async () => {
  const onFilterChange = vi.fn()
  await render(async () => rankingOf(1), { fameFrom: 136000 }, onFilterChange)

  await act(async () => headingButton('점수').click())
  await render(async () => rankingOf(1), { sort: 'buffScore', scoreFrom: 240000 }, onFilterChange)
  await act(async () => headingButton('명성').click())

  expect(onFilterChange).not.toHaveBeenCalled()
  expect(listSection()).not.toBeNull()
})

it('이미 그 기준으로 정렬한 헤더를 누르면 넣어 둔 범위를 그대로 둔다', async () => {
  const onFilterChange = vi.fn()
  await render(
    async () => rankingOf(1),
    { sort: 'equipmentScore', scoreFrom: 1300000 },
    onFilterChange
  )

  await act(async () => headingButton('점수').click())
  expect(onFilterChange).not.toHaveBeenCalled()
})

it('점수 기준이 든 필터로 들어오면 선택 바와 입력에 그 값을 보이고, 범위 입력에서 Enter를 누르면 점수 범위로 검색하며 점수 헤더에 내림차순을 표시한다', async () => {
  const onFilterChange = vi.fn()
  await render(
    async () => rankingOf(1),
    { sort: 'equipmentScore', scoreFrom: 1300000, scoreTo: 1400000 },
    onFilterChange
  )

  expect(queries()).toEqual([{ sort: 'equipmentScore', scoreFrom: '1300000', scoreTo: '1400000' }])
  expect(chip('점수').getAttribute('aria-pressed')).toBe('true')
  expect(rangeInputs().map((input) => [input.getAttribute('aria-label'), input.value])).toEqual([
    ['최저 점수', '1,300,000'],
    ['최대 점수', '1,400,000']
  ])
  expect(
    [...container.querySelectorAll('thead th[aria-sort="descending"]')].map(
      (cell) => cell.textContent
    )
  ).toEqual(['점수'])

  const [from] = rangeInputs()
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(from, '1350000')
    from!.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(onFilterChange).not.toHaveBeenCalled()
  await act(async () => {
    from!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  })

  expect(onFilterChange).toHaveBeenCalledTimes(1)
  expect(onFilterChange).toHaveBeenLastCalledWith({
    sort: 'equipmentScore',
    scoreFrom: 1350000,
    scoreTo: 1400000
  })
})

it('최저가 최대보다 크면 두 입력을 invalid로 두고 확인과 Enter 검색을 막는다', async () => {
  const onFilterChange = vi.fn()
  await render(
    async () => rankingOf(1),
    { jobId: WEAPON_MASTER.jobId, sort: 'buffScore' },
    onFilterChange
  )

  expect(confirmButton().disabled).toBe(false)
  const [from, to] = rangeInputs()
  await act(async () => {
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    setValue?.call(from, '240000')
    from!.dispatchEvent(new Event('input', { bubbles: true }))
    setValue?.call(to, '200000')
    to!.dispatchEvent(new Event('input', { bubbles: true }))
  })

  expect(confirmButton().disabled).toBe(true)
  expect(rangeInputs().map((input) => input.closest('[data-invalid]') !== null)).toEqual([
    true,
    true
  ])
  await act(async () => {
    to!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  })
  expect(onFilterChange).not.toHaveBeenCalled()
})

it('범위 입력은 숫자만 남겨 세 자리마다 쉼표를 넣어 보이고, 확인하면 쉼표 없는 수로 넘긴다', async () => {
  const onFilterChange = vi.fn()
  await render(async () => rankingOf(1), {}, onFilterChange)

  const [from] = rangeInputs()
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
      from,
      '0a1,2b34'
    )
    from!.dispatchEvent(new Event('input', { bubbles: true }))
  })

  expect(rangeInputs()[0]!.value).toBe('1,234')
  await confirm()
  expect(onFilterChange).toHaveBeenLastCalledWith({
    jobId: WEAPON_MASTER.jobId,
    sort: undefined,
    fameFrom: 1234,
    fameTo: undefined,
    scoreFrom: undefined,
    scoreTo: undefined
  })
})

it('필터 줄은 직업, 고른 직업의 전직, 무기와 유일 장비를 한 줄에 둔 장비, 세트, 검색 기준 순이고, 직업을 고르지 않으면 전직 줄을 두지 않는다', async () => {
  await render(async () => rankingOf(1), {})

  const headingTexts = () =>
    [...container.querySelectorAll('h2')].map((heading) => heading.textContent)
  expect(headingTexts().slice(0, 5)).toEqual(['직업', '전직', '장비', '세트', '검색 기준'])

  await act(async () => chip('귀검사(남)').click())
  expect(headingTexts().slice(0, 4)).toEqual(['직업', '장비', '세트', '검색 기준'])

  const equipmentRow = [...container.querySelectorAll('[role="group"]')].find(
    (group) => group.querySelector('h2')?.textContent === '장비'
  )

  expect(
    [...(equipmentRow?.querySelectorAll('[role="combobox"]') ?? [])].map((select) =>
      select.getAttribute('aria-label')
    )
  ).toEqual(['무기', '유일 장비'])
})

it('점수 기준에서 세트를 고르면 기준과 점수 범위를 그대로 두고 세트만 바꿔 넘긴다', async () => {
  const onFilterChange = vi.fn()
  await render(
    async () => rankingOf(1),
    { sort: 'equipmentScore', scoreFrom: 1300000, equipmentSetId: FAIRY },
    onFilterChange,
    setResponses()
  )

  await pickOption('장비 세트', '황금향')
  await confirm()

  expect(onFilterChange).toHaveBeenLastCalledWith({
    sort: 'equipmentScore',
    scoreFrom: 1300000,
    equipmentSetId: GOLDEN
  })
})

it('검색 기준만 점수로 바꾼 필터도 초기화로 지운다', async () => {
  const onFilterChange = vi.fn()
  await render(async () => rankingOf(1), { sort: 'buffScore' }, onFilterChange)

  expect(chip('초기화').disabled).toBe(false)
  await act(async () => chip('초기화').click())
  expect(onFilterChange).toHaveBeenLastCalledWith({})
})

it('조건 검색 표는 캐릭터 열을 고정 및 해제하고 서버가 준 순서를 클라이언트에서 다시 정렬하지 않는다', async () => {
  const onFilterChange = vi.fn()
  const unsorted = [
    rankedCharacter(1, { characterName: '합성낮음', fame: 50_000 }),
    rankedCharacter(2, { characterName: '합성높음', fame: 90_000 }),
    rankedCharacter(3, { characterName: '합성중간', fame: 70_000 })
  ]
  await render(
    async () => ({ characters: unsorted, pageCount: 1 }),
    { jobId: RANKING_JOBS[0].jobId },
    onFilterChange
  )

  const tableEl = container.querySelector('table')!
  expect(tableEl.getAttribute('data-pinned')).toBe('true')
  const names = () =>
    [...container.querySelectorAll('tbody a[href^="/c/"]')].map((a) => a.textContent)
  expect(names()).toEqual(['합성낮음', '합성높음', '합성중간'])

  const unpin = container.querySelector<HTMLButtonElement>(
    'button[aria-label="캐릭터 열 고정 해제"]'
  )!
  expect(unpin).not.toBeNull()
  await act(async () => unpin.click())
  expect(tableEl.getAttribute('data-pinned')).toBeNull()
  await act(async () =>
    container.querySelector<HTMLButtonElement>('button[aria-label="캐릭터 열 고정"]')!.click()
  )
  expect(tableEl.getAttribute('data-pinned')).toBe('true')

  const scoreHeading = [...container.querySelectorAll<HTMLButtonElement>('thead button')].find(
    (btn) => btn.textContent === '점수'
  )!
  expect(scoreHeading.getAttribute('aria-label')).toBeNull()
  await act(async () => scoreHeading.click())
  expect(onFilterChange).toHaveBeenLastCalledWith(
    expect.objectContaining({ sort: 'equipmentScore' })
  )
  expect(names()).toEqual(['합성낮음', '합성높음', '합성중간'])
})

it('서버가 준 행 개수를 다시 자르지 않고, 페이지 수가 줄어도 잘못된 이동을 막는다', async () => {
  await render(async (page) => {
    if (page === 2) {
      return { characters: rankingOf(5).characters, pageCount: 1 }
    }

    return { characters: rankingOf(25).characters, pageCount: 2 }
  }, LISTED)

  expect(bodyRows()).toHaveLength(25)
  expect(currentPage()).toBe('1')
  expect(pageButton('이전').disabled).toBe(true)
  expect(pageButton('다음').disabled).toBe(false)

  await showPageOf('합성1', async () => {
    await act(async () => pageButton('다음').click())
  })
  expect(currentPage()).toBe('1')
  expect(pageButton('이전').disabled).toBe(true)
  expect(pageButton('다음').disabled).toBe(true)
  expect(queries()).toEqual([LISTED_QUERY, { ...LISTED_QUERY, page: '2' }])
})

function dispatchRankingColumnDrag(fromEl: Element, toEl: Element): void {
  const store = new Map<string, string>()
  const dataTransfer = {
    effectAllowed: 'move',
    setData: (type: string, value: string) => {
      store.set(type, value)
    },
    getData: (type: string) => store.get(type) ?? ''
  }
  const dragStart = new Event('dragstart', { bubbles: true, cancelable: true })
  Object.defineProperty(dragStart, 'dataTransfer', { value: dataTransfer })
  const dragOver = new Event('dragover', { bubbles: true, cancelable: true })
  Object.defineProperty(dragOver, 'dataTransfer', { value: dataTransfer })
  const drop = new Event('drop', { bubbles: true, cancelable: true })
  Object.defineProperty(drop, 'dataTransfer', { value: dataTransfer })
  fromEl.dispatchEvent(dragStart)
  toEl.dispatchEvent(dragOver)
  toEl.dispatchEvent(drop)
}

it('터치 조건 검색 표는 열 설정으로 너비를 바꿔도 명성 정렬을 유지한다', async ({
  onTestFinished
}) => {
  const matchMedia = window.matchMedia
  const pointer = vi
    .spyOn(window, 'matchMedia')
    .mockImplementation((query) =>
      Object.assign(matchMedia(query), { matches: query === '(pointer: coarse)' })
    )
  onTestFinished(() => pointer.mockRestore())
  await render(async () => rankingOf(1), LISTED)
  const table = container.querySelector('table')!
  expect(table.querySelector('[draggable="true"]')).toBeNull()
  const character = table.querySelector('thead th')!
  vi.spyOn(character, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 306, 40))
  const trigger = [...container.querySelectorAll('button')].find(
    (button) => button.textContent?.trim() === '열 설정'
  )!
  await act(async () => trigger.click())
  const popup = document.querySelector<HTMLElement>('[role="dialog"]')!
  const wider = popup.querySelector<HTMLButtonElement>('[aria-label="캐릭터 열 너비 늘리기"]')!
  await act(async () => wider.click())
  expect(table.querySelector('col')?.style.width).toBe('314px')
  expect(table.querySelector('th[aria-sort="descending"]')?.textContent).toBe('명성')
  const saved = JSON.parse(localStorage.getItem('dfragon:table-preferences')!)
  expect(saved.rankings.columnSizing).toEqual({ character: 314 })
})

it('넓은 조건 검색 표에서 캐릭터 구분선을 양쪽으로 드래그하면 실제 너비에 이동량을 더한다', async ({
  onTestFinished
}) => {
  const frameWidth = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1192)
  onTestFinished(() => {
    frameWidth.mockRestore()
  })
  await render(async () => rankingOf(1), LISTED)
  const handle = container.querySelector<HTMLButtonElement>('[aria-label="캐릭터 열 너비 조절"]')!
  const header = handle.closest('th')!
  const table = header.closest('table')!
  const columns = [...table.querySelectorAll('col')]
  const widths = () => columns.map((column) => Number.parseInt(column.style.width, 10))
  const initial = widths()
  const start = initial[0]!
  const others = initial.slice(1)
  expect(initial.reduce((sum, width) => sum + width, 0)).toBe(1192)
  expect(start).toBeGreaterThanOrEqual(260)
  expect(start).toBeLessThanOrEqual(320)
  const otherIds = ['detail', 'fame', 'score', 'adventure'] as const
  expect(others).toHaveLength(otherIds.length)
  for (const [index, id] of otherIds.entries()) {
    const { size, maxSize } = RANKING_COLUMN_SIZES[id]
    expect(others[index]).toBeGreaterThan(size)
    expect(others[index]).toBeLessThanOrEqual(maxSize)
  }
  vi.spyOn(header, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, start, 40))

  await act(async () => {
    handle.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 912 }))
  })
  for (const delta of [-1, -8, -2, 0, 1, 8, 2]) {
    await act(async () => {
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: 912 + delta }))
    })
    expect(widths()).toEqual([start + delta, ...others])
    expect(table.style.getPropertyValue('--table-width')).toBe(`${1192 + delta}px`)
  }
  await act(async () => {
    document.dispatchEvent(new MouseEvent('mouseup', { clientX: 914 }))
  })
  expect(widths()).toEqual([start + 2, ...others])
  const saved = JSON.parse(localStorage.getItem('dfragon:table-preferences')!)
  expect(saved.rankings.columnSizing).toEqual({ character: start + 2 })
})

it('좁은 표에서 캐릭터 구분선을 줄였다가 시작점으로 돌리면 제한 전의 저장 너비를 복원한다', async ({
  onTestFinished
}) => {
  const key = 'dfragon:table-preferences'
  localStorage.setItem(
    key,
    JSON.stringify({ version: 1, rankings: { columnSizing: { character: 1008 } } })
  )
  const frameWidth = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(640)
  onTestFinished(() => {
    frameWidth.mockRestore()
  })
  await render(async () => rankingOf(1), LISTED)
  const handle = container.querySelector<HTMLButtonElement>('[aria-label="캐릭터 열 너비 조절"]')!
  const column = container.querySelector('col')!
  expect(column.style.width).toBe('340px')
  await act(async () => {
    handle.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 340 }))
  })
  await act(async () => {
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 332 }))
  })
  expect(column.style.width).toBe('332px')
  await act(async () => {
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 340 }))
  })
  expect(column.style.width).toBe('340px')
  const restored = JSON.parse(localStorage.getItem(key)!)
  await act(async () => {
    document.dispatchEvent(new MouseEvent('mouseup', { clientX: 340 }))
  })
  const saved = JSON.parse(localStorage.getItem(key)!)
  expect(restored.rankings.columnSizing.character).toBe(1008)
  expect(saved.rankings.columnSizing.character).toBe(1008)
})

it('좁은 표에서 세트 열을 조절해도 넓은 화면에서 저장한 캐릭터 너비를 유지한다', async ({
  onTestFinished
}) => {
  const measurements = new Map<Element, () => void>()
  class TableObserver extends ResizeObserver {
    constructor(readonly callback: ResizeObserverCallback) {
      super(callback)
    }

    override observe(target: Element) {
      measurements.set(target, () => this.callback([], this))
    }
  }
  vi.stubGlobal('ResizeObserver', TableObserver)
  const key = 'dfragon:table-preferences'
  localStorage.setItem(
    key,
    JSON.stringify({ version: 1, rankings: { columnSizing: { character: 1008 } } })
  )
  const frameWidth = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(640)
  onTestFinished(() => {
    frameWidth.mockRestore()
  })
  await render(async () => rankingOf(1), LISTED)
  const handle = container.querySelector<HTMLButtonElement>('[aria-label="세트 열 너비 조절"]')!
  const characterColumn = container.querySelector('col')!
  const frame = handle.closest('table')!.parentElement!
  expect(characterColumn.style.width).toBe('340px')
  await act(async () => {
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
  })
  const saved = JSON.parse(localStorage.getItem(key)!)
  expect(saved.rankings.columnSizing).toEqual({
    character: 1008,
    detail: 152
  })

  frameWidth.mockReturnValue(1528)
  await act(async () => measurements.get(frame)!())
  expect(characterColumn.style.width).toBe('1008px')
  const characterHandle = container.querySelector<HTMLButtonElement>(
    '[aria-label="캐릭터 열 너비 조절"]'
  )!
  await act(async () => {
    characterHandle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
  })
  expect(characterColumn.style.width).toBe('1000px')
})

it('조건 검색 표에서 열 숨김, 버튼과 드래그 순서 변경, 너비 조절이 서버 정렬을 건드리지 않고 로딩 행과 초기화에 반영된다', async () => {
  const onFilterChange = vi.fn()
  const key = 'dfragon:table-preferences'
  const other = { version: 1, equipment: { columnVisibility: { 하의: false } } }
  localStorage.setItem(key, JSON.stringify(other))
  let finishPage2: (page: FameRanking) => void = () => {}
  await render(
    async (page) => {
      if (page === 2) {
        return new Promise<FameRanking>((resolve) => {
          finishPage2 = resolve
        })
      }

      return rankingPage(1, 25)
    },
    { jobId: RANKING_JOBS[0].jobId },
    onFilterChange
  )

  expect(headings()).toEqual(['캐릭터', '세트', '명성', '점수', '모험단'])
  expect(container.querySelector<HTMLTableColElement>('colgroup col')?.style.width).toBe('')

  const settingsBtn = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    (button) => button.textContent?.trim() === '열 설정'
  )!
  await act(async () => settingsBtn.click())
  const popup = await vi.waitFor(() => {
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')
    expect(dialog).not.toBeNull()

    return dialog!
  })
  const adventureCheckbox = [...popup.querySelectorAll<HTMLElement>('label')]
    .find((label) => label.textContent?.trim() === '모험단')!
    .querySelector<HTMLElement>('[role="checkbox"]')!
  await act(async () => adventureCheckbox.click())
  expect(headings()).toEqual(['캐릭터', '세트', '명성', '점수'])
  expect(bodyRows()[0]?.querySelectorAll('td')).toHaveLength(4)

  const moveScoreLeft = popup.querySelector<HTMLButtonElement>(
    'button[aria-label="점수 열 왼쪽으로 이동"]'
  )!
  await act(async () => {
    moveScoreLeft.focus()
    moveScoreLeft.click()
  })
  expect(document.activeElement).toBe(moveScoreLeft)
  expect(moveScoreLeft.disabled).toBe(false)
  expect(headings()).toEqual(['캐릭터', '세트', '점수', '명성'])
  const moveScoreRight = popup.querySelector<HTMLButtonElement>(
    'button[aria-label="점수 열 오른쪽으로 이동"]'
  )!

  async function pressEnter(button: HTMLButtonElement) {
    expect(document.activeElement).toBe(button)
    expect(button.disabled).toBe(false)
    await act(async () => {
      const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
      // jsdom은 Enter의 기본 동작인 버튼 클릭을 실행하지 않는다.
      if (button.dispatchEvent(enter)) {
        button.click()
      }
    })
  }

  await pressEnter(moveScoreLeft)
  expect(moveScoreLeft.disabled).toBe(true)
  expect(headings()).toEqual(['캐릭터', '점수', '세트', '명성'])
  await pressEnter(moveScoreRight)
  await pressEnter(moveScoreRight)
  await pressEnter(moveScoreRight)
  expect(moveScoreRight.disabled).toBe(true)
  expect(headings()).toEqual(['캐릭터', '세트', '명성', '점수'])
  await pressEnter(moveScoreLeft)
  await pressEnter(moveScoreLeft)
  expect(headings()).toEqual(['캐릭터', '세트', '점수', '명성'])
  await act(async () => settingsBtn.click())

  const ths = container.querySelectorAll('thead th')
  await act(async () =>
    dispatchRankingColumnDrag(ths[2]!.querySelector('.table-col-grip')!, ths[1]!)
  )
  expect(headings()).toEqual(['캐릭터', '점수', '세트', '명성'])

  const scoreResize = container.querySelector<HTMLButtonElement>(
    'button[aria-label="점수 열 너비 조절"]'
  )!
  const scoreCol = container.querySelectorAll<HTMLTableColElement>('colgroup col')[1]!
  const sortButton = container.querySelector('th[aria-sort="descending"] button')!
  expect(sortButton.textContent).toBe('명성')
  expect(sortButton.getAttribute('aria-label')).toBeNull()
  expect(sortButton.querySelector('.text-fg svg')).not.toBeNull()

  await act(async () => {
    scoreResize.focus()
    scoreResize.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
    )
  })
  expect(document.activeElement).toBe(scoreResize)
  expect(scoreCol.style.width).toBe('144px')
  await act(async () => {
    scoreResize.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 100 }))
  })
  await act(async () => {
    document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 124 }))
  })
  await act(async () => {
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: 124 }))
    scoreResize.click()
  })
  expect(scoreCol.style.width).toBe('168px')
  expect(container.querySelector<HTMLTableColElement>('colgroup col')?.style.width).toBe('')
  expect(document.activeElement).toBe(scoreResize)
  expect(onFilterChange).not.toHaveBeenCalled()

  const charResize = container.querySelector<HTMLButtonElement>(
    'button[aria-label="캐릭터 열 너비 조절"]'
  )!
  expect(charResize.classList.contains('max-sm:hidden')).toBe(true)
  const characterHeader = charResize.closest('th')!
  const headerBounds = vi.spyOn(characterHeader, 'getBoundingClientRect')
  headerBounds.mockReturnValue(new DOMRect(0, 0, 340, 40))
  await act(async () => {
    charResize.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true })
    )
  })
  headerBounds.mockRestore()
  expect(container.querySelector<HTMLTableColElement>('colgroup col')?.style.width).toBe('332px')
  for (let count = 0; count < 15; count += 1) {
    await act(async () => {
      charResize.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
      )
    })
  }
  expect(container.querySelector<HTMLElement>('colgroup col')?.style.width).toBe('340px')
  expect(onFilterChange).not.toHaveBeenCalled()

  await showNext()
  await vi.waitFor(() =>
    expect(container.querySelectorAll('tr[aria-hidden="true"]')).toHaveLength(5)
  )
  expect(headings()).toEqual(['캐릭터', '점수', '세트', '명성'])
  const cols = [...container.querySelectorAll<HTMLTableColElement>('colgroup col')]
  expect(cols.map((col) => col.style.width || col.className)).toEqual([
    '340px',
    '168px',
    'w-[160px] max-sm:hidden',
    'w-[96px] max-sm:hidden'
  ])
  for (const row of container.querySelectorAll<HTMLTableRowElement>('tr[aria-hidden="true"]')) {
    const cells = [...row.cells]
    expect(cells.map((cell) => cell.dataset.pinned)).toEqual([
      'left',
      undefined,
      undefined,
      undefined
    ])
    expect(cells.map((cell) => cell.querySelector('.skeleton-text')?.className)).toEqual([
      'skeleton-text w-[88px]',
      'skeleton-text ml-auto w-[88px]',
      'skeleton-text w-[56px]',
      'skeleton-text ml-auto w-[56px]'
    ])
  }
  await act(async () => finishPage2(rankingPage(2, 25)))
  await vi.waitFor(() => expect(firstCharacterName()).toBe('합성21'))

  await act(async () =>
    container.querySelector<HTMLButtonElement>('[aria-label="캐릭터 열 고정 해제"]')!.click()
  )
  const saved = {
    ...other,
    rankings: {
      columnVisibility: { adventure: false },
      columnOrder: ['character', 'score', 'detail', 'fame', 'adventure'],
      columnSizing: { character: 340, score: 168 },
      columnPinning: { left: [], right: [] }
    }
  }
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual(saved)
  await act(async () => root.render(null))
  await render(async () => rankingOf(1), { sort: 'equipmentScore', scoreFrom: 1300000 })
  expect(headings()).toEqual(['캐릭터', '점수', '세트', '명성'])
  expect(container.querySelector('thead th[data-pinned]')).toBeNull()
  expect(container.querySelector<HTMLTableColElement>('colgroup col')?.style.width).toBe('340px')
  expect(container.querySelector('th[aria-sort="descending"]')?.textContent).toBe('점수')
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual(saved)

  const resetBtn = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    (button) =>
      button.textContent?.trim() === '초기화' &&
      button.closest('section[aria-label$="검색 결과"]') !== null
  )!
  await act(async () => resetBtn.click())
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual(other)
  expect(headings()).toEqual(['캐릭터', '세트', '명성', '점수', '모험단'])
  expect(container.querySelector<HTMLTableColElement>('colgroup col')?.style.width).toBe('')
})

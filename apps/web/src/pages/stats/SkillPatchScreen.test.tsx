// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import { RANKING_JOBS } from '#entities/character'
import type { FameRankingFilter } from '#entities/ranking'
import { SKILL_STATS_URL, skillStatsHandlers } from '#entities/ranking/api/skill-stats.handlers'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { skillPatchAfterFixture, skillPatchBeforeFixture } from './api/skill-patch.fixture'
import { skillPatchHandler } from './api/skill-patch.handlers'
import { skillStatsCatalogFixture } from './api/skill-stats.fixture'
import { SkillPatchScreen } from './SkillPatchScreen'

const BEFORE = '2026-12-02'
const AFTER = '2026-12-10'
const BAR_COLOR_CLASS = /bg-chart-\w+/
const TEXT_CLASS = /text-[\w-]+/g

let container: HTMLDivElement
let root: Root
let requests: URL[]

function recordRequest({ request }: { request: Request }): void {
  requests.push(new URL(request.url))
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  requests = []
  server.events.on('request:start', recordRequest)
  server.use(...skillWindowHandlers([skillStatsCatalogFixture]))
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  server.events.removeListener('request:start', recordRequest)
  vi.unstubAllGlobals()
})

const SWORDMAN = RANKING_JOBS.find((job) => job.name === '귀검사(남)')!
const WEAPON_MASTER = SWORDMAN.grows.find((grow) => grow.name === '웨펀마스터')!
const WEAPON_MASTER_FILTER: FameRankingFilter = {
  jobId: SWORDMAN.jobId,
  jobGrowId: WEAPON_MASTER.jobGrowId
}

async function render(
  filter: FameRankingFilter,
  onFilterChange: (filter: FameRankingFilter) => void = vi.fn()
): Promise<void> {
  await act(async () =>
    root.render(
      <TestQueryClient>
        <TestRouter>
          <SkillPatchScreen filter={filter} onFilterChange={onFilterChange} />
        </TestRouter>
      </TestQueryClient>
    )
  )
}

async function renderLoaded(filter: FameRankingFilter = WEAPON_MASTER_FILTER): Promise<void> {
  await render(filter)
  await vi.waitFor(() => expect(container.querySelector('[aria-busy="true"]')).toBeNull())
}

function skillSearches(): string[] {
  return requests
    .filter((url) => url.href.startsWith(SKILL_STATS_URL))
    .map(({ search }) => search)
    .toSorted()
}

function tableRows(): string[][] {
  return [...container.querySelectorAll('section[aria-label="스킬 채택률"] tbody tr')].map((row) =>
    [...row.children].map((cell) => cell.textContent)
  )
}

function rowOf(name: string): HTMLTableRowElement {
  const rows = [...container.querySelectorAll('section[aria-label="스킬 채택률"] tbody tr')]

  return rows.find((row) => row.querySelector('th')?.textContent === name) as HTMLTableRowElement
}

function upgradeRows(heading: string): string[] {
  return [...container.querySelectorAll(`section[aria-label="${heading}"] li`)].map(
    (row) => row.textContent
  )
}

function stateText(): string | null | undefined {
  return container.querySelector('p.state')?.textContent
}

it('고른 전직으로 두 날짜의 통계를 받아 스킬마다 패치 전, 패치 후, 증감, 레벨을 변화가 큰 순서로 보인다', async () => {
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await renderLoaded()

  const job = `jobId=${SWORDMAN.jobId}&jobGrowId=${WEAPON_MASTER.jobGrowId}`
  expect(skillSearches()).toEqual(
    [`?${job}&snapshotDate=${BEFORE}`, `?${job}&snapshotDate=${AFTER}`].toSorted()
  )
  expect(tableRows().slice(0, 4)).toEqual([
    ['맹룡단공참', '', '75.0%', '0.0%', '-75.0%p', '20'],
    ['크리티컬 히트', '', '10.0%', '50.0%', '+40.0%p', '1'],
    ['환영검무', '', '0.0%', '25.0%', '+25.0%p', '20'],
    ['발도', '', '90.0%', '75.0%', '-15.0%p', '20 → 13']
  ])
  expect(tableRows().at(-1)).toEqual(['차지 크래시', '', '75.0%', '75.0%', '0.0%p', '20'])
  expect(tableRows().map(([name]) => name)).not.toContain('스킬 체인')
})

it('증감과 패치 후 막대는 늘면 1번 색, 줄면 8번 색, 같으면 회색으로 칠한다', async () => {
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await renderLoaded()

  const colorsOf = (name: string) => {
    const row = rowOf(name)
    const bars = [...row.querySelectorAll('[data-chart-mark] > span')].map(
      (bar) => bar.className.match(BAR_COLOR_CLASS)?.[0]
    )
    const change = row.children[4]!.className.match(TEXT_CLASS)?.at(-1)

    return [bars, change]
  }

  expect(colorsOf('크리티컬 히트')).toEqual([['bg-chart-base', 'bg-chart-1'], 'text-chart-1'])
  expect(colorsOf('발도')).toEqual([['bg-chart-base', 'bg-chart-8'], 'text-chart-8'])
  expect(colorsOf('도약')).toEqual([['bg-chart-base', 'bg-chart-base'], 'text-fg-muted'])
})

it('스킬 개화, 스킬 강화 상자는 두 갈래마다 패치 전과 패치 후 비율을 보인다', async () => {
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await renderLoaded()

  expect(upgradeRows('스킬 개화')).toEqual([
    '발도55.6%→50.0%27.8%→50.0%',
    '맹룡단공참46.7%→0.0%43.3%→0.0%',
    '환영검무0.0%→60.0%0.0%→40.0%'
  ])
  expect(upgradeRows('스킬 강화')).toEqual([
    '차지 크래시33.3%→33.3%53.3%→53.3%',
    '맹룡단공참46.7%→0.0%43.3%→0.0%'
  ])
})

it('스킬 개화, 스킬 강화 상자의 패치 후 값은 늘면 1번 색, 줄면 8번 색, 같으면 회색으로 칠한다', async () => {
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await renderLoaded()

  const afterColorsOf = (heading: string, name: string) => {
    const rows = [...container.querySelectorAll(`section[aria-label="${heading}"] li`)]
    const row = rows.find((item) => item.querySelector(`[aria-label="${name}"]`) !== null)
    const afters = [...(row?.querySelectorAll('.num:last-child') ?? [])]

    return afters.map((after) => after.className.match(TEXT_CLASS)?.at(-1))
  }

  expect(afterColorsOf('스킬 개화', '발도')).toEqual(['text-chart-8', 'text-chart-1'])
  expect(afterColorsOf('스킬 강화', '차지 크래시')).toEqual(['text-fg-muted', 'text-fg-muted'])
})

it('남성 크루세이더는 고른 역할을 함께 보내 그 역할의 두 날짜 통계를 받는다', async () => {
  const crusader = RANKING_JOBS.find((job) => job.grows.some((grow) => grow.role === 'buffer'))!
  const buffer = crusader.grows.find((grow) => grow.role === 'buffer')!
  server.use(skillPatchHandler({}))
  await render({ jobId: crusader.jobId, jobGrowId: buffer.jobGrowId, role: 'buffer' })

  const job = `jobId=${crusader.jobId}&jobGrowId=${buffer.jobGrowId}&role=buffer`
  await vi.waitFor(() =>
    expect(skillSearches()).toEqual(
      [`?${job}&snapshotDate=${BEFORE}`, `?${job}&snapshotDate=${AFTER}`].toSorted()
    )
  )
})

it('전직 칩을 누르면 그 전직으로 필터를 바꾼다', async () => {
  const onFilterChange = vi.fn()
  server.use(
    skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture, [AFTER]: skillPatchAfterFixture })
  )
  await render(WEAPON_MASTER_FILTER, onFilterChange)

  const soulBringer = SWORDMAN.grows.find((grow) => grow.name === '소울브링어')!
  const soulBringerChip = [...container.querySelectorAll('button[aria-pressed]')].find(
    (button) => button.textContent === '소울브링어'
  ) as HTMLButtonElement
  await act(async () => soulBringerChip.click())

  expect(onFilterChange).toHaveBeenCalledWith({
    jobId: SWORDMAN.jobId,
    jobGrowId: soulBringer.jobGrowId
  })
})

it('패치 후 날짜의 저장분이 없으면 표 대신 패치 후 통계가 아직 없다고 보인다', async () => {
  server.use(skillPatchHandler({ [BEFORE]: skillPatchBeforeFixture }))
  await renderLoaded()

  expect(stateText()).toBe('패치 후 통계가 아직 없습니다.')
  expect(container.querySelector('table')).toBeNull()
})

it('한쪽 날짜의 표본이 20명 미만이면 수치를 숨긴다', async () => {
  server.use(
    skillPatchHandler({
      [BEFORE]: skillPatchBeforeFixture,
      [AFTER]: { ...skillPatchAfterFixture, sampleSize: 19 }
    })
  )
  await renderLoaded()

  expect(stateText()).toBe('표본이 20명 미만입니다.')
  expect(container.querySelector('table')).toBeNull()
})

it('통계를 받지 못하면 필터 아래에 받지 못했다고만 보인다', async () => {
  server.use(skillStatsHandlers.failure)
  await renderLoaded()

  expect(container.querySelector('[role="alert"]')?.textContent).toBe(
    '스킬 통계를 받지 못했습니다.'
  )
  expect(container.querySelector('section[aria-label="스킬 채택률"]')).toBeNull()
})

it('받는 동안 표와 스킬 개화 상자 자리에 skeleton을 둔다', async () => {
  server.use(skillStatsHandlers.loading)
  await render(WEAPON_MASTER_FILTER)

  const busy = container.querySelector('[aria-busy="true"]')
  expect([...(busy?.querySelectorAll('h2') ?? [])].map((heading) => heading.textContent)).toEqual([
    '스킬 채택률',
    '스킬 개화'
  ])
  expect(busy?.querySelectorAll('.skeleton')).toHaveLength(2)
})

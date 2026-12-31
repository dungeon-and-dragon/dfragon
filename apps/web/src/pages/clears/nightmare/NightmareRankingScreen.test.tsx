// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { statsSettingsHandler } from '#entities/ranking/api/stats-settings.handlers'
import { clearStatsHandlers } from '#pages/clears/api/clears.handlers'
import { RANKING_JOBS } from '#entities/character'
import { server } from '#testing/test-support/msw-server'
import { TestRouter } from '#testing/test-support/test-router'
import { nightmareRankingUrl } from './api/useNightmareRanking'
import type { NightmareRanking } from './nightmare-ranking'
import { NightmareRankingScreen } from './NightmareRankingScreen'

const [FIRST_JOB] = RANKING_JOBS
const FIRST_GROW = FIRST_JOB!.grows[0]!

function buildRanking(countPerGrow: number): NightmareRanking {
  return {
    season: '2026-S1',
    collectedAt: '2026-12-03T00:00:00.000Z',
    grows: [
      {
        jobId: FIRST_JOB!.jobId,
        jobGrowId: FIRST_GROW.jobGrowId,
        characters: Array.from({ length: countPerGrow }, (_, index) => {
          const rank = index + 1
          const actionPoint = 1_300_000 - index * 5_000
          const trials = index < 60 ? [3, 3, 3, 3] : [0, 0, 0, 0]

          return {
            rank,
            actionPoint,
            serverId: 'cain',
            characterId: String(rank).padStart(32, '0'),
            characterName: `악몽${String(rank).padStart(3, '0')}`,
            trials,
            maxFame: 120_000 - index * 100,
            maxScore: {
              calculator: 'equipment',
              value: 1_000_000 - index * 1000,
              approximate: null
            },
            cleared: true
          }
        })
      }
    ]
  }
}

let container: HTMLDivElement
let root: Root
let queryClient: QueryClient

beforeEach(() => {
  server.use(statsSettingsHandler())
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  queryClient.clear()
  container.remove()
})

async function renderScreen(ranking: () => NightmareRanking): Promise<void> {
  server.use(
    http.get(nightmareRankingUrl(), () => HttpResponse.json(ranking())),
    ...clearStatsHandlers.nightmare
  )
  await act(async () =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <TestRouter>
          <NightmareRankingScreen week={undefined} onWeekSelect={vi.fn()} />
        </TestRouter>
      </QueryClientProvider>
    )
  )
  await vi.waitFor(() => expect(rowNames().length).toBeGreaterThan(0))
}

function rankingSection(): HTMLElement | null {
  return container.querySelector('section[aria-label^="전체 상위"], section[aria-label$="순위"]')
}

function rowNames(): string[] {
  const section = rankingSection()
  if (section === null) {
    return []
  }

  return [...section.querySelectorAll('tbody tr a')].map((a) => a.textContent ?? '')
}

function paginationNav(): HTMLElement | null {
  const section = rankingSection()
  if (section === null) {
    return null
  }

  return section.querySelector('nav[aria-label="페이지"]')
}

async function clickText(
  selector: string,
  text: string,
  scope: ParentNode = container
): Promise<void> {
  const target = [...scope.querySelectorAll<HTMLElement>(selector)].find(
    (element) => element.textContent?.trim() === text
  )
  expect(target).toBeDefined()
  await act(async () => target!.click())
}

it('악몽 통합 순위 제목과 마지막 페이지에 설정한 인원을 반영한다', async () => {
  server.use(statsSettingsHandler({ nightmareMergedRankingSize: 53 }))
  await renderScreen(() => buildRanking(100))

  await vi.waitFor(() =>
    expect(rankingSection()?.querySelector('h2')?.textContent).toBe('전체 상위 53명')
  )
  await clickText('nav[aria-label="페이지"] button', '2')
  expect(rowNames()).toEqual(['악몽051', '악몽052', '악몽053'])
})

it('악몽 랭킹은 필터 후 50명씩 나누고 필터를 바꾸면 첫 페이지로 돌아간다', async () => {
  await renderScreen(() => buildRanking(100))

  expect(rowNames()).toHaveLength(50)
  expect(rowNames()[0]).toBe('악몽001')
  expect(paginationNav()?.textContent).toBe('이전12다음')

  await clickText('nav[aria-label="페이지"] button', '2')
  expect(rowNames()).toHaveLength(50)
  expect(rowNames()[0]).toBe('악몽051')
  expect(paginationNav()?.querySelector('[aria-current="page"]')?.textContent).toBe('2')

  await clickText('section[aria-label="시련 단계"] [role="group"] button', '3')
  await vi.waitFor(() =>
    expect(paginationNav()?.querySelector('[aria-current="page"]')?.textContent).toBe('1')
  )
  expect(rowNames()).toHaveLength(50)
  expect(rowNames()[0]).toBe('악몽001')

  await clickText('nav[aria-label="페이지"] button', '2')
  expect(rowNames()).toHaveLength(10)
  expect(rowNames()[0]).toBe('악몽051')
})

it('악몽 랭킹 결과가 50명 이하이면 페이지 이동을 숨기고 빈 결과에서는 문구만 표시한다', async () => {
  await renderScreen(() => buildRanking(30))

  expect(rowNames()).toHaveLength(30)
  expect(paginationNav()).toBeNull()

  await clickText('section[aria-label="시련 단계"] [role="group"] button', '2')
  await vi.waitFor(() => expect(container.textContent).toContain('조건에 맞는 캐릭터가 없습니다.'))
  expect(paginationNav()).toBeNull()
})

it('악몽 랭킹 데이터가 2페이지에서 1페이지 이하로 줄어도 빈 화면에 머물지 않고 1페이지로 보정한다', async () => {
  let current = buildRanking(100)
  await renderScreen(() => current)
  await vi.waitFor(() => expect(rowNames()).toHaveLength(50))

  await clickText('nav[aria-label="페이지"] button', '2')
  expect(rowNames()[0]).toBe('악몽051')

  current = buildRanking(20)
  await act(async () => {
    await queryClient.invalidateQueries({ queryKey: ['nightmare-ranking'] })
  })
  await vi.waitFor(() => expect(rowNames()).toHaveLength(20))
  expect(rowNames()[0]).toBe('악몽001')
  expect(paginationNav()).toBeNull()
})

it('모바일 시련 필터는 네 단계의 초기화를 확인할 때만 랭킹에 반영한다', async () => {
  await renderScreen(() => buildRanking(100))

  const trigger = container.querySelector<HTMLButtonElement>('button[aria-label="HP 소실 전체"]')!
  await act(async () => trigger.click())

  function sheet() {
    const popup = document.querySelector('[role="dialog"]')
    expect(popup).not.toBeNull()

    return popup!
  }

  for (const trial of ['HP 소실', '시간 감소', '무력화 증가', '체력 증가']) {
    await clickText(`[aria-label="${trial}"] button`, '3', sheet())
  }

  await clickText('button', '확인', sheet())
  await vi.waitFor(() => expect(trigger.getAttribute('aria-label')).toBe('HP 소실 3'))
  await clickText('nav[aria-label="페이지"] button', '2')
  expect(rowNames()).toHaveLength(10)

  await act(async () => trigger.click())
  await act(async () =>
    sheet().querySelector<HTMLButtonElement>('button[aria-label="초기화"]')!.click()
  )
  expect(
    [...sheet().querySelectorAll('[role="group"] button[aria-pressed="true"]')].map(
      (button) => button.textContent
    )
  ).toEqual(['전체', '전체', '전체', '전체'])
  expect(rowNames()).toHaveLength(10)
  await act(async () =>
    sheet().querySelector<HTMLButtonElement>('button[aria-label="닫기"]')!.click()
  )
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())

  await act(async () => trigger.click())
  expect(
    [...sheet().querySelectorAll('[role="group"] button[aria-pressed="true"]')].map(
      (button) => button.textContent
    )
  ).toEqual(['3', '3', '3', '3'])
  await act(async () =>
    sheet().querySelector<HTMLButtonElement>('button[aria-label="초기화"]')!.click()
  )
  await clickText('button', '확인', sheet())
  await vi.waitFor(() => expect(trigger.getAttribute('aria-label')).toBe('HP 소실 전체'))
  await clickText('nav[aria-label="페이지"] button', '2')
  expect(rowNames()).toHaveLength(50)
})

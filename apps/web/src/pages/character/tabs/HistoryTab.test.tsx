// @vitest-environment jsdom
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CharacterHistory } from '#entities/character'
import { apiFailure, characterUrl } from '#entities/character-detail/api/character-detail.handlers'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import {
  storyCharacterDetail,
  storyHistory,
  storySingleHistory
} from '#pages/character/api/character.fixture'
import { HistoryTab } from './HistoryTab'

const HIDDEN_LABELS = /시점|변경점|그대로|첫 기록|첫 저장/
const DEALER = storyCharacterDetail('dealer')
const BUFFER = storyCharacterDetail('buffer')
const HISTORY_URL = characterUrl(DEALER.character, '/history')
const SNAPSHOT_URL = characterUrl(DEALER.character, '/history/snapshot')

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-29T01:25:00.000Z'))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      disconnect(): void {}
    }
  )
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function render(detail = DEALER): Promise<void> {
  return act(async () =>
    root.render(
      <TestQueryClient>
        <HistoryTab detail={detail} />
      </TestQueryClient>
    )
  )
}

async function renderLoaded(history: CharacterHistory, detail = DEALER): Promise<void> {
  const url = characterUrl(detail.character, '/history')
  server.use(http.get(url, () => HttpResponse.json(history)))
  await render(detail)
  await vi.waitFor(() => expect(container.querySelector('[aria-busy="true"]')).toBeNull())
}

function text(selector: string): string[] {
  return [...container.querySelectorAll(selector)].map((element) => element.textContent ?? '')
}

function records(): HTMLElement[] {
  return [...container.querySelectorAll('article')]
}

function chartButtons(label: string): HTMLButtonElement[] {
  return [
    ...container.querySelectorAll<HTMLButtonElement>(
      `[role="group"][aria-label="${label} 추이"] button`
    )
  ]
}

it('받는 동안 뼈대를 두고, 받지 못하면 이력을 받지 못했다고 알린다', async () => {
  const { promise, resolve } = Promise.withResolvers<void>()
  const requested: string[] = []
  server.use(
    http.get(HISTORY_URL, async ({ request }) => {
      requested.push(request.url)
      await promise

      return apiFailure(500, 'INTERNAL_SERVER_ERROR', '서버 오류로 이력을 처리하지 못했습니다.')
    })
  )
  await render()

  expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()

  resolve()

  await vi.waitFor(() => expect(text('[role="alert"]')).toEqual(['이력을 받지 못했습니다.']))
  expect(requested).toEqual([HISTORY_URL])
})

it('이력이 없으면 빈 상태와 최신 순 이름 변경 표에 한국 날짜와 시각을 표시한다', async () => {
  await renderLoaded({
    basics: [],
    scores: [],
    sectionChanges: {},
    nameChanges: storyHistory.nameChanges,
    changes: []
  })

  expect(text('p')).toEqual(['저장된 이력이 없습니다.'])
  expect(text('h2')).toEqual(['이름 변경2'])
  expect(text('tbody tr')).toEqual([
    '01-29모험단명모험단2→모험단1',
    '25-01-23캐릭터명캐릭터3→캐릭터1'
  ])
  expect(
    [...container.querySelectorAll<HTMLTimeElement>('tbody time')].map((time) => time.title)
  ).toEqual(['01-29 04:29', '25-01-23 22:52'])
})

it('버퍼의 첫 저장은 변경 태그와 증감 없이 네 지표와 두 차트를 보인다', async () => {
  await renderLoaded(storySingleHistory, BUFFER)

  expect(text('h2')).toEqual(['히스토리1'])
  expect(text('h3')).toEqual(['명성', '버프 점수'])
  expect(text('article button')).toEqual([
    '12분 전첫 저장명성125,689버프 점수4,000,000세트2,555pt안개Lv 100'
  ])
  expect(text('article li')).toEqual([])
  expect(chartButtons('버프 점수')).toHaveLength(1)
})

it('12개 중 최근 10개만 표시하고 마지막 기록은 11번째 기록과 비교한다', async () => {
  await renderLoaded(storyHistory)

  expect(text('h2')).toEqual(['히스토리10', '이름 변경2'])
  expect(records()).toHaveLength(10)
  expect(text('article time').slice(0, 3)).toEqual(['12분 전', '3시간 전', '1일 전'])
  expect(text('article time').at(-1)).toBe('11-17')
  expect(text('article button').at(-1)).toBe(
    '11-17명성+457132,877장비 점수+6,4001,182,900세트+40pt2,260pt안개+1Lv 94'
  )

  for (const label of ['명성', '장비 점수']) {
    const buttons = chartButtons(label)
    expect(buttons).toHaveLength(10)
    expect(buttons[0]?.ariaLabel).toBe('11-17 20:15')
    expect(buttons.at(-1)?.ariaLabel).toBe('12-29 10:13')
  }

  expect(text('article .badge')).toEqual([
    '아바타 변경',
    '안개 융화 변경',
    '스킬 변경',
    '서약 변경',
    '버프 강화 변경'
  ])
  expect(container.textContent).not.toMatch(HIDDEN_LABELS)
})

it('교체한 장비와 아티팩트는 교체 전후 순으로 아이콘과 이름을 표시한다', async () => {
  await renderLoaded(storyHistory)

  const rows = [...container.querySelectorAll('article li')]
  const icons = (row: Element) =>
    [...row.querySelectorAll('img')].map((img) => img.src.split('/').at(-1))

  expect(rows[0]?.textContent).toBe('아티팩트 레드비룡의 기운찬 발톱[이벤트]타오르는 황혼의 공명')
  expect(icons(rows[0]!)).toEqual([
    '1c72c987497d0ba4f294a1561f5d47df',
    '5d87be5ea086559ac4cebbf3419be5ec'
  ])
  expect(rows[0]?.querySelectorAll('svg')).toHaveLength(1)
  expect(rows[1]?.textContent).toBe('무기시크릿 듀엣재앙의 송곳니')
  expect(icons(rows[1]!)).toEqual([
    '4c2c36b92f60155c579d36eea9786324',
    '89c42c1d02e6749244ce518e9b34e1c7'
  ])
  expect(rows[1]?.querySelectorAll('svg')).toHaveLength(1)
  expect(rows[2]?.textContent).toBe('세트황금향의 축복포인트2,480pt2,555pt')
  expect(rows[2]?.querySelector('svg')).not.toBeNull()
})

it('같은 장비의 수치 변경은 아이콘 하나와 변경 항목별 화살표를 표시한다', async () => {
  await renderLoaded(storyHistory)

  const rows = [...container.querySelectorAll('article li')]
  const changes = [
    ['무기시크릿 듀엣재련78', 1],
    ['상의긍휼 속 자비의 상의마법부여최종 데미지 증가+1%+3%증폭+10+11', 2],
    ['신발고요한 안식의 신발강화+11+12', 1],
    ['목걸이성스러운 믿음의 목걸이조율III', 1]
  ] as const

  for (const [name, count] of changes) {
    const row = rows.find((element) => element.textContent === name)
    expect(row?.querySelectorAll('img')).toHaveLength(1)
    expect(row?.querySelectorAll('svg')).toHaveLength(count)
  }
})

it('동작을 허용하면 차트에서 고른 기록까지 부드럽게 스크롤한다', async () => {
  const matchMedia = window.matchMedia.bind(window)
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(matchMedia(query), {
      matches: query === '(prefers-reduced-motion: no-preference)'
    })
  )
  await renderLoaded(storyHistory)
  const oldest = records().at(-1)!
  oldest.scrollIntoView = vi.fn()
  await act(async () => chartButtons('장비 점수')[0]!.click())

  expect(oldest.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'nearest' })
})

it('차트와 목록 선택을 동기화하고 차트에서 고른 기록으로 스크롤하며 상세를 추가 요청하지 않는다', async () => {
  const snapshot = vi.fn(() => HttpResponse.json(DEALER))
  server.use(http.get(SNAPSHOT_URL, snapshot))
  await renderLoaded(storyHistory)
  const oldest = records().at(-1)!
  oldest.scrollIntoView = vi.fn()
  expect(text('section time').slice(0, 2)).toEqual(['12분 전', '12분 전'])

  await act(async () => chartButtons('장비 점수')[0]!.click())

  expect(oldest.scrollIntoView).toHaveBeenCalledOnce()
  expect(oldest.scrollIntoView).toHaveBeenCalledWith({ behavior: 'instant', block: 'nearest' })
  expect(oldest.querySelector('button')?.ariaPressed).toBe('true')
  expect(chartButtons('명성')[0]?.ariaPressed).toBe('true')
  expect(text('section time').slice(0, 2)).toEqual(['11-17', '11-17'])
  expect(text('section[aria-label="명성 추이"] > div:first-child')).toEqual([
    '명성11-17132,877+457'
  ])
  expect(container.querySelector('section time')?.getAttribute('title')).toBe('11-17 20:15')

  await act(async () => records()[1]!.querySelector('button')!.click())

  expect(chartButtons('명성').at(-2)?.ariaPressed).toBe('true')
  expect(chartButtons('장비 점수').at(-2)?.ariaPressed).toBe('true')
  expect(text('article button[aria-pressed="true"] time')).toEqual(['3시간 전'])
  expect(
    container.querySelector('article button[aria-pressed="true"] time')?.getAttribute('title')
  ).toBe('12-29 07:10')
  expect(snapshot).not.toHaveBeenCalled()
})

it('근사 점수와 그 점수를 사용한 양쪽 증감에 점선 밑줄을 긋는다', async () => {
  const scores = storyHistory.scores.map((score) =>
    score.value === 1361227
      ? { ...score, approximate: { source: 'legacy_fusion_policy_a' } }
      : score
  )

  await renderLoaded({ ...storyHistory, scores })

  expect(text('article .border-dotted[title="근사값"]')).toEqual(['+8,420', '+64,350', '1,361,227'])
})

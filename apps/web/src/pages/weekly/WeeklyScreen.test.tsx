// @vitest-environment jsdom
import { delay, HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AdventureWeekly, WeeklyCharacter } from '#entities/adventure-guild'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { storyAdventureEquipment, storyAdventureTimeline } from './api/adventure.fixture'
import {
  ADVENTURE_ACTIVITY_URL,
  ADVENTURE_EQUIPMENT_URL,
  ADVENTURE_REFRESH_URL,
  ADVENTURE_TIMELINE_URL,
  ADVENTURE_WEEKLY_URL
} from './api/adventure.handlers'
import { AdventureEquipmentScreen } from './AdventureEquipmentScreen'
import { AdventureTimelineScreen } from './AdventureTimelineScreen'
import { AdventureEntryScreen, WeeklyScreen } from './WeeklyScreen'

let container: HTMLDivElement
let root: Root
let requested: string[]

beforeEach(() => {
  requested = []
  server.use(
    http.get(ADVENTURE_REFRESH_URL, ({ request }) => {
      record(request)

      return HttpResponse.json({ pending: false })
    }),
    http.post(ADVENTURE_REFRESH_URL, ({ request }) => {
      record(request)

      return HttpResponse.json({ accepted: true })
    })
  )
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

function weeklyCharacter(
  index: number,
  weeklyClears: WeeklyCharacter['weeklyClears'],
  score: WeeklyCharacter['score'] = null,
  sets: Pick<WeeklyCharacter, 'equipmentSet' | 'oathSet'> = { equipmentSet: null, oathSet: null }
): WeeklyCharacter {
  return {
    serverId: 'cain',
    characterId: `character-${index}`,
    characterName: `합성${index}`,
    adventureName: '합성 모험단',
    level: 115,
    jobId: 'job-1',
    jobGrowId: 'grow-1',
    jobName: '합성 직업',
    jobGrowName: '眞 합성 전직',
    fame: 90000 - index,
    guildId: null,
    guildName: null,
    role: null,
    score,
    ...sets,
    setupWarnings: [],
    weeklyClears
  }
}

const weekly: AdventureWeekly = {
  adventureName: '합성 모험단',
  clearNames: [
    { kind: 'raid', name: '디레지에 레이드' },
    { kind: 'raid', name: '무너진 성자 미카엘라' },
    { kind: 'legion', name: '다 레기온' }
  ],
  characters: [
    weeklyCharacter(
      1,
      [
        { kind: 'raid', name: '무너진 성자 미카엘라' },
        { kind: 'legion', name: '다 레기온' }
      ],
      { calculator: 'buff', value: 4_120_000, approximate: null },
      {
        equipmentSet: { id: 'synthetic-set', name: '합성 장비 세트' },
        oathSet: { id: 1, name: '합성 서약', option: null }
      }
    ),
    weeklyCharacter(2, [])
  ]
}

type Reply = () => Response | Promise<Response>

function failure(): Response {
  return HttpResponse.json(
    { error: { code: 'INTERNAL_SERVER_ERROR', message: '합성 오류' } },
    { status: 500 }
  )
}

async function pending(): Promise<Response> {
  await delay('infinite')

  return failure()
}

function record(request: Request): void {
  const path = decodeURIComponent(request.url.slice(API_BASE_URL.length))
  requested.push(`${request.method} ${path}`)
}

// 앞의 응답은 한 번씩 쓰고 마지막 응답은 그 뒤 요청에도 계속 쓴다.
function serve(url: string, replies: readonly Reply[]): void {
  server.use(
    ...replies.map((reply, index) =>
      http.get(
        url,
        ({ request }) => {
          record(request)

          return reply()
        },
        { once: index < replies.length - 1 }
      )
    )
  )
}

function render(screen: React.JSX.Element): Promise<void> {
  return act(async () =>
    root.render(
      <TestQueryClient>
        <TestRouter>{screen}</TestRouter>
      </TestQueryClient>
    )
  )
}

function renderWeekly(
  adventureName: string,
  weeklyReplies: readonly Reply[],
  {
    activityReplies = [pending],
    onAdventureOpen = vi.fn()
  }: { activityReplies?: readonly Reply[]; onAdventureOpen?: (adventureName: string) => void } = {}
): Promise<void> {
  server.use(oathCatalogHandlers.notUploaded)
  serve(ADVENTURE_WEEKLY_URL, weeklyReplies)
  serve(ADVENTURE_ACTIVITY_URL, activityReplies)

  return render(
    <WeeklyScreen
      adventureName={adventureName}
      season={undefined}
      onSeasonChange={vi.fn()}
      onAdventureOpen={onAdventureOpen}
    />
  )
}

function respondWeekly(body: AdventureWeekly): Reply {
  return () => HttpResponse.json(body)
}

function listName(): string | null | undefined {
  return container.querySelector('section h2')?.textContent
}

function headerRows(): string[][] {
  return [...container.querySelectorAll('thead tr')].map((row) =>
    [...row.querySelectorAll('th')].map((cell) => cell.textContent ?? '')
  )
}

function bodyRows(): string[][] {
  return [...container.querySelectorAll('tbody tr')].map((row) =>
    [...row.querySelectorAll('td')].map((cell) => cell.textContent ?? '')
  )
}

function clearMarks(): boolean[][] {
  return [...container.querySelectorAll('tbody tr')].map((row) =>
    [...row.querySelectorAll('td')].slice(-3).map((cell) => cell.querySelector('svg') !== null)
  )
}

function characterLinks(): number {
  return container.querySelectorAll('tbody a').length
}

function button(name: string): HTMLButtonElement | undefined {
  return [...container.querySelectorAll('button')].find(
    (item) => item.textContent === name || item.getAttribute('aria-label') === name
  )
}

async function submitName(name: string): Promise<void> {
  const form = container.querySelector<HTMLFormElement>('form')!
  const input = form.querySelector<HTMLInputElement>('input[aria-label="모험단"]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, name)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => form.requestSubmit())
}

it('모험단 이름 입력 화면은 제목 한 줄과 빈 입력, 보기 버튼만 두고 조회하지 않는다', async () => {
  await render(<AdventureEntryScreen onAdventureOpen={vi.fn()} />)

  expect(container.querySelector('h1')?.textContent).toBe('모험단')
  expect(container.querySelector<HTMLInputElement>('input[aria-label="모험단"]')?.value).toBe('')
  expect(container.querySelector('nav[aria-label="시즌"]')).toBeNull()
  expect(container.querySelector('section')).toBeNull()
  expect(container.querySelector('p')).toBeNull()
  expect(button('보기')).toBeDefined()
  expect(button('갱신')).toBeUndefined()
  expect(requested).toEqual([])
})

it('모험단 화면의 입력은 지금 모험단 이름으로 시작하고, 보기를 누르면 앞뒤 공백을 뺀 이름을 열며 빈 이름은 열지 않는다', async () => {
  const onAdventureOpen = vi.fn()
  await renderWeekly('합성 모험단', [respondWeekly(weekly)], { onAdventureOpen })
  expect(container.querySelector<HTMLInputElement>('input[aria-label="모험단"]')?.value).toBe(
    '합성 모험단'
  )

  await submitName('  ')
  expect(onAdventureOpen).not.toHaveBeenCalled()
  await submitName(' 다른 모험단 ')

  expect(onAdventureOpen.mock.calls).toEqual([['다른 모험단']])
})

it('표 위에 제목 없이 한 줄 헤더에 세트 열과 줄인 레이드 이름의 클리어 열을 응답 순서로 두고, 응답 순서의 캐릭터마다 세트, 점수와 클리어한 칸의 체크를 두며 값이 없으면 -다', async () => {
  await renderWeekly('합성 모험단', [respondWeekly(weekly)])
  await vi.waitFor(() => expect(characterLinks()).toBe(2))

  expect(listName()).toBeUndefined()
  expect(headerRows()).toEqual([
    ['#', '캐릭터', '세트', '최고 명성', '최고 점수', '디레지에', '미카엘라', '다 레기온']
  ])
  const [first, second] = bodyRows()
  expect(first.slice(2)).toEqual(['합성 장비 세트합성 서약', '89,999', '4,120,000', '', '', ''])
  expect(second.slice(2)).toEqual(['-', '89,998', '-', '', '', ''])
  expect(clearMarks()).toEqual([
    [false, true, true],
    [false, false, false]
  ])
  const link = container.querySelector<HTMLAnchorElement>('tbody a')!
  expect(link.textContent).toBe('합성1')
  expect(link.getAttribute('href')).toBe('/c/cain/character-1')
})

it('최고 명성 헤더만 정렬하고 동점 순서와 명성이 없는 행의 마지막 위치를 유지한다', async () => {
  const characters = [
    weeklyCharacter(1, []),
    weeklyCharacter(2, []),
    { ...weeklyCharacter(3, []), fame: 89998 },
    { ...weeklyCharacter(4, []), fame: null }
  ]

  await renderWeekly('합성 모험단', [respondWeekly({ ...weekly, characters })])
  await vi.waitFor(() => expect(characterLinks()).toBe(4))

  function names(): string[] {
    return [...container.querySelectorAll('tbody a')].map((link) => link.textContent)
  }

  expect(container.querySelector('[aria-label="이번 주 클리어 정렬"]')).toBeNull()
  const buttons = container.querySelectorAll<HTMLButtonElement>('thead button')
  expect(buttons).toHaveLength(1)
  const button = buttons[0]!
  const heading = button.closest('th')!
  expect(button.textContent).toBe('최고 명성')
  expect(heading.getAttribute('aria-sort')).toBe('descending')
  expect(names()).toEqual(['합성1', '합성2', '합성3', '합성4'])

  await act(async () => button.click())
  expect(heading.getAttribute('aria-sort')).toBe('ascending')
  expect(names()).toEqual(['합성2', '합성3', '합성1', '합성4'])

  await act(async () => button.click())
  expect(heading.getAttribute('aria-sort')).toBe('descending')
  expect(names()).toEqual(['합성1', '합성2', '합성3', '합성4'])
})

it('캐릭터마다 이름 링크와 분리된 아이콘 하나로 해당 세팅 경고만 보여준다', async () => {
  const characters: WeeklyCharacter[] = [
    {
      ...weeklyCharacter(1, []),
      setupWarnings: [
        { kind: 'amplification', slotName: '상의', actualStat: '힘', expectedStat: '지능' },
        { kind: 'buffCreature' },
        { kind: 'awakeningCooldown', skillName: '테러블 로어' }
      ]
    },
    {
      ...weeklyCharacter(2, []),
      setupWarnings: [{ kind: 'awakeningCooldown', skillName: '사운드 오브 뮤즈' }]
    },
    weeklyCharacter(3, [])
  ]

  await renderWeekly(weekly.adventureName, [respondWeekly({ ...weekly, characters })])
  await vi.waitFor(() => expect(characterLinks()).toBe(3))
  const triggers = container.querySelectorAll<HTMLButtonElement>(
    'tbody button[aria-label="세팅 경고"]'
  )
  expect(
    [...triggers].map((trigger) => trigger.closest('tr')?.querySelector('a')?.textContent)
  ).toEqual(['합성1', '합성2'])
  expect(triggers[0]!.closest('a')).toBeNull()
  expect(triggers[1]!.getAttribute('aria-description')).toBe(
    '1각 쿨타임 감소 VP 미선택 (사운드 오브 뮤즈)'
  )
  const messages = () =>
    [...document.querySelectorAll('[data-base-ui-portal] [data-open] li')].map(
      (line) => line.textContent
    )

  await act(async () => triggers[0]!.focus())
  await vi.waitFor(() =>
    expect(messages()).toEqual([
      '상의 증폭 불일치 (힘 → 지능)',
      '버프 강화 크리쳐를 장착 중인 크리쳐로 바꾸면 버프 점수가 올라갑니다',
      '1각 쿨타임 감소 VP 미선택 (테러블 로어)'
    ])
  )

  await act(async () => triggers[0]!.blur())
  await vi.waitFor(() => expect(messages()).toEqual([]))
  await act(async () => {
    triggers[1]!.dispatchEvent(new MouseEvent('mouseenter'))
  })
  await vi.waitFor(() =>
    expect(messages()).toEqual(['1각 쿨타임 감소 VP 미선택 (사운드 오브 뮤즈)'])
  )
})

it('클리어 이름이 없는 응답은 #, 캐릭터, 세트, 명성, 점수 열만 그린다', async () => {
  await renderWeekly('합성 모험단', [
    respondWeekly({
      ...weekly,
      clearNames: [],
      characters: weekly.characters.map((character) => ({ ...character, weeklyClears: [] }))
    })
  ])
  await vi.waitFor(() => expect(characterLinks()).toBe(2))

  expect(headerRows()).toEqual([['#', '캐릭터', '세트', '최고 명성', '최고 점수']])
  expect(bodyRows()).toHaveLength(2)
})

it('캐릭터가 없는 응답은 모험단 이름 한 줄만 둔다', async () => {
  await renderWeekly('없는 모험단', [
    respondWeekly({ adventureName: '없는 모험단', clearNames: [], characters: [] })
  ])

  await vi.waitFor(() => expect(listName()).toBe('없는 모험단'))
  expect(container.querySelector('section table')).toBeNull()
  expect(container.querySelector('section p')).toBeNull()
})

it('갱신을 누르면 다시 받는 동안 받아 둔 표와 받는 중 버튼을 두고, 두 요청이 모두 끝나면 새 주간 던파 표를 그리고 갱신 버튼은 꺼 둔다', async () => {
  const refreshedWeekly = Promise.withResolvers<Response>()
  const refreshedActivity = Promise.withResolvers<Response>()
  await renderWeekly(
    '합성 모험단',
    [
      respondWeekly({ ...weekly, characters: [weekly.characters[1]] }),
      () => refreshedWeekly.promise
    ],
    { activityReplies: [failure, () => refreshedActivity.promise] }
  )
  await vi.waitFor(() => {
    expect(characterLinks()).toBe(1)
    expect(requested).toHaveLength(2)
  })

  await act(async () => button('갱신')!.click())
  expect(button('받는 중')?.disabled).toBe(true)
  expect(container.querySelector('section [aria-busy="true"]')).toBeNull()
  expect(bodyRows()).toHaveLength(1)

  refreshedWeekly.resolve(HttpResponse.json(weekly))
  await vi.waitFor(() => expect(characterLinks()).toBe(2))
  expect(button('받는 중')?.disabled).toBe(true)

  refreshedActivity.resolve(failure())
  await vi.waitFor(() => expect(button('갱신')?.disabled).toBe(true))
  expect(requested.toSorted()).toEqual([
    'GET /adventures/합성 모험단/activity',
    'GET /adventures/합성 모험단/activity',
    'GET /adventures/합성 모험단/refresh',
    'GET /adventures/합성 모험단/weekly',
    'GET /adventures/합성 모험단/weekly',
    'POST /adventures/합성 모험단/refresh'
  ])
})

it('갱신이 실패하면 오류 문구 없이 받아 둔 표를 둔다', async () => {
  await renderWeekly('합성 모험단', [respondWeekly(weekly), failure], {
    activityReplies: [failure]
  })
  await vi.waitFor(() => {
    expect(characterLinks()).toBe(2)
    expect(requested).toHaveLength(2)
  })

  await act(async () => button('갱신')!.click())
  await vi.waitFor(() => {
    expect(button('받는 중')).toBeUndefined()
    expect(button('갱신')?.disabled).toBe(true)
  })

  expect(requested.filter((request) => request.endsWith('/weekly'))).toHaveLength(2)
  expect(bodyRows()).toHaveLength(2)
  expect(container.querySelector('section [role="alert"]')).toBeNull()
})

const REFRESH_POST = 'POST /adventures/합성 모험단/refresh'
const REFRESH_GET = 'GET /adventures/합성 모험단/refresh'
const WEEKLY_GET = 'GET /adventures/합성 모험단/weekly'

it('갱신 요청을 보내지 못하면 기다리지 않고 다시 시도할 수 있다', async () => {
  server.use(
    http.post(
      ADVENTURE_REFRESH_URL,
      ({ request }) => {
        record(request)

        return failure()
      },
      { once: true }
    )
  )
  await renderWeekly('합성 모험단', [respondWeekly(weekly)], { activityReplies: [failure] })
  await vi.waitFor(() => expect(characterLinks()).toBe(2))

  await act(async () => button('갱신')!.click())
  await vi.waitFor(() => expect(button('갱신 다시 시도')?.disabled).toBe(false))
  expect(requested.filter((request) => request.endsWith('/refresh'))).toEqual([REFRESH_POST])
  expect(requested.filter((request) => request === WEEKLY_GET)).toHaveLength(1)

  await act(async () => button('갱신 다시 시도')!.click())
  await vi.waitFor(() => expect(button('갱신')?.disabled).toBe(true))
  expect(requested.filter((request) => request.endsWith('/refresh'))).toEqual([
    REFRESH_POST,
    REFRESH_POST,
    REFRESH_GET
  ])
})

it('갱신 진행 상태가 남아 있는 동안 받아 둔 표를 보이고 화면을 떠나면 상태 조회를 멈춘다', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    let pending = true
    server.use(
      http.get(ADVENTURE_REFRESH_URL, ({ request }) => {
        record(request)

        return HttpResponse.json({ pending })
      })
    )
    const original = { ...weekly, characters: [weekly.characters[1]] }
    await renderWeekly('합성 모험단', [respondWeekly(original), respondWeekly(weekly)], {
      activityReplies: [failure]
    })
    await vi.waitFor(() => expect(characterLinks()).toBe(1))
    expect(requested.filter((request) => request.endsWith('/refresh'))).toEqual([])

    await act(async () => button('갱신')!.click())
    await vi.waitFor(() => expect(requested).toContain(REFRESH_GET))
    await act(async () => vi.advanceTimersByTimeAsync(3000))
    await vi.waitFor(() =>
      expect(requested.filter((request) => request === REFRESH_GET)).toHaveLength(2)
    )
    expect(requested.filter((request) => request === WEEKLY_GET)).toHaveLength(1)
    expect(characterLinks()).toBe(1)

    await render(<AdventureEntryScreen onAdventureOpen={vi.fn()} />)
    await act(async () => vi.advanceTimersByTimeAsync(12_000))
    expect(requested.filter((request) => request === REFRESH_GET)).toHaveLength(2)

    pending = false
    await render(
      <WeeklyScreen
        adventureName="합성 모험단"
        season={undefined}
        onAdventureOpen={vi.fn()}
        onSeasonChange={vi.fn()}
      />
    )
    await vi.waitFor(() => expect(characterLinks()).toBe(2))
    expect(requested.filter((request) => request === REFRESH_POST)).toHaveLength(1)
    expect(requested.filter((request) => request === REFRESH_GET)).toHaveLength(3)
    expect(requested.lastIndexOf(WEEKLY_GET)).toBeGreaterThan(requested.lastIndexOf(REFRESH_GET))
    await act(async () => vi.advanceTimersByTimeAsync(12_000))
    expect(requested.filter((request) => request === REFRESH_GET)).toHaveLength(3)
  } finally {
    vi.useRealTimers()
  }
})

it.each(['상태 조회 실패', '대기 시간 초과'])(
  '%s면 상태 확인을 멈추고 다시 확인할 때 동기화를 추가로 요청하지 않는다',
  async (outcome) => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      let pending = true
      server.use(
        http.get(ADVENTURE_REFRESH_URL, ({ request }) => {
          record(request)

          if (pending && outcome === '상태 조회 실패') {
            return failure()
          }

          return HttpResponse.json({ pending })
        })
      )
      await renderWeekly('합성 모험단', [respondWeekly(weekly)], { activityReplies: [failure] })
      await vi.waitFor(() => expect(characterLinks()).toBe(2))
      await act(async () => button('갱신')!.click())
      await vi.waitFor(() => expect(requested).toContain(REFRESH_GET))
      if (outcome === '대기 시간 초과') {
        await act(async () => vi.advanceTimersByTimeAsync(93_000))
      }

      await vi.waitFor(() => expect(button('상태 다시 확인')?.disabled).toBe(false))
      const reads = requested.filter((request) => request === REFRESH_GET).length
      await act(async () => vi.advanceTimersByTimeAsync(9000))
      expect(requested.filter((request) => request === REFRESH_GET)).toHaveLength(reads)
      expect(requested.filter((request) => request === WEEKLY_GET)).toHaveLength(1)

      pending = false
      await act(async () => button('상태 다시 확인')!.click())
      await vi.waitFor(() => expect(button('갱신')?.disabled).toBe(true))
      expect(requested.filter((request) => request === REFRESH_POST)).toHaveLength(1)
      expect(requested.filter((request) => request === REFRESH_GET)).toHaveLength(reads + 1)
      expect(requested.filter((request) => request === WEEKLY_GET)).toHaveLength(2)
    } finally {
      vi.useRealTimers()
    }
  }
)

it('갱신 버튼은 누른 뒤 5분 동안 꺼 두고, 화면을 다시 그려도 그대로 두며 5분이 지나면 켠다', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })

  try {
    const screen = (key: string) => (
      <WeeklyScreen
        key={key}
        adventureName="합성 모험단"
        season={undefined}
        onSeasonChange={vi.fn()}
        onAdventureOpen={vi.fn()}
      />
    )

    server.use(oathCatalogHandlers.notUploaded)
    serve(ADVENTURE_WEEKLY_URL, [respondWeekly(weekly)])
    serve(ADVENTURE_ACTIVITY_URL, [failure])
    await render(screen('first'))
    await vi.waitFor(() => expect(characterLinks()).toBe(2))

    await act(async () => button('갱신')!.click())
    await vi.waitFor(() => expect(button('갱신')?.disabled).toBe(true))

    await render(screen('second'))
    await act(async () => vi.advanceTimersByTime(5 * 60_000 - 1_000))
    expect(button('갱신')?.disabled).toBe(true)

    await act(async () => vi.advanceTimersByTime(1_000))
    expect(button('갱신')?.disabled).toBe(false)
  } finally {
    vi.useRealTimers()
  }
})

it.each([
  ['장비', AdventureEquipmentScreen, 'equipment'],
  ['타임라인', AdventureTimelineScreen, 'timeline']
] as const)(
  '%s 탭에서 갱신하면 새 조회를 시작하고, 받는 중에 탭을 옮겨도 동기화를 한 번만 요청한다',
  async (_name, Screen, path) => {
    const accepted = Promise.withResolvers<Response>()
    server.use(
      oathCatalogHandlers.notUploaded,
      http.post(ADVENTURE_REFRESH_URL, ({ request }) => {
        record(request)

        return accepted.promise
      })
    )
    serve(ADVENTURE_EQUIPMENT_URL, [() => HttpResponse.json(storyAdventureEquipment(null, null))])
    serve(ADVENTURE_TIMELINE_URL, [() => HttpResponse.json(storyAdventureTimeline(null))])
    const secondTab = path === 'equipment' ? 'timeline' : 'equipment'
    const OtherScreen = path === 'equipment' ? AdventureTimelineScreen : AdventureEquipmentScreen
    const props = {
      adventureName: '합성 모험단',
      search: {},
      onSearchChange: vi.fn(),
      onAdventureOpen: vi.fn()
    }
    await render(<Screen {...props} />)
    const get = `GET /adventures/합성 모험단/${path}`
    const otherGet = `GET /adventures/합성 모험단/${secondTab}`
    const post = 'POST /adventures/합성 모험단/refresh'
    await vi.waitFor(() => expect(requested).toEqual([get]))

    await act(async () => button('갱신')!.click())
    await vi.waitFor(() => expect(requested).toEqual([get, post]))
    await render(<OtherScreen {...props} />)
    await vi.waitFor(() => expect(button('받는 중')?.disabled).toBe(true))
    await act(async () => button('받는 중')!.click())
    await vi.waitFor(() => expect(requested).toEqual([get, post, otherGet]))
    await vi.waitFor(() => expect(container.querySelector('[aria-busy="true"]')).toBeNull())

    accepted.resolve(HttpResponse.json({ accepted: true }))
    await vi.waitFor(() => expect(button('갱신')?.disabled).toBe(true))
    const status = 'GET /adventures/합성 모험단/refresh'
    expect(requested).toEqual([get, post, otherGet, status, otherGet])
    await render(<Screen {...props} />)
    await vi.waitFor(() => expect(requested).toEqual([get, post, otherGet, status, otherGet, get]))
    expect(button('갱신')?.disabled).toBe(true)
  }
)

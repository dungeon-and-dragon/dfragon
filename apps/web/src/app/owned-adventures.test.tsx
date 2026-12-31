// @vitest-environment jsdom
import { RouterProvider } from '@tanstack/react-router'
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import type { OwnedAdventure } from '#entities/account'
import { CHARACTER_SERVER_NAMES, displayJobName } from '#entities/character'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import {
  storyAdventureActivity,
  storyAdventureEquipment,
  storyAdventureSeasonDays,
  storyAdventureTimeline,
  storyAdventureWeekly
} from '#pages/weekly/api/adventure.fixture'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { IsolatedBroadcastChannel } from '#testing/test-support/isolated-broadcast-channel'
import { server } from '#testing/test-support/msw-server'
import { TODAY_GRADE_URL } from '#widgets/global-bar/api/today-grade.handlers'
import { getRouter } from './router'

vi.mock('#app/RootDocument', () => ({
  RootDocument: ({ children }: { children: React.ReactNode }) => children
}))

const profile = { id: '1', displayName: '프로필1', username: 'profile1', avatarUrl: null }
const tableKey = 'dfragon:table-preferences'
const accessHeader = 'X-DFragon-Account-Id'
const adventurePath = `${API_BASE_URL}/account/adventures`
const groupToggleSelector = 'section > header > button[aria-expanded][aria-controls]'
const openGroupContentSelector =
  'main section:has(> header > button[aria-expanded="true"][aria-controls]) > div'
const initialAdventureNamePattern = /모험단1/g
const initialAdventure: OwnedAdventure = {
  adventureId: '31',
  adventureName: '모험단1',
  color: 'blue',
  needsVerification: false,
  defaultVisible: true
}
const roster = storyAdventureWeekly.characters.slice(0, 2).map((row, index) => ({
  ...row,
  adventureName: initialAdventure.adventureName,
  visible: index === 0,
  weekly: index === 0
}))
const firstCharacter = roster[0]!
const excludedCharacter = roster[1]!
let container: HTMLDivElement
let root: Root
let account: typeof profile | null

beforeEach(() => {
  localStorage.clear()
  account = profile
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('BroadcastChannel', IsolatedBroadcastChannel)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  server.use(
    http.get(TODAY_GRADE_URL, () =>
      HttpResponse.json({ percent: 85, expiresAt: new Date(Date.now() + 60_000).toISOString() })
    ),
    http.get(`${API_BASE_URL}/auth/session`, () => HttpResponse.json({ account })),
    oathCatalogHandlers.notUploaded
  )
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function open(path: string): Promise<void> {
  window.history.replaceState(null, '', path)
  const router = getRouter()
  await act(async () => root.render(<RouterProvider router={router} />))
}

function main(): HTMLElement {
  return container.querySelector('main')!
}

async function shown(text: string): Promise<void> {
  await vi.waitFor(() => expect(main().textContent).toContain(text))
}

async function click(selector: string): Promise<void> {
  const element = await vi.waitFor(() => {
    const target = container.querySelector<HTMLElement>(selector)
    expect(target).not.toBeNull()
    if (target instanceof HTMLButtonElement) {
      expect(target.disabled).toBe(false)
    }

    return target!
  })
  await act(async () => element.click())
}

async function clickText(selector: string, text: string): Promise<void> {
  const element = await vi.waitFor(() => {
    const target = [...container.querySelectorAll<HTMLElement>(selector)].find(
      (element) => element.textContent?.trim() === text
    )
    expect(target).toBeDefined()
    if (target instanceof HTMLButtonElement) {
      expect(target.disabled).toBe(false)
    }

    return target!
  })
  await act(async () => element.click())
}

function groupToggles(): HTMLButtonElement[] {
  return [...main().querySelectorAll<HTMLButtonElement>(groupToggleSelector)]
}

function groupHeaderText(): string[] {
  return groupToggles().map((button) => button.parentElement?.textContent ?? '')
}

function groupHeaderButton(
  toggle: HTMLButtonElement,
  label: string
): HTMLButtonElement | undefined {
  return [...toggle.parentElement!.querySelectorAll('button')].find(
    (button) => button.textContent?.trim() === label
  )
}

function expectRosterToolbar(): void {
  const buttons = [...main().querySelectorAll('button')]
  const filter = buttons.find((button) => button.textContent?.trim() === '필터')
  expect(filter?.nextElementSibling?.textContent?.trim()).toBe('열 설정')
  expect(main().querySelector('table[aria-label="주간 현황"]')).not.toBeNull()
  expect(main().textContent).not.toContain('주간 현황')
}

function fail(status: number): HttpResponse<object> {
  return HttpResponse.json({ error: { code: 'MOCK_FAILURE' } }, { status })
}

it('전체 조회의 일부 실패에도 남은 모험단을 관리하고 계정 교체 뒤 이전 행과 선택을 사용하지 않는다', async () => {
  const second = {
    ...initialAdventure,
    adventureId: '32',
    adventureName: '모험단2',
    alias: '부계정'
  }
  const third = { ...initialAdventure, adventureId: '33', adventureName: '모험단3' }
  const rosterReads: string[] = []
  server.use(
    http.get(adventurePath, ({ request }) => {
      const id = request.headers.get(accessHeader)

      return HttpResponse.json({
        adventures: id === '1' ? [{ ...initialAdventure, alias: '본계정' }, second] : [third]
      })
    }),
    http.get(`${adventurePath}/:adventureId/characters`, ({ params, request }) => {
      const id = String(params.adventureId)
      rosterReads.push(`${request.headers.get(accessHeader)}/${id}`)
      if (id === '32') {
        return fail(500)
      }
      const characters =
        id === '31' ? roster : [{ ...firstCharacter, characterName: '새계정캐릭터' }]

      return HttpResponse.json({ adventureName: '모험단', characters })
    }),
    http.get(`${adventurePath}/:adventureId/weekly`, () => HttpResponse.json(storyAdventureWeekly))
  )

  await open('/adventures')
  await shown('모험단2 캐릭터를 조회하지 못했습니다.')
  await shown(firstCharacter.characterName)
  expect(main().querySelector('tbody')?.textContent).toContain('모험단1')
  expect(main().textContent).not.toContain('본계정')
  expect(main().querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim()).toBe(
    '전체 보기'
  )
  expect(
    [...main().querySelectorAll('header button')].map((button) => button.textContent)
  ).not.toContain('수정')

  await clickText('main button', '모험단별 그룹')
  await shown('모험단별 그룹')
  expect(groupToggles()).toHaveLength(2)
  expect(main().textContent).not.toContain('부계정')
  await clickText('[role="tab"]', '모험단1')
  await shown('수정')
  const stored = localStorage.getItem('dfragon:adventures:preferences:1')
  expect(JSON.parse(stored ?? '{}')).toMatchObject({ adventureId: '31', view: 'grouped' })
  await clickText('.site-sidebar a', '내 모험단')
  await shown('수정')
  expect(main().querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim()).toBe(
    '모험단1'
  )

  await clickText('main header button', '수정')
  await shown('새 캐릭터 기본 공개')
  const preferences = { adventureId: '33', view: 'combined' }
  localStorage.setItem('dfragon:adventures:preferences:2', JSON.stringify(preferences))
  account = { ...profile, id: '2', displayName: '프로필2' }
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  await shown('새계정캐릭터')
  expect([...main().querySelectorAll('tbody a')].map((link) => link.textContent)).not.toContain(
    firstCharacter.characterName
  )
  expect(main().querySelector('[role="tablist"]')).toBeNull()
  expect(main().querySelector('h2')?.textContent).toBe('모험단3')
  expect(main().textContent).not.toContain('새 캐릭터 기본 공개')
  expect(JSON.parse(localStorage.getItem('dfragon:adventures:preferences:2') ?? '{}')).toEqual(
    preferences
  )
  expect(rosterReads).toContain('2/33')
  expect(rosterReads).not.toContain('2/31')
})

it.each([1, 2])(
  '모험단이 %i개일 때 상단에 실제 모험단명을 한 번만 표시하고 수정과 갱신을 나란히 표시한다',
  async (count) => {
    const adventures = [
      { ...initialAdventure, alias: '본계정' },
      { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
    ].slice(0, count)
    server.use(
      http.get(adventurePath, () => HttpResponse.json({ adventures })),
      http.get(`${adventurePath}/31/characters`, () =>
        HttpResponse.json({ adventureName: '모험단1', characters: roster })
      ),
      http.get(`${adventurePath}/31/weekly`, () => HttpResponse.json(storyAdventureWeekly))
    )

    await open('/adventures?adventureId=%2231%22')
    await shown(firstCharacter.characterName)
    const adventureLabel = main().querySelector(
      count === 1 ? 'header h2' : '[role="tab"][aria-selected="true"]'
    )
    expect(adventureLabel?.textContent?.trim()).toBe('모험단1')
    expect(main().textContent?.match(initialAdventureNamePattern)).toHaveLength(1)
    const headerButtons = [...main().querySelectorAll('header button:not([role="tab"])')].map(
      (button) => button.textContent?.trim()
    )
    expect(headerButtons).toEqual(['수정', '갱신'])
    expect(main().querySelector('h1')?.textContent).toBe('내 모험단')
    expect(main().querySelector('h1')?.classList.contains('sr-only')).toBe(true)
    expect(main().querySelector('table [role="checkbox"]')).toBeNull()
    expect(main().textContent).not.toContain('본계정')
    expect(main().querySelectorAll('[role="tab"]')).toHaveLength(count === 1 ? 0 : 3)
  }
)

function refreshButton(label = '갱신', selector = 'header button') {
  return [...main().querySelectorAll<HTMLButtonElement>(selector)].find(
    (button) => button.textContent === label
  )
}

function noticeText(): string | null | undefined {
  return main().querySelector('[role="status"]')?.textContent
}

it('선택한 모험단만 갱신하고 동기화가 끝나면 캐릭터와 주간 클리어를 다시 표시한다', async () => {
  const second = { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
  const clear = { kind: 'legion', name: '아포칼립스' }
  const renamed = { ...firstCharacter, characterName: '새이름', weeklyClears: [clear] }
  const added = { ...excludedCharacter, weekly: true, weeklyClears: [] }
  const posts: unknown[] = []
  const checks: string[] = []
  let done = false
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure, second] })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({
        adventureName: initialAdventure.adventureName,
        characters: done ? [renamed, added] : [firstCharacter]
      })
    ),
    http.get(`${adventurePath}/31/weekly`, () =>
      HttpResponse.json({
        adventureName: initialAdventure.adventureName,
        clearNames: [clear],
        characters: done ? [renamed, added] : [{ ...firstCharacter, weeklyClears: [] }]
      })
    ),
    http.post(`${adventurePath}/:adventureId/refresh`, async ({ params, request }) => {
      posts.push([params.adventureId, request.headers.get(accessHeader), await request.json()])

      return HttpResponse.json({ accepted: true })
    }),
    http.get(`${adventurePath}/:adventureId/refresh`, ({ params, request }) => {
      checks.push(`${params.adventureId}/${request.headers.get(accessHeader)}`)
      done = checks.length === 2

      return HttpResponse.json({ pending: !done })
    })
  )

  await open('/adventures?adventureId=%2231%22')
  await shown(firstCharacter.characterName)
  await vi.waitFor(() => expect(main().querySelector('tbody [aria-label="미완료"]')).not.toBeNull())
  vi.useFakeTimers({ shouldAdvanceTime: true })

  try {
    const button = refreshButton()!
    await act(async () => {
      button.click()
      button.click()
    })
    await vi.waitFor(() => expect(checks).toEqual(['31/1']))
    expect(refreshButton('받는 중')?.disabled).toBe(true)
    expect(main().textContent).toContain(firstCharacter.characterName)
    expect(main().querySelector('tbody [aria-label="미완료"]')).not.toBeNull()
    expect(noticeText()).toBe('')
    await act(() => vi.advanceTimersByTimeAsync(3000))
    await shown('새이름')
    await vi.waitFor(() => expect(refreshButton()?.disabled).toBe(true))
    expect(noticeText()).toBe('캐릭터 2명이 갱신됐어요.')
    expect(main().querySelector('tbody [aria-label="완료"]')).not.toBeNull()
    expect(checks).toEqual(['31/1', '31/1'])
    expect(posts).toEqual([['31', '1', { accountId: '1' }]])
    await act(() => vi.advanceTimersByTimeAsync(1500))
    expect(noticeText()).toBe('캐릭터 2명이 갱신됐어요.')
    await act(() => vi.advanceTimersByTimeAsync(2000))
    expect(noticeText()).toBe('')
  } finally {
    vi.useRealTimers()
  }
})

it('갱신 요청 중에 다른 모험단을 열면 그 모험단의 버튼과 조회에 영향을 주지 않는다', async () => {
  const second = { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
  const accepted = Promise.withResolvers<Response>()
  const requests: string[] = []
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure, second] })),
    http.get(`${adventurePath}/:adventureId/characters`, () =>
      HttpResponse.json({ adventureName: '모험단', characters: roster })
    ),
    http.get(`${adventurePath}/:adventureId/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
    http.post(`${adventurePath}/:adventureId/refresh`, ({ params }) => {
      requests.push(`POST ${params.adventureId}`)

      return accepted.promise
    }),
    http.get(`${adventurePath}/:adventureId/refresh`, ({ params }) => {
      requests.push(`GET ${params.adventureId}`)

      return HttpResponse.json({ pending: false })
    })
  )

  await open('/adventures?adventureId=%2231%22')
  await clickText('main header button', '갱신')
  await shown('받는 중')
  await clickText('[role="tab"]', '모험단2')
  await vi.waitFor(() =>
    expect(main().querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim()).toBe(
      '모험단2'
    )
  )
  expect(refreshButton()?.disabled).toBe(false)
  expect(noticeText()).toBe('')
  await clickText('[role="tab"]', '모험단1')
  await shown('받는 중')
  accepted.resolve(HttpResponse.json({ accepted: true }))
  await vi.waitFor(() => expect(refreshButton()?.disabled).toBe(true))
  expect(requests).toEqual(['POST 31', 'GET 31'])
})

it('전체 보기에서는 갱신한 모험단이 모두 완료되면 캐릭터 수를 합쳐 한 번 표시한다', async () => {
  const second = { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
  const secondStatus = Promise.withResolvers<Response>()
  const renamed = { ...firstCharacter, characterName: '첫모험단새이름' }
  const secondCharacters = storyAdventureWeekly.characters.slice(1, 3).map((character) => ({
    ...character,
    adventureName: second.adventureName,
    visible: true,
    weekly: true
  }))
  let firstCharacters = [firstCharacter]
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure, second] })),
    http.get(`${adventurePath}/:adventureId/characters`, ({ params }) =>
      HttpResponse.json({
        adventureName: '모험단',
        characters: params.adventureId === '31' ? firstCharacters : secondCharacters
      })
    ),
    http.get(`${adventurePath}/:adventureId/weekly`, ({ params }) =>
      HttpResponse.json({
        ...storyAdventureWeekly,
        characters: params.adventureId === '31' ? firstCharacters : secondCharacters
      })
    ),
    http.post(`${adventurePath}/:adventureId/refresh`, () => HttpResponse.json({ accepted: true })),
    http.get(`${adventurePath}/:adventureId/refresh`, ({ params }) => {
      if (params.adventureId === '32') {
        return secondStatus.promise
      }

      firstCharacters = [renamed]

      return HttpResponse.json({ pending: false })
    })
  )

  await open('/adventures?adventureId=all')
  await shown(firstCharacter.characterName)
  await clickText('main header button', '갱신')
  await shown(renamed.characterName)
  expect(refreshButton('받는 중')?.disabled).toBe(true)
  expect(noticeText()).toBe('')
  secondStatus.resolve(HttpResponse.json({ pending: false }))
  await vi.waitFor(() => expect(noticeText()).toBe('캐릭터 3명이 갱신됐어요.'))
})

it.each(['통합 목록', '모험단별 그룹'])(
  '%s에서 재인증 대상은 빼고 전체를 갱신하며 실패한 요청과 상태 조회만 재시도한다',
  async (view) => {
    const adventures = ['31', '32', '33', '34'].map((adventureId, index) => ({
      ...initialAdventure,
      adventureId,
      adventureName: `모험단${index + 1}`,
      needsVerification: adventureId === '34'
    }))
    const characters = storyAdventureWeekly.characters.map((character) => ({
      ...character,
      visible: true,
      weekly: true
    }))
    const charactersByAdventure = new Map([
      ['32', characters.slice(0, 2)],
      ['33', characters.slice(2, 5)]
    ])
    const posts: string[] = []
    const checks: string[] = []
    let retry = false
    server.use(
      http.get(adventurePath, () => HttpResponse.json({ adventures })),
      http.get(`${adventurePath}/:adventureId/characters`, ({ params }) =>
        HttpResponse.json({
          adventureName: '모험단',
          characters: charactersByAdventure.get(String(params.adventureId)) ?? []
        })
      ),
      http.get(`${adventurePath}/:adventureId/weekly`, ({ params }) =>
        HttpResponse.json({
          ...storyAdventureWeekly,
          characters: charactersByAdventure.get(String(params.adventureId)) ?? []
        })
      ),
      http.post(`${adventurePath}/:adventureId/refresh`, ({ params }) => {
        posts.push(String(params.adventureId))

        if (!retry && params.adventureId === '32') {
          return fail(500)
        }

        return HttpResponse.json({ accepted: true })
      }),
      http.get(`${adventurePath}/:adventureId/refresh`, ({ params }) => {
        checks.push(String(params.adventureId))

        if (!retry && params.adventureId === '33') {
          return fail(500)
        }

        return HttpResponse.json({ pending: false })
      })
    )

    await open('/adventures?adventureId=all')
    await clickText('main button', view)
    await clickText('main header button', '갱신')
    await shown('갱신 다시 시도')
    expect(noticeText()).toBe('')
    expect(posts.toSorted()).toEqual(['31', '32', '33'])
    expect(checks.toSorted()).toEqual(['31', '33'])
    await clickText('[role="tab"]', '모험단1')
    await shown('모험단1에 캐릭터가 없습니다.')
    expect(main().querySelector('section[aria-label="주간 현황"]')).not.toBeNull()
    expect(main().textContent).not.toContain('주간 현황')
    await shown('수정')
    expect(refreshButton()?.disabled).toBe(true)
    await clickText('[role="tab"]', '모험단3')
    await shown('상태 다시 확인')
    await clickText('[role="tab"]', '모험단4')
    await shown('재인증')
    expect(main().textContent).not.toContain('갱신')
    await clickText('[role="tab"]', '전체 보기')
    retry = true
    await clickText('main header button', '갱신 다시 시도')
    await vi.waitFor(() => expect(refreshButton()?.disabled).toBe(true))
    expect(noticeText()).toBe('캐릭터 5명이 갱신됐어요.')
    expect(posts.toSorted()).toEqual(['31', '32', '32', '33'])
    expect(checks.toSorted()).toEqual(['31', '32', '33', '33'])
  }
)

it.each([
  ['POST', '갱신 다시 시도', ['POST 31', 'POST 31', 'GET 31']],
  ['GET', '상태 다시 확인', ['POST 31', 'GET 31', 'GET 31']]
] as const)(
  '개별 갱신의 %s 실패를 전체 보기에서 재시도해도 다른 모험단은 갱신하지 않는다',
  async (method, label, expected) => {
    const second = { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
    const requests: string[] = []
    let retry = false
    server.use(
      http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure, second] })),
      http.get(`${adventurePath}/:adventureId/characters`, () =>
        HttpResponse.json({ adventureName: '모험단', characters: [] })
      ),
      http.get(`${adventurePath}/:adventureId/weekly`, () =>
        HttpResponse.json(storyAdventureWeekly)
      ),
      http.post(`${adventurePath}/:adventureId/refresh`, ({ params }) => {
        requests.push(`POST ${params.adventureId}`)

        if (!retry && method === 'POST') {
          return fail(500)
        }

        return HttpResponse.json({ accepted: true })
      }),
      http.get(`${adventurePath}/:adventureId/refresh`, ({ params }) => {
        requests.push(`GET ${params.adventureId}`)

        if (!retry && method === 'GET') {
          return fail(500)
        }

        return HttpResponse.json({ pending: false })
      })
    )

    await open('/adventures?adventureId=%2231%22')
    await clickText('main header button', '갱신')
    await shown(label)
    await clickText('[role="tab"]', '전체 보기')
    await shown('모험단2에 캐릭터가 없습니다.')
    retry = true
    await clickText('main header button', label)
    await vi.waitFor(() => expect(refreshButton()).toBeDefined())
    expect(requests).toEqual(expected)
    await clickText('main header button', '갱신')
    await vi.waitFor(() => expect(refreshButton()?.disabled).toBe(true))
    expect(requests).toEqual([...expected, 'POST 32', 'GET 32'])
  }
)

it.each([
  ['characters', '캐릭터를 조회하지 못했습니다.'],
  ['weekly', '주간 현황을 조회하지 못했습니다.']
] as const)(
  '동기화 후 %s 조회에 실패하면 갱신을 다시 요청하지 않고 표를 복구한다',
  async (path, message) => {
    const post = vi.fn(() => HttpResponse.json({ accepted: true }))
    const clear = { kind: 'legion', name: '아포칼립스' }
    let synced = false
    let retry = false
    server.use(
      http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] })),
      http.post(`${adventurePath}/31/refresh`, post),
      http.get(`${adventurePath}/31/refresh`, () => {
        synced = true

        return HttpResponse.json({ pending: false })
      }),
      http.get(`${adventurePath}/31/characters`, () => {
        if (synced && !retry && path === 'characters') {
          return fail(500)
        }

        const characters = synced
          ? [{ ...firstCharacter, characterName: '새이름' }]
          : [firstCharacter]

        return HttpResponse.json({ adventureName: '모험단1', characters })
      }),
      http.get(`${adventurePath}/31/weekly`, () => {
        if (synced && !retry && path === 'weekly') {
          return fail(500)
        }

        return HttpResponse.json({
          adventureName: '모험단1',
          clearNames: [clear],
          characters: [{ ...firstCharacter, weeklyClears: synced ? [clear] : [] }]
        })
      })
    )

    await open('/adventures')
    await vi.waitFor(() =>
      expect(main().querySelector('tbody [aria-label="미완료"]')).not.toBeNull()
    )
    await clickText('main header button', '갱신')
    await shown(message)
    expect(noticeText()).toBe('')
    retry = true
    await clickText('main header button', '상태 다시 확인')
    await vi.waitFor(() => expect(refreshButton()?.disabled).toBe(true))
    expect(noticeText()).toBe('캐릭터 1명이 갱신됐어요.')
    expect(main().textContent).not.toContain(message)
    expect(main().textContent).toContain('새이름')
    expect(main().querySelector('tbody [aria-label="완료"]')).not.toBeNull()
    expect(post).toHaveBeenCalledTimes(1)
  }
)

it('갱신 상태 조회에서 재인증을 요구하면 해당 모험단의 주간 현황과 갱신 버튼을 내린다', async () => {
  let needsVerification = false
  server.use(
    http.get(adventurePath, () =>
      HttpResponse.json({ adventures: [{ ...initialAdventure, needsVerification }] })
    ),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({ adventureName: '모험단1', characters: roster })
    ),
    http.get(`${adventurePath}/31/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
    http.post(`${adventurePath}/31/refresh`, () => HttpResponse.json({ accepted: true })),
    http.get(`${adventurePath}/31/refresh`, () => {
      needsVerification = true

      return HttpResponse.json(
        { error: { code: 'ADVENTURE_REVERIFICATION_REQUIRED' } },
        { status: 409 }
      )
    })
  )

  await open('/adventures')
  await shown(firstCharacter.characterName)
  await clickText('main header button', '갱신')
  await shown('재인증')
  expect(noticeText()).toBe('')
  expect(main().textContent).not.toContain(firstCharacter.characterName)
  expect(main().textContent).not.toContain('갱신')
  expect(main().textContent).not.toContain('상태 다시 확인')
})

it('주간 현황에서 연속으로 저장하면 마지막 알림만 잠시 표시한다', async () => {
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({ adventureName: '모험단1', characters: roster })
    ),
    http.get(`${adventurePath}/31/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
    http.post(`${adventurePath}/31/characters`, () => new HttpResponse(null, { status: 204 }))
  )

  await open('/adventures')
  await shown(firstCharacter.characterName)
  expectRosterToolbar()
  expect(main().querySelector('table [aria-label="전체 선택"]')).toBeNull()
  await click('main [aria-label="상태 일괄 변경"]')
  expect(main().querySelector('table [aria-label="전체 선택"]')).not.toBeNull()

  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

  try {
    await click(`main button[aria-label="${firstCharacter.characterName} 숨기기"]`)
    await clickText('main button', '저장')
    await shown('캐릭터 상태를 저장했습니다.')
    await act(() => vi.advanceTimersByTimeAsync(2000))
    await click(`main button[aria-label="${excludedCharacter.characterName} 제거하기"]`)
    await clickText('main button', '저장')
    await vi.waitFor(() =>
      expect(main().querySelector('[role="status"]')?.textContent).toBe(
        '캐릭터 상태를 저장했습니다.'
      )
    )
    await act(() => vi.advanceTimersByTimeAsync(1500))
    expect(main().querySelector('[role="status"]')?.textContent).toBe('캐릭터 상태를 저장했습니다.')
    await act(() => vi.advanceTimersByTimeAsync(2000))
    expect(main().textContent).not.toContain('저장했습니다.')
  } finally {
    vi.useRealTimers()
  }
})

const firstTarget = { serverId: firstCharacter.serverId, characterId: firstCharacter.characterId }
const secondTarget = {
  serverId: excludedCharacter.serverId,
  characterId: excludedCharacter.characterId
}

function manageVisibility(secondResponse?: Promise<Response>) {
  let characters = roster.map((row) => {
    const visibility = row.visible ? 'public' : 'removed'

    return { ...row, visibility }
  })

  const changes: unknown[] = []

  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({ adventureName: '모험단1', characters })
    ),
    http.get(`${adventurePath}/31/weekly`, () =>
      HttpResponse.json({ ...storyAdventureWeekly, characters: [firstCharacter] })
    ),
    http.post(`${adventurePath}/31/characters`, async ({ request }) => {
      const body = (await request.json()) as {
        accountId: string
        targets: { serverId: string; characterId: string }[]
        visibility: string
      }

      changes.push(body)

      if (changes.length === 2 && secondResponse) {
        return secondResponse
      }

      const { targets, visibility } = body
      characters = characters.map((row) => {
        if (
          targets.some(
            (target) => target.serverId === row.serverId && target.characterId === row.characterId
          )
        ) {
          const visible = visibility === 'public'

          return { ...row, visibility, visible }
        }

        return row
      })

      return new HttpResponse(null, { status: 204 })
    })
  )

  return changes
}

function visibilitySaveButton() {
  return [...main().querySelectorAll('button')].find((button) => button.textContent === '저장')
}

async function chooseVisibility(name: string, label: string): Promise<void> {
  await clickText(`main [aria-label="${name} 공개 상태"] button`, label)
}

function mobileViewport(): void {
  const matchMedia = window.matchMedia.bind(window)
  vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
    Object.assign(matchMedia(query), {
      matches: ['(width < 768px)', '(pointer: coarse)'].includes(query)
    })
  )
}

it('주간 현황에서 상태를 바꾸면 저장 버튼이 나타나고 취소하면 사라진다', async () => {
  manageVisibility()
  await open('/adventures')
  await shown(firstCharacter.characterName)
  expect(visibilitySaveButton()).toBeUndefined()
  await click(`main button[aria-label="${firstCharacter.characterName} 숨기기"]`)
  expect(visibilitySaveButton()?.disabled).toBe(false)
  await clickText('main button', '취소')
  expect(visibilitySaveButton()).toBeUndefined()
})

it('첫 상태 저장에서 명단이 바뀌면 떠난 캐릭터를 빼고 남은 초안만 다시 저장한다', async () => {
  const changes: unknown[] = []
  const saved = { ...firstCharacter, visible: false, visibility: 'removed' }
  let characters = roster

  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({ adventureName: initialAdventure.adventureName, characters })
    ),
    http.get(`${adventurePath}/31/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
    http.post(`${adventurePath}/31/characters`, async ({ request }) => {
      changes.push(await request.json())

      if (changes.length === 1) {
        characters = [firstCharacter]

        return HttpResponse.json(
          {
            error: {
              code: 'INVALID_ADVENTURE_SELECTION',
              message: '모험단과 캐릭터 목록을 다시 확인해 주세요.'
            }
          },
          { status: 400 }
        )
      }

      characters = [saved]

      return new HttpResponse(null, { status: 204 })
    })
  )

  await open('/adventures')
  await click('main [aria-label="상태 일괄 변경"]')
  await click('main [aria-label="전체 선택"]')
  await clickText('main button', '제거')
  await shown('2명 변경됨')
  await clickText('main button', '저장')
  await shown('모험단과 캐릭터 목록을 다시 확인해 주세요.')
  await shown('1명 변경됨')
  expect(main().textContent).not.toContain(excludedCharacter.characterName)
  expect(
    main().querySelector(`button[aria-label="${firstCharacter.characterName} 공개하기"]`)
      ?.textContent
  ).toBe('제거')
  expect(changes).toEqual([
    { accountId: '1', targets: [firstTarget, secondTarget], visibility: 'removed' }
  ])
  await clickText('main button', '저장')
  await shown('캐릭터 상태를 저장했습니다.')
  expect(changes[1]).toEqual({ accountId: '1', targets: [firstTarget], visibility: 'removed' })
  expect(visibilitySaveButton()).toBeUndefined()
})

it('제거된 행도 표시하고 공개, 숨김, 제거를 순환하다가 취소하면 저장 전 상태로 돌아간다', async () => {
  const changes = manageVisibility()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  const first = firstCharacter.characterName
  const second = excludedCharacter.characterName

  await open('/adventures')
  await shown(excludedCharacter.characterName)
  expect(main().querySelector('[role="tablist"]')).toBeNull()
  expect(main().textContent).not.toContain('1 / 10')
  expect(main().querySelector('h2')?.textContent).toBe('모험단1')
  expect(main().textContent).not.toContain('제거됨 표시')
  expect(main().querySelector('a[href^="/adventures/owned/"]')).toBeNull()
  expect(main().querySelector('[aria-label="캐릭터 정렬"]')).toBeNull()
  expect(main().querySelector(`button[aria-label="${second} 공개하기"]`)?.textContent).toBe('제거')
  await click(`main button[aria-label="${first} 숨기기"]`)
  await shown('1명 변경됨')
  expect(main().querySelector(`button[aria-label="${first} 제거하기"]`)?.textContent).toBe('숨김')
  await click(`main button[aria-label="${first} 제거하기"]`)
  expect(main().querySelectorAll('tbody [data-visibility="removed"]')).toHaveLength(2)
  await click(`main button[aria-label="${first} 공개하기"]`)
  expect(main().textContent).not.toContain('명 변경됨')
  await click(`main button[aria-label="${second} 공개하기"]`)
  await clickText('main button', '수정')
  await vi.waitFor(() => expect(confirm).toHaveBeenCalledTimes(1))
  expect(main().textContent).not.toContain('캐릭터 관리')
  await clickText('main button', '취소')
  expect(main().querySelector(`button[aria-label="${second} 공개하기"]`)?.textContent).toBe('제거')
  expect(changes).toEqual([])
})

it('설정에서 제거한 캐릭터를 복구하고 선택한 두 명을 숨김으로 한 번에 저장한다', async () => {
  const changes = manageVisibility()
  await open('/adventures')
  await clickText('main button', '수정')
  await shown('새 캐릭터 기본 공개')
  expect(main().querySelector('h1')?.textContent).toBe('모험단1설정')
  expect(main().querySelector('header, [role="tablist"]')).toBeNull()
  expect(main().querySelector('.roster-visibility-actions button:disabled')?.textContent).toBe(
    '변경 저장'
  )
  expect(main().textContent).not.toContain('숙제 포함')
  expect(main().textContent).not.toContain('숙제 제외')
  expect(main().textContent).not.toContain('갱신')
  await chooseVisibility(excludedCharacter.characterName, '공개')
  await shown('1건 변경됨')
  await clickText('main button', '취소')
  await chooseVisibility(excludedCharacter.characterName, '공개')
  expect(changes).toEqual([])
  await clickText('main button', '변경 저장')
  await shown('캐릭터 상태를 저장했습니다.')
  expect(main().textContent).not.toContain('건 변경됨')
  await click(`main [aria-label="${firstCharacter.characterName} 선택"]`)
  await click(`main [aria-label="${excludedCharacter.characterName} 선택"]`)
  await shown('2명 선택')
  await clickText('main button', '숨김')
  await shown('2건 변경됨')
  expect(changes).toEqual([{ accountId: '1', targets: [secondTarget], visibility: 'public' }])
  await clickText('main button', '변경 저장')
  await vi.waitFor(() => expect(main().textContent).not.toContain('건 변경됨'))
  expect(changes).toEqual([
    { accountId: '1', targets: [secondTarget], visibility: 'public' },
    { accountId: '1', targets: [firstTarget, secondTarget], visibility: 'hidden' }
  ])
  expect(main().querySelectorAll('tbody [data-visibility="hidden"]')).toHaveLength(2)
})

it.each([
  [adventurePath, 500, '요청을 처리하지 못했습니다.'],
  [adventurePath, 429, '요청을 처리하지 못했습니다.'],
  [`${adventurePath}/31/characters`, 500, '모험단1 캐릭터를 조회하지 못했습니다.']
] as const)(
  '%s 재조회가 %i로 실패하면 상태 초안과 이탈 경고를 유지하고 재조회 후 저장한다',
  async (path, status, message) => {
    const changes = manageVisibility()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)

    await open('/adventures')
    await click(`main button[aria-label="${firstCharacter.characterName} 숨기기"]`)
    server.use(http.get(path, () => fail(status), { once: true }))
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    await act(async () => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })))
    await shown(message)
    expect(main().textContent).toContain('1명 변경됨')
    expect(visibilitySaveButton()?.disabled).toBe(true)
    await clickText('main button', '수정')
    await vi.waitFor(() => expect(confirm).toHaveBeenCalledTimes(1))
    await act(async () => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })))
    await shown(firstCharacter.characterName)
    await clickText('main button', '저장')
    await shown('캐릭터 상태를 저장했습니다.')
    expect(changes).toEqual([{ accountId: '1', targets: [firstTarget], visibility: 'hidden' }])
  }
)

it('저장 중 모험단 연동이 끊겨도 남은 모험단의 상태 초안을 유지한다', async () => {
  const second = { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
  let adventures = [initialAdventure, second]
  const changes: unknown[] = []

  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({ adventureName: '모험단1', characters: [firstCharacter] })
    ),
    http.get(`${adventurePath}/32/characters`, () =>
      HttpResponse.json({ adventureName: '모험단2', characters: [excludedCharacter] })
    ),
    http.get(`${adventurePath}/:adventureId/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
    http.post(`${adventurePath}/31/characters`, () => {
      adventures = [second]

      return HttpResponse.json({ error: { code: 'OWNED_ADVENTURE_NOT_FOUND' } }, { status: 404 })
    }),
    http.post(`${adventurePath}/32/characters`, async ({ request }) => {
      changes.push(await request.json())

      return new HttpResponse(null, { status: 204 })
    })
  )

  await open('/adventures?adventureId=all')
  await click(`main button[aria-label="${firstCharacter.characterName} 숨기기"]`)
  await click(`main button[aria-label="${excludedCharacter.characterName} 제거하기"]`)
  await shown('2명 변경됨')
  await clickText('main button', '저장')
  await shown('1명 변경됨')
  expect(main().querySelector('h2')?.textContent).toBe('모험단2')
  expect(changes).toEqual([])
  await clickText('main button', '저장')
  await shown('캐릭터 상태를 저장했습니다.')
  expect(changes).toEqual([{ accountId: '1', targets: [secondTarget], visibility: 'removed' }])
})

it('한 모험단에서 501명을 선택하면 상태 저장 요청을 500명 이하로 나눠 누락 없이 보낸다', async () => {
  const characters = Array.from({ length: 501 }, (_, index) => ({
    ...firstCharacter,
    characterId: `character-${index}`,
    characterName: `캐릭터${index}`
  }))
  const batches: string[][] = []

  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({ adventureName: '모험단1', characters })
    ),
    http.get(`${adventurePath}/31/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
    http.post(`${adventurePath}/31/characters`, async ({ request }) => {
      const { targets, visibility } = (await request.json()) as {
        targets: { characterId: string }[]
        visibility: string
      }

      if (targets.length > 500 || visibility !== 'removed') {
        return fail(400)
      }

      batches.push(targets.map((target) => target.characterId))

      return new HttpResponse(null, { status: 204 })
    })
  )

  await open('/adventures')
  await click('main [aria-label="상태 일괄 변경"]')
  await click('main [aria-label="전체 선택"]')
  await clickText('main button', '제거')
  await shown('501명 변경됨')
  expect(batches).toEqual([])
  await clickText('main button', '저장')
  await shown('캐릭터 상태를 저장했습니다.')
  expect(batches).toHaveLength(2)
  expect(batches.flat().toSorted()).toEqual(characters.map((row) => row.characterId).toSorted())
})

it('상태별 저장 중 중복 요청을 막고 실패하면 저장되지 않은 변경만 다시 보낸다', async () => {
  const pending = Promise.withResolvers<Response>()
  const changes = manageVisibility(pending.promise)

  await open('/adventures')
  await click(`main button[aria-label="${firstCharacter.characterName} 숨기기"]`)
  await click(`main button[aria-label="${excludedCharacter.characterName} 공개하기"]`)
  await shown('2명 변경됨')
  await clickText('main button', '저장')
  await vi.waitFor(() => expect(changes).toHaveLength(2))
  const save = visibilitySaveButton()!

  expect(save.disabled).toBe(true)
  await act(async () => save.click())
  pending.resolve(fail(502))
  await shown('요청을 처리하지 못했습니다.')
  await shown('1명 변경됨')
  expect(changes).toHaveLength(2)
  expect(changes).toEqual(
    expect.arrayContaining([
      { accountId: '1', targets: [firstTarget], visibility: 'hidden' },
      { accountId: '1', targets: [secondTarget], visibility: 'public' }
    ])
  )
  await clickText('main button', '저장')
  await shown('캐릭터 상태를 저장했습니다.')
  expect(changes).toHaveLength(3)
  expect(changes[2]).toEqual(changes[1])
})

it.each([
  ['OWNED_ADVENTURE_NOT_FOUND', 404],
  ['ADVENTURE_REVERIFICATION_REQUIRED', 409]
] as const)(
  '관리 권한 재조회가 %s이면 기존 캐릭터를 지우고 최신 연동 목록을 사용한다',
  async (code, status) => {
    const second = { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
    let denied = false
    let listReads = 0
    let changed = false
    server.use(
      http.get(adventurePath, () => {
        listReads++
        const first = { ...initialAdventure, needsVerification: changed && status === 409 }
        const adventures = changed && status === 404 ? [second] : [first, second]

        return HttpResponse.json({ adventures })
      }),
      http.get(`${adventurePath}/:adventureId/characters`, ({ params }) => {
        if (params.adventureId === '32') {
          return HttpResponse.json({ adventureName: '모험단2', characters: [] })
        }

        if (denied) {
          changed = true

          return HttpResponse.json({ error: { code } }, { status })
        }

        return HttpResponse.json({ adventureName: '모험단1', characters: roster })
      }),
      http.get(`${adventurePath}/:adventureId/weekly`, () =>
        HttpResponse.json(storyAdventureWeekly)
      )
    )

    await open('/adventures?adventureId=%2231%22')
    await shown(firstCharacter.characterName)
    denied = true
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    await act(async () => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })))
    await vi.waitFor(() => expect(changed).toBe(true))
    await vi.waitFor(() => expect(main().querySelector('tbody')).toBeNull())
    expect(listReads).toBeGreaterThan(1)
    if (status === 404) {
      expect(main().querySelector('[role="tablist"]')).toBeNull()
      expect(main().querySelector('h2')?.textContent).toBe('모험단2')
      expect(
        JSON.parse(localStorage.getItem('dfragon:adventures:preferences:1') ?? '{}')
      ).toMatchObject({ adventureId: '32' })
    } else {
      expect(
        main().querySelector('a[href^="/account/adventure-verification?"]')?.textContent?.trim()
      ).toBe('재인증')
    }
  }
)

it('이미 연동한 실제 이름은 발급을 막고 같은 계정의 별명으로 입력을 바꾸면 발급할 수 있다', async () => {
  const requests: unknown[] = []
  const alias = '계정 별명'
  server.use(
    http.get(adventurePath, () =>
      HttpResponse.json({ adventures: [{ ...initialAdventure, alias }] })
    ),
    http.post(`${API_BASE_URL}/account/adventure-verifications`, async ({ request }) => {
      requests.push(await request.json())

      return HttpResponse.json({
        challenge: {
          id: '6c0910e9-37c8-4399-b5a3-35bb0a6223e7',
          serverId: 'cain',
          characterId: 'story-character-1',
          characterName: '캐릭터1',
          jobName: '眞 웨펀마스터',
          fame: 136_647,
          slotId: 'WAIST',
          itemId: '20c367fa5eaccbaa7b9fe372d4b94170',
          expiresAt: new Date(Date.now() + 90_000).toISOString(),
          remainingAttempts: 10,
          nextAttemptAt: null
        }
      })
    })
  )

  await open('/account/adventure-verification')
  await shown('1 / 10')
  const form = main().querySelector('form')!
  const input = form.querySelector('input')!
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!

  async function enterName(name: string): Promise<void> {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, name)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }

  await enterName(` ${initialAdventure.adventureName} `)
  expect(main().querySelector('[role="alert"]')?.textContent).toBe('이미 연동한 모험단입니다.')
  expect(submit.disabled).toBe(true)
  await act(async () => form.requestSubmit())
  expect(requests).toEqual([])

  await enterName(alias)
  expect(main().querySelector('[role="alert"]')).toBeNull()
  expect(submit.disabled).toBe(false)
  await act(async () => form.requestSubmit())
  await shown('캐릭터1')
  expect(requests).toEqual([{ accountId: '1', adventureName: alias }])
})

it('정상 연동된 모험단의 ID로 재인증 주소를 열어도 발급을 막는다', async () => {
  const issue = vi.fn(() => fail(500))
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] })),
    http.post(`${API_BASE_URL}/account/adventure-verifications`, issue)
  )

  await open('/account/adventure-verification?adventureId=%2231%22')
  await shown('이미 연동한 모험단입니다.')
  const form = main().querySelector('form')!
  expect(form.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true)
  await act(async () => form.requestSubmit())
  expect(issue).not.toHaveBeenCalled()
})

it('10개를 연동한 계정의 재인증은 모험단 이름 대신 선택한 소유 모험단 ID를 보낸다', async () => {
  const requests: unknown[] = []
  server.use(
    http.get(adventurePath, () =>
      HttpResponse.json({
        adventures: Array.from({ length: 10 }, (_, index) => ({
          ...initialAdventure,
          adventureId: String(31 + index),
          adventureName: `모험단${index + 1}`,
          needsVerification: index === 0
        }))
      })
    ),
    http.post(`${API_BASE_URL}/account/adventure-verifications`, async ({ request }) => {
      requests.push(await request.json())

      return HttpResponse.json({
        challenge: {
          id: '6c0910e9-37c8-4399-b5a3-35bb0a6223e7',
          serverId: 'cain',
          characterId: 'story-character-1',
          characterName: '캐릭터1',
          jobName: '眞 웨펀마스터',
          fame: 136_647,
          slotId: 'WAIST',
          itemId: '20c367fa5eaccbaa7b9fe372d4b94170',
          expiresAt: new Date(Date.now() + 90_000).toISOString(),
          remainingAttempts: 10,
          nextAttemptAt: null
        }
      })
    })
  )

  await open('/account/adventure-verification?adventureId=%2231%22')
  await shown('모험단1')
  await clickText('main button', '인증 시작')
  await shown('캐릭터1')
  expect(requests).toEqual([{ accountId: '1', adventureId: '31' }])
})

it('소유 모험단 상세의 활동, 장비, 타임라인과 갱신은 소유자 ID 경로를 사용한다', async () => {
  const scoped: string[] = []
  const refresh: unknown[] = []
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] })),
    http.get(`${adventurePath}/31/:section`, ({ params, request }) => {
      const section = String(params.section)
      scoped.push(`${section}/${request.headers.get(accessHeader)}`)
      switch (section) {
        case 'activity':
          return HttpResponse.json(storyAdventureActivity())
        case 'weekly':
          return HttpResponse.json(storyAdventureWeekly)
        case 'equipment':
          return HttpResponse.json(storyAdventureEquipment(null, null))
        case 'timeline':
          return HttpResponse.json(storyAdventureTimeline(null))
        case 'refresh':
          return HttpResponse.json({ pending: false })
        default:
          return fail(404)
      }
    }),
    http.get(`${adventurePath}/31/activity/seasons/:season/days`, ({ request, params }) => {
      scoped.push(`days/${request.headers.get(accessHeader)}`)

      return HttpResponse.json(storyAdventureSeasonDays(Number(params.season)))
    }),
    http.post(`${adventurePath}/31/refresh`, async ({ request }) => {
      refresh.push(await request.json())

      return HttpResponse.json({ accepted: true })
    })
  )

  await open('/adventures/owned/31')
  await vi.waitFor(() => expect(scoped).toContain('activity/1'))
  await vi.waitFor(() => expect(scoped).toContain('weekly/1'))
  await vi.waitFor(() => expect(scoped).toContain('days/1'))
  await clickText('main button', '갱신')
  await vi.waitFor(() => expect(refresh).toEqual([{ accountId: '1' }]))
  await vi.waitFor(() => expect(scoped).toContain('refresh/1'))
  await vi.waitFor(() => expect(refreshButton('갱신', 'button')?.disabled).toBe(true))
  expect(main().textContent).not.toContain('갱신됐어요.')

  await clickText('main nav a', '장비')
  await vi.waitFor(() => expect(scoped).toContain('equipment/1'))
  await clickText('main nav a', '타임라인')
  await vi.waitFor(() => expect(scoped).toContain('timeline/1'))
  expect(window.location.pathname).toBe('/adventures/owned/31/timeline')
})

it.each([true, false])(
  '모험단 상세는 재인증 대상이면 해당 모험단 인증 화면으로 바로 이동한다 (목록에서 확인 %s)',
  async (needsVerification) => {
    server.use(
      http.get(adventurePath, () =>
        HttpResponse.json({ adventures: [{ ...initialAdventure, needsVerification: true }] })
      ),
      http.get(`${adventurePath}/31/characters`, () =>
        HttpResponse.json({ adventureName: '모험단1', characters: roster })
      ),
      http.get(`${adventurePath}/31/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
      http.get(`${adventurePath}/31/activity`, () =>
        HttpResponse.json({ error: { code: 'ADVENTURE_REVERIFICATION_REQUIRED' } }, { status: 409 })
      )
    )

    if (!needsVerification) {
      server.use(
        http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] }), {
          once: true
        })
      )
    }

    const historyLength = window.history.length
    await open('/adventures/owned/31')
    await vi.waitFor(() => {
      expect(window.location.pathname).toBe('/account/adventure-verification')
      expect(main().querySelector('form strong')?.textContent).toBe('모험단1')
    })
    expect(window.history.length).toBe(historyLength)
  }
)

it('관리 권한이 없는 모험단 상세는 내 모험단 링크를 보여준다', async () => {
  server.use(http.get(adventurePath, () => HttpResponse.json({ adventures: [] })))

  await open('/adventures/owned/31')
  await shown('관리 권한이 있는 모험단을 찾지 못했습니다.')
  expect(main().querySelector('a[href^="/adventures?"]')?.textContent?.trim()).toBe('내 모험단')
  expect(window.location.pathname).toBe('/adventures/owned/31')
})

it('새 캐릭터 공개 기본값과 드래그로 바꾼 모험단 순서를 저장하고 다시 열면 복원한다', async () => {
  let adventures = [
    { ...initialAdventure, alias: '본계정' },
    { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
  ]
  const settings: unknown[] = []
  const orders: unknown[] = []
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures })),
    http.get(`${adventurePath}/:adventureId/characters`, () =>
      HttpResponse.json({
        adventureName: '모험단',
        characters: roster
      })
    ),
    http.get(`${adventurePath}/:adventureId/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
    http.post(`${adventurePath}/31/settings`, async ({ request }) => {
      const body = (await request.json()) as { accountId: string; defaultVisible: boolean }
      settings.push(body)
      adventures = adventures.map((adventure) =>
        adventure.adventureId === '31'
          ? { ...adventure, defaultVisible: body.defaultVisible }
          : adventure
      )

      return new HttpResponse(null, { status: 204 })
    }),
    http.post(`${adventurePath}/order`, async ({ request }) => {
      const body = (await request.json()) as { accountId: string; adventureIds: string[] }
      orders.push(body)
      adventures = body.adventureIds.map(
        (adventureId) => adventures.find((adventure) => adventure.adventureId === adventureId)!
      )

      return new HttpResponse(null, { status: 204 })
    })
  )

  const settingsPath = '/adventures?adventureId=%2231%22&panel=settings'
  await open(settingsPath)
  await shown('새 캐릭터 기본 공개')
  await click('main label [role="switch"]')
  await vi.waitFor(() =>
    expect(main().querySelector('label [role="switch"]')?.getAttribute('aria-checked')).toBe(
      'false'
    )
  )

  await shown('비공개 처리되었습니다.')
  await click('main button[aria-label="모험단 탭 순서"][aria-expanded="false"]')
  const source = main().querySelector('button[aria-label="모험단2 순서 변경"]')!
  const target = main().querySelector('button[aria-label="모험단1 순서 변경"]')!
  const drag = new Event('dragstart', { bubbles: true })
  const drop = new Event('drop', { bubbles: true })
  let draggedId = ''
  const data = {
    setData: (_: string, id: string) => {
      draggedId = id
    },
    getData: () => draggedId
  }
  Object.defineProperty(drag, 'dataTransfer', { value: data })
  Object.defineProperty(drop, 'dataTransfer', { value: data })
  await act(async () => {
    source.dispatchEvent(drag)
    target.dispatchEvent(drop)
  })
  expect(orders).toEqual([])
  await clickText('main button', '변경 저장')
  await vi.waitFor(() => expect(orders).toEqual([{ accountId: '1', adventureIds: ['32', '31'] }]))
  expect(settings).toEqual([{ accountId: '1', defaultVisible: false }])

  await act(async () => root.unmount())
  localStorage.clear()
  root = createRoot(container)
  await open(settingsPath)
  await shown('새 캐릭터 기본 공개')
  expect(main().querySelector('[role="tablist"]')).toBeNull()
  await click('main button[aria-label="모험단 탭 순서"][aria-expanded="false"]')
  expect(
    [...main().querySelectorAll('ul[aria-label="모험단 순서"] li button[draggable]')].map(
      (button) => button.textContent?.trim()
    )
  ).toEqual(['모험단2', '모험단1'])
  expect(main().querySelector('label [role="switch"]')?.getAttribute('aria-checked')).toBe('false')
})

it('모험단 수정에서 캐릭터 순서를 저장하고 개별, 그룹과 통합 기본 순서에 반영한다', async () => {
  const high = { ...firstCharacter, fame: 130_000 }
  const low = { ...excludedCharacter, fame: 90_000 }
  const middle = {
    ...high,
    characterId: 'character-middle',
    characterName: '중간 캐릭터',
    fame: 110_000
  }
  const other = {
    ...high,
    characterId: 'character-other',
    characterName: '다른 모험단 캐릭터',
    fame: 120_000
  }
  const second = { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
  const settingsSave = Promise.withResolvers<void>()
  let defaultVisible = initialAdventure.defaultVisible
  let characters = [high, middle, low]
  let saved = false
  let rejected = true
  const saves: unknown[] = []
  server.use(
    http.get(adventurePath, () =>
      HttpResponse.json({ adventures: [{ ...initialAdventure, defaultVisible }, second] })
    ),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({
        adventureName: initialAdventure.adventureName,
        characters,
        ...(saved && { customOrder: true })
      })
    ),
    http.get(`${adventurePath}/32/characters`, () =>
      HttpResponse.json({ adventureName: second.adventureName, characters: [other] })
    ),
    http.get(`${adventurePath}/:adventureId/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
    http.post(`${adventurePath}/31/settings`, async ({ request }) => {
      const body = (await request.json()) as { defaultVisible: boolean }
      await settingsSave.promise
      defaultVisible = body.defaultVisible

      return new HttpResponse(null, { status: 204 })
    }),
    http.post(`${adventurePath}/31/characters/order`, async ({ request }) => {
      const body = (await request.json()) as {
        accountId: string
        characters: { serverId: string; characterId: string }[]
      }
      saves.push(body)
      if (rejected) {
        return fail(502)
      }
      characters = body.characters.map(
        ({ serverId, characterId }) =>
          characters.find((row) => row.serverId === serverId && row.characterId === characterId)!
      )
      saved = true

      return new HttpResponse(null, { status: 204 })
    }),
    http.get(`${API_BASE_URL}/public/adventures/31/characters`, () =>
      HttpResponse.json({
        adventureId: '31',
        adventureName: initialAdventure.adventureName,
        characters: [high]
      })
    )
  )

  function names(): (string | null)[] {
    return [...main().querySelectorAll('tbody tr a')].map((link) => link.textContent)
  }

  function expectNames(expected: { characterName: string }[]): void {
    expect(names()).toEqual(expected.map(({ characterName }) => characterName))
  }

  expect(localStorage.getItem('dfragon:adventures:preferences:1')).toBeNull()
  await open('/adventures?adventureId=%2231%22&panel=preview')
  await shown(high.characterName)
  expect(main().querySelector('section > dl')).toBeNull()
  expect(main().textContent).not.toContain('공개 미리보기')
  expect(main().textContent).not.toContain('주간 클리어')
  expectNames([high, middle, low])

  await clickText('main button', '수정')
  await shown('변경 저장')
  expectNames([high, middle, low])
  await click(`main button[aria-label="${low.characterName} 위로"]`)
  expectNames([high, low, middle])
  expect(saves).toEqual([])

  const handle = main().querySelector<HTMLButtonElement>(
    `button[aria-label="${middle.characterName} 순서 변경"]`
  )!
  const source = handle.closest('tr')!
  const target = main()
    .querySelector(`button[aria-label="${high.characterName} 순서 변경"]`)!
    .closest('tr')!

  await act(async () => {
    handle.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Home' }))
  })
  expectNames([middle, high, low])

  await act(async () => {
    handle.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'End' }))
  })
  expectNames([high, low, middle])

  let desktopPointer = true
  const matchMedia = window.matchMedia.bind(window)
  vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
    query === '(hover: hover) and (pointer: fine)'
      ? Object.assign(matchMedia(query), { matches: desktopPointer })
      : matchMedia(query)
  )
  const handleWidth = vi.spyOn(handle, 'offsetWidth', 'get').mockReturnValue(32)
  const body = source.closest('tbody')!
  vi.spyOn(body, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 40, 1000, 120))
  vi.spyOn(source, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 120, 1000, 40))

  const browserAPIs = [
    [document.body, 'setPointerCapture', () => {}],
    [document, 'elementFromPoint', () => target],
    [document, 'getAnimations', () => []],
    [Element.prototype, 'getAnimations', () => []],
    [
      Element.prototype,
      'animate',
      () => {
        const finished = Promise.resolve()

        return { finished }
      }
    ]
  ] as const

  for (const [object, property, value] of browserAPIs) {
    Object.defineProperty(object, property, { configurable: true, value })
  }
  onTestFinished(() => {
    for (const [object, property] of browserAPIs) {
      Reflect.deleteProperty(object, property)
    }
  })

  const rowCell = source.cells[1]!

  function pointer(type: string, pointerType: string, clientY: number): PointerEvent {
    return new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerType,
      isPrimary: true,
      pointerId: 1,
      clientX: 300,
      clientY
    })
  }

  async function expectCharacterDragBlocked(pickup: Element, pointerType = 'mouse'): Promise<void> {
    await act(async () => {
      pickup.dispatchEvent(pointer('pointerdown', pointerType, 130))
      expect(document.body.dispatchEvent(pointer('pointermove', pointerType, 60))).toBe(true)
      document.body.dispatchEvent(pointer('pointerup', pointerType, 60))
    })
  }

  async function startCharacterDrag(pickup: Element): Promise<void> {
    await act(async () => {
      pickup.dispatchEvent(pointer('pointerdown', 'mouse', 130))
      document.body.dispatchEvent(pointer('pointermove', 'mouse', 120))
    })
    await vi.waitFor(() => expect(body.querySelector('[data-dnd-dragging]')).toBe(source))
  }

  async function cancelCharacterDrag(pickup: Element): Promise<void> {
    await startCharacterDrag(pickup)
    await act(async () => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }))
    })
    await vi.waitFor(() => expect(body.querySelector('[data-dnd-dragging]')).toBeNull())
  }

  await expectCharacterDragBlocked(source.querySelector('a')!)
  await expectCharacterDragBlocked(
    source.querySelector(`button[aria-label="${middle.characterName} 위로"]`)!
  )
  await expectCharacterDragBlocked(rowCell, 'touch')
  desktopPointer = false
  await expectCharacterDragBlocked(rowCell)
  desktopPointer = true
  handleWidth.mockReturnValue(0)
  await expectCharacterDragBlocked(rowCell)
  expectNames([high, low, middle])

  handleWidth.mockReturnValue(32)
  await cancelCharacterDrag(handle)
  await cancelCharacterDrag(rowCell)
  expect(source.getAttribute('role')).toBeNull()
  expectNames([high, low, middle])

  await startCharacterDrag(rowCell)
  await click('main [role="switch"]')
  const selectAll = main().querySelector<HTMLElement>('[role="checkbox"][aria-label="전체 선택"]')!
  const selectRow = source.querySelector<HTMLElement>('[role="checkbox"]')!
  expect(selectAll.matches(':disabled')).toBe(true)
  expect(selectRow.matches(':disabled')).toBe(true)
  expect(handle.matches(':disabled')).toBe(true)
  await vi.waitFor(() => expect(body.querySelector('[data-dnd-dragging]')).toBeNull())
  await act(async () => {
    document.body.dispatchEvent(pointer('pointerup', 'mouse', 60))
    selectAll.click()
    selectRow.click()
    handle.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Home' }))
  })
  await expectCharacterDragBlocked(rowCell)
  expect(selectAll.getAttribute('aria-checked')).toBe('false')
  expect(selectRow.getAttribute('aria-checked')).toBe('false')
  expectNames([high, low, middle])

  settingsSave.resolve()
  await shown('비공개 처리되었습니다.')
  expect(selectAll.matches(':disabled')).toBe(false)
  expect(selectRow.matches(':disabled')).toBe(false)

  await act(async () => {
    handle.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Home' }))
  })
  expect(localStorage.getItem(tableKey)).toBeNull()
  const expectedOrder = [middle, high, low]
  expectNames(expectedOrder)
  expect(saves).toEqual([])

  await clickText('main button', '변경 저장')
  await shown('요청을 처리하지 못했습니다.')
  expectNames(expectedOrder)
  expect(characters.map(({ characterName }) => characterName)).toEqual([
    high.characterName,
    middle.characterName,
    low.characterName
  ])

  rejected = false
  await clickText('main button', '변경 저장')
  await vi.waitFor(() => expect(saved).toBe(true))
  await click('main [aria-label="주간 현황으로 돌아가기"]')
  await vi.waitFor(() => expectNames(expectedOrder))
  expect(main().querySelector('[aria-label="캐릭터 정렬"]')).toBeNull()
  const submission = {
    accountId: '1',
    characters: expectedOrder.map(({ serverId, characterId }) => ({ serverId, characterId }))
  }
  expect(saves).toEqual([submission, submission])

  await act(async () => root.unmount())
  root = createRoot(container)
  await open('/adventures?adventureId=%2231%22')
  await vi.waitFor(() => expectNames(expectedOrder))
  await clickText('[role="tab"]', '전체 보기')
  await vi.waitFor(() => expectNames([middle, other, high, low]))
  await clickText('main button', '모험단별 그룹')
  await vi.waitFor(() => expectNames([middle, high, low, other]))
})

it('명단이 바뀌어 저장하지 못하면 편집한 순서에 현재 캐릭터만 반영해 다시 저장한다', async () => {
  const removed = { ...firstCharacter, characterId: 'removed', characterName: '삭제된 캐릭터' }
  const added = { ...firstCharacter, characterId: 'added', characterName: '추가된 캐릭터' }
  let characters = [firstCharacter, excludedCharacter, removed]
  let customOrder = false
  const saves: unknown[] = []
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({
        adventureName: initialAdventure.adventureName,
        characters,
        customOrder
      })
    ),
    http.get(`${adventurePath}/31/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
    http.post(`${adventurePath}/31/characters/order`, async ({ request }) => {
      const body = await request.json()
      saves.push(body)
      if (saves.length === 1) {
        characters = [firstCharacter, excludedCharacter, added]

        return HttpResponse.json(
          {
            error: {
              code: 'INVALID_ADVENTURE_SELECTION',
              message: '모험단과 캐릭터 목록을 다시 확인해 주세요.'
            }
          },
          { status: 400 }
        )
      }
      characters = [excludedCharacter, firstCharacter, added]
      customOrder = true

      return new HttpResponse(null, { status: 204 })
    })
  )

  await open('/adventures?adventureId=%2231%22&panel=settings')
  await shown(removed.characterName)
  await click(`main button[aria-label="${excludedCharacter.characterName} 위로"]`)
  await clickText('main button', '변경 저장')
  await shown('모험단과 캐릭터 목록을 다시 확인해 주세요.')
  expect([...main().querySelectorAll('tbody tr a')].map((link) => link.textContent)).toEqual(
    [excludedCharacter, firstCharacter, added].map(({ characterName }) => characterName)
  )
  await clickText('main button', '변경 저장')
  await vi.waitFor(() => expect(customOrder).toBe(true))
  expect(saves).toEqual([
    {
      accountId: '1',
      characters: [excludedCharacter, firstCharacter, removed].map(({ serverId, characterId }) => ({
        serverId,
        characterId
      }))
    },
    {
      accountId: '1',
      characters: [excludedCharacter, firstCharacter, added].map(({ serverId, characterId }) => ({
        serverId,
        characterId
      }))
    }
  ])
})

it('저장하지 않은 순서는 주간 현황으로 돌아가기, 뒤로 가기, 창 이탈과 요청을 먼저 보내는 동작을 막는다', async () => {
  const second = { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
  let adventures = [initialAdventure, second]
  const logout = vi.fn(() => new HttpResponse(null, { status: 204 }))
  const unlink = vi.fn(() => {
    adventures = [second]

    return new HttpResponse(null, { status: 204 })
  })
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures })),
    http.get(`${adventurePath}/:adventureId/characters`, () =>
      HttpResponse.json({ adventureName: initialAdventure.adventureName, characters: roster })
    ),
    http.get(`${adventurePath}/:adventureId/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
    http.post(`${API_BASE_URL}/auth/logout`, logout),
    http.post(`${adventurePath}/31/unlink`, unlink)
  )

  function beforeUnloadIsBlocked(): boolean {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)

    return event.defaultPrevented
  }

  async function approveUnlink(): Promise<void> {
    await clickText('main button', '연동 해제')
    const approve = await vi.waitFor(() => {
      const match = [
        ...document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')
      ].find((button) => button.textContent === '연동 해제')
      expect(match).toBeDefined()

      return match!
    })
    await act(async () => approve.click())
  }

  await open('/adventures?adventureId=%2231%22')
  await clickText('main button', '수정')
  await shown(firstCharacter.characterName)
  expect(beforeUnloadIsBlocked()).toBe(false)

  await click('main button[aria-label="모험단 탭 순서"][aria-expanded="false"]')
  await click('main [aria-label="모험단2 위로"]')
  expect(beforeUnloadIsBlocked()).toBe(true)
  await click('main [aria-label="모험단2 아래로"]')
  expect(beforeUnloadIsBlocked()).toBe(false)

  await click(`main [aria-label="${firstCharacter.characterName} 최하단으로"]`)
  expect(beforeUnloadIsBlocked()).toBe(true)
  await click('main [aria-label="주간 현황으로 돌아가기"]')
  await vi.waitFor(() => expect(confirm).toHaveBeenCalledTimes(1))
  expect(window.location.search).toContain('panel=settings')
  await act(async () => window.history.back())
  await vi.waitFor(() => expect(confirm).toHaveBeenCalledTimes(2))
  await vi.waitFor(() => expect(window.location.search).toContain('panel=settings'))

  await click(`main [aria-label="${firstCharacter.characterName} 최상단으로"]`)
  expect(beforeUnloadIsBlocked()).toBe(false)
  await click(`main [aria-label="${firstCharacter.characterName} 최하단으로"]`)

  await click('header.site-account-bar button[aria-label="계정 메뉴"]')
  const menuLogout = await vi.waitFor(() => {
    const item = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (element) => element.textContent?.trim() === '로그아웃'
    )
    expect(item).toBeDefined()

    return item!
  })
  await act(async () => menuLogout.click())
  expect(confirm).toHaveBeenCalledTimes(3)
  expect(logout).not.toHaveBeenCalled()
  await click('header.site-account-bar button[aria-label="계정 메뉴"]')

  await approveUnlink()
  expect(confirm).toHaveBeenCalledTimes(4)
  expect(unlink).not.toHaveBeenCalled()
  expect(beforeUnloadIsBlocked()).toBe(true)

  confirm.mockReturnValue(true)
  await approveUnlink()
  await vi.waitFor(() => expect(unlink).toHaveBeenCalledTimes(1))
  await vi.waitFor(() => expect(main().querySelector('h2')?.textContent).toBe('모험단2'))
  expect(main().querySelector('[role="tablist"]')).toBeNull()
  expect(confirm).toHaveBeenCalledTimes(5)
  expect(beforeUnloadIsBlocked()).toBe(false)
})

it('모험단 순서 저장 중 연동 목록이 바뀌면 최신 목록에 편집 중인 순서를 적용해 다시 저장한다', async () => {
  const second = { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
  const removed = { ...initialAdventure, adventureId: '33', adventureName: '삭제된 모험단' }
  const added = { ...initialAdventure, adventureId: '34', adventureName: '새 모험단' }
  let adventures = [initialAdventure, second, removed]
  const saves: unknown[] = []
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures })),
    http.get(`${adventurePath}/:adventureId/characters`, () =>
      HttpResponse.json({ adventureName: initialAdventure.adventureName, characters: roster })
    ),
    http.get(`${adventurePath}/:adventureId/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
    http.post(`${adventurePath}/order`, async ({ request }) => {
      saves.push(await request.json())
      if (saves.length === 1) {
        adventures = [initialAdventure, second, added]

        return HttpResponse.json(
          {
            error: {
              code: 'INVALID_ADVENTURE_SELECTION',
              message: '모험단과 캐릭터 목록을 다시 확인해 주세요.'
            }
          },
          { status: 400 }
        )
      }
      adventures = [second, initialAdventure, added]

      return new HttpResponse(null, { status: 204 })
    })
  )

  await open('/adventures?adventureId=%2231%22&panel=settings')
  await click('main button[aria-label="모험단 탭 순서"][aria-expanded="false"]')
  await click('main [aria-label="모험단2 위로"]')
  await clickText('main button', '변경 저장')
  await vi.waitFor(() =>
    expect(saves).toEqual([{ accountId: '1', adventureIds: ['32', '31', '33'] }])
  )
  await shown('모험단과 캐릭터 목록을 다시 확인해 주세요.')
  const managerButtons = [...main().querySelectorAll('button[aria-label$="순서 변경"]')]
    .slice(0, 3)
    .map((button) => button.getAttribute('aria-label'))
  expect(managerButtons).toEqual(['모험단2 순서 변경', '모험단1 순서 변경', '새 모험단 순서 변경'])
  await clickText('main button', '변경 저장')
  await vi.waitFor(() =>
    expect(saves).toEqual([
      { accountId: '1', adventureIds: ['32', '31', '33'] },
      { accountId: '1', adventureIds: ['32', '31', '34'] }
    ])
  )
})

it('공개 여부를 저장한 뒤 명단 재조회가 실패해도 편집 중인 순서의 이탈 경고를 유지한다', async () => {
  let rosterUnavailable = false
  const orderPosts: unknown[] = []
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] })),
    http.get(`${adventurePath}/31/characters`, () => {
      if (rosterUnavailable) {
        return fail(500)
      }

      return HttpResponse.json({
        adventureName: initialAdventure.adventureName,
        characters: roster
      })
    }),
    http.get(`${adventurePath}/31/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
    http.post(`${adventurePath}/31/characters`, () => {
      rosterUnavailable = true

      return new HttpResponse(null, { status: 204 })
    }),
    http.post(`${adventurePath}/31/characters/order`, async ({ request }) => {
      orderPosts.push(await request.json())

      return new HttpResponse(null, { status: 204 })
    })
  )

  await open('/adventures?adventureId=%2231%22&panel=settings')
  await shown(firstCharacter.characterName)
  await click(`main [aria-label="${firstCharacter.characterName} 최하단으로"]`)
  await chooseVisibility(firstCharacter.characterName, '숨김')
  await clickText('main button', '변경 저장')
  await shown('모험단1 캐릭터를 조회하지 못했습니다.')
  expect(main().querySelector('tbody')).toBeNull()
  expect(orderPosts).toHaveLength(0)

  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(true)
  await click('main [aria-label="주간 현황으로 돌아가기"]')
  await vi.waitFor(() => expect(confirm).toHaveBeenCalledTimes(1))
  expect(window.location.search).toContain('panel=settings')
})

it.each([
  { character: firstCharacter, label: '장비 점수', value: '1,388,832' },
  {
    character: {
      ...firstCharacter,
      role: 'buffer' as const,
      jobName: '프리스트(여)',
      jobGrowName: '세라핌',
      score: null
    },
    label: '점수 없음',
    value: '-'
  }
])(
  '모바일 캐릭터 카드에 직업, 명성, $label 표시를 바로 보여 준다',
  async ({ character, value }) => {
    mobileViewport()
    server.use(
      http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] })),
      http.get(`${adventurePath}/31/characters`, () =>
        HttpResponse.json({
          adventureName: initialAdventure.adventureName,
          characters: [character]
        })
      ),
      http.get(`${adventurePath}/31/weekly`, () => HttpResponse.json(storyAdventureWeekly))
    )

    await open('/adventures?adventureId=%2231%22&panel=settings')
    await shown(character.characterName)
    const card = main().querySelector('ul[aria-label="캐릭터 관리"] li')
    expect(main().querySelector('table, [aria-label$="정보 보기"]')).toBeNull()
    expect(card?.textContent).toContain(displayJobName(character, character.role))
    const stats = [...(card?.querySelectorAll('.num') ?? [])].map((node) =>
      node.textContent?.trim()
    )
    expect(stats).toEqual(['136,647', value])
    expect(card?.querySelector('[aria-label$="공개 상태"]')?.textContent).toBe('공개숨김제거')
    expect(card?.querySelector('[aria-label$="순서 변경"]')).toBeNull()
  }
)

it.each([1, 2])('모험단이 %i개일 때 개별 설정에서 바꿀 수 있는 항목을 보여 준다', async (count) => {
  const adventures = Array.from({ length: count }, (_, index) => ({
    ...initialAdventure,
    adventureId: String(31 + index),
    adventureName: `모험단${index + 1}`
  }))
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({ adventureName: initialAdventure.adventureName, characters: roster })
    ),
    http.get(`${adventurePath}/31/weekly`, () => HttpResponse.json(storyAdventureWeekly))
  )

  await open('/adventures?adventureId=%2231%22&panel=settings')
  await shown('캐릭터 관리')
  const settings = main()
  expect(settings.textContent).not.toContain('별명')
  expect(settings.textContent).not.toContain('색상')
  expect(settings.querySelector('input[placeholder="모험단1"]')).toBeNull()
  expect(settings.querySelector('input[type="radio"], [role="radio"]')).toBeNull()
  expect(settings.querySelector('[role="tablist"]')).toBeNull()
  const toggle = settings.querySelector(
    'button[aria-label="모험단 탭 순서"][aria-expanded="false"]'
  )
  if (count === 1) {
    expect(toggle).toBeNull()
    expect(settings.textContent).not.toContain('모험단 탭 순서')
  } else {
    expect(toggle?.textContent).toContain('모험단 탭 순서')
    await click('main button[aria-label="모험단 탭 순서"][aria-expanded="false"]')
    expect(settings.querySelector('button[aria-label="모험단1 아래로"]')).not.toBeNull()
    expect(settings.querySelector('button[aria-label="모험단1 최상단으로"]')).toBeNull()
    expect(settings.querySelector('button[aria-label="모험단1 최하단으로"]')).toBeNull()
  }

  expect(settings.querySelector('label [role="switch"]')?.getAttribute('aria-checked')).toBe('true')
  expect(
    [...settings.querySelectorAll('button')].map((button) => button.textContent?.trim())
  ).toContain('연동 해제')
  expect(
    settings.querySelector(`button[aria-label="${firstCharacter.characterName} 최하단으로"]`)
  ).not.toBeNull()
  expect(settings.querySelector('tbody')?.textContent).not.toContain(
    CHARACTER_SERVER_NAMES[firstCharacter.serverId]
  )

  for (const { row, state } of [
    { row: firstCharacter, state: '공개' },
    { row: excludedCharacter, state: '숨김' }
  ]) {
    const group = settings.querySelector(`[aria-label="${row.characterName} 공개 상태"]`)
    expect(group?.textContent).toBe('공개숨김제거')
    expect(group?.querySelector('[aria-pressed="true"]')?.textContent).toBe(state)
  }
})

function clearStatuses(row: HTMLTableRowElement): (string | null | undefined)[] {
  return [...row.cells]
    .slice(-4, -1)
    .map((cell) => cell.firstElementChild?.getAttribute('aria-label'))
}

async function openWeeklyRoster(): Promise<void> {
  const clearNames = [
    { kind: 'raid', name: '디레지에 레이드' },
    { kind: 'raid', name: '무너진 성자 미카엘라' },
    { kind: 'legion', name: '아포칼립스' }
  ]
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({ adventureName: initialAdventure.adventureName, characters: roster })
    ),
    http.get(`${adventurePath}/31/weekly`, () =>
      HttpResponse.json({
        adventureName: initialAdventure.adventureName,
        clearNames,
        characters: [{ ...firstCharacter, weeklyClears: [clearNames[0], clearNames[2]] }]
      })
    )
  )

  await open('/adventures')
  await shown('아포칼립스')
}

function rosterHeadings() {
  return [...main().querySelectorAll('thead th')].map((heading) => heading.textContent)
}

function rosterResetButtons(): HTMLButtonElement[] {
  return [...main().querySelectorAll('button')].filter(
    (button) => button.textContent?.trim() === '초기화'
  )
}

async function resetRoster(): Promise<void> {
  const buttons = rosterResetButtons()
  expect(buttons).toHaveLength(1)
  expect(buttons[0]!.closest('.section-title')).toBeNull()
  await act(async () => buttons[0]!.click())
  expect(rosterResetButtons()).toHaveLength(0)
}

it('내 모험단은 주간 응답을 받은 뒤 세팅 경고가 있는 캐릭터에만 경고 내용을 표시한다', async () => {
  const weekly = Promise.withResolvers<Response>()
  const missing = { ...firstCharacter, characterId: 'missing', characterName: '주간정보없음' }
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({
        adventureName: initialAdventure.adventureName,
        characters: [...roster, missing]
      })
    ),
    http.get(`${adventurePath}/31/weekly`, () => weekly.promise)
  )

  await open('/adventures')
  await shown(missing.characterName)
  expect(main().querySelector('[aria-label="세팅 경고"]')).toBeNull()

  weekly.resolve(
    HttpResponse.json({
      ...storyAdventureWeekly,
      adventureName: initialAdventure.adventureName,
      characters: [
        { ...excludedCharacter, setupWarnings: [] },
        {
          ...firstCharacter,
          setupWarnings: [{ kind: 'awakeningCooldown', skillName: '사운드 오브 뮤즈' }]
        }
      ]
    })
  )

  await vi.waitFor(() => {
    const warnings = main().querySelectorAll('[aria-label="세팅 경고"]')
    expect(warnings).toHaveLength(1)
    expect(warnings[0]?.closest('td')?.textContent).toContain(firstCharacter.characterName)
    expect(warnings[0]?.previousElementSibling?.textContent).toBe(
      displayJobName(firstCharacter, firstCharacter.role)
    )
    expect(warnings[0]?.getAttribute('aria-description')).toContain(
      '1각 쿨타임 감소 VP 미선택 (사운드 오브 뮤즈)'
    )
  })
})

it('모험단 표는 캐릭터당 한 행에 콘텐츠별 클리어 열을 표시한다', async () => {
  await openWeeklyRoster()
  const rows = [...main().querySelectorAll<HTMLTableRowElement>('tbody tr')]
  expect(rows.map((row) => row.cells[0]?.textContent)).toEqual([
    expect.stringContaining(firstCharacter.characterName),
    expect.stringContaining(excludedCharacter.characterName)
  ])
  expect(rows[0]?.cells[0]?.textContent).not.toContain(
    CHARACTER_SERVER_NAMES[firstCharacter.serverId]
  )
  const characterLink = [...(rows[0]?.cells[0]?.querySelectorAll('a') ?? [])].find(
    (link) => link.textContent === firstCharacter.characterName
  )
  expect(characterLink?.getAttribute('href')).toBe(
    `/c/${firstCharacter.serverId}/${firstCharacter.characterId}`
  )
  expect(rows.map(clearStatuses)).toEqual([
    ['완료', '미완료', '완료'],
    ['조회되지 않음', '조회되지 않음', '조회되지 않음']
  ])
  expect(main().querySelector('tbody button[aria-expanded]')).toBeNull()
  expect(rosterHeadings()).toEqual([
    '캐릭터',
    '명성',
    '점수',
    '디레지에',
    '미카엘라',
    '아포칼립스',
    '상태'
  ])
})

it('주간 현황에서 상태 열을 숨기거나 복원하고 콘텐츠 순서에 맞춰 클리어 표시를 옮긴다', async () => {
  await openWeeklyRoster()
  const initial = rosterHeadings()
  await clickText('main button', '열 설정')
  const popup = document.querySelector<HTMLElement>('[role="dialog"]')!
  expect(popup.getAttribute('aria-label')).toBe('열 설정')
  expect(popup.textContent).not.toContain('열 설정')
  const checkboxes = [...popup.querySelectorAll('label')]
  expect(checkboxes.map((label) => label.textContent)).toEqual(initial.slice(1))
  const visibility = checkboxes
    .find((label) => label.textContent === '상태')!
    .querySelector<HTMLElement>('[role="checkbox"]')!
  await act(async () => visibility.click())
  expect(rosterHeadings()).not.toContain('상태')
  expect(main().querySelector(`[aria-label="${firstCharacter.characterName} 숨기기"]`)).toBeNull()
  await act(async () => visibility.click())
  expect(rosterHeadings()).toEqual(initial)

  const move = popup.querySelector<HTMLButtonElement>('[aria-label="미카엘라 열 왼쪽으로 이동"]')!
  await act(async () => move.click())
  expect(rosterHeadings().slice(-4)).toEqual(['미카엘라', '디레지에', '아포칼립스', '상태'])
  const row = main().querySelector<HTMLTableRowElement>('tbody tr')!
  expect(clearStatuses(row)).toEqual(['미완료', '완료', '완료'])
  await clickText('main button', '열 설정')
  await resetRoster()
  expect(rosterHeadings()).toEqual(initial)
  expect(clearStatuses(row)).toEqual(['완료', '미완료', '완료'])
  expect(localStorage.getItem(tableKey)).toBeNull()
})

it('주간 현황에서 열 설정, 필터, 정렬을 초기화해도 저장한 행 수와 다른 표는 유지한다', async () => {
  const other = {
    version: 1,
    rankings: { columnVisibility: { score: false } }
  }
  const ownedRoster = { pinned: true, pageSize: 8, groupPageSize: 2 }
  localStorage.setItem(tableKey, JSON.stringify({ ...other, ownedRoster }))
  await openWeeklyRoster()
  expect(rosterResetButtons()).toHaveLength(0)
  const initial = rosterHeadings()
  await clickText('main button', '열 설정')
  const popup = document.querySelector<HTMLElement>('[role="dialog"]')!
  const fame = [...popup.querySelectorAll('label')]
    .find((label) => label.textContent === '명성')!
    .querySelector<HTMLElement>('[role="checkbox"]')!
  await act(async () => fame.click())
  await act(async () =>
    popup.querySelector<HTMLButtonElement>('[aria-label="상태 열 왼쪽으로 이동"]')!.click()
  )
  await act(async () =>
    popup.querySelector<HTMLButtonElement>('[aria-label="미카엘라 열 고정"]')!.click()
  )
  await clickText('main button', '열 설정')
  const resize = main().querySelector('[aria-label="디레지에 열 너비 조절"]')!
  await act(async () => {
    resize.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  })
  const stored = localStorage.getItem(tableKey)!
  expect(JSON.parse(stored).ownedRoster.columns.columnSizing['raid/디레지에 레이드']).toBe(72)
  await act(async () => root.render(null))
  localStorage.removeItem(tableKey)
  await openWeeklyRoster()
  expect(rosterHeadings()).toEqual(initial)
  expect(main().querySelector('[aria-label="페이지당 행 수"]')).toBeNull()
  await act(async () => root.render(null))
  localStorage.setItem(tableKey, stored)
  await openWeeklyRoster()
  expect(rosterHeadings()).toEqual(['캐릭터', '미카엘라', '점수', '디레지에', '상태', '아포칼립스'])
  expect(main().querySelector('th[data-pinned-edge]')?.textContent).toBe('미카엘라')
  expect(main().querySelectorAll('col')[3]?.style.width).toBe('72px')
  const search = main().querySelector<HTMLInputElement>('input[aria-label="캐릭터 검색"]')!
  await setInputValue(search, firstCharacter.characterName)
  await click('main button[aria-label="점수 정렬"]')
  expect(main().textContent).toContain('정렬 해제')
  await resetRoster()
  expect(search.value).toBe('')
  expect(main().textContent).not.toContain('정렬 해제')
  expect(main().querySelectorAll('tbody tr')).toHaveLength(2)
  expect(main().querySelector('[aria-label="페이지당 행 수"]')?.textContent).toContain('8개씩')
  expect(rosterHeadings()).toEqual(initial)
  const restored = localStorage.getItem(tableKey)!
  expect(JSON.parse(restored)).toEqual({ ...other, ownedRoster })
})

function observeRosterWidth() {
  const measurements = new Map<Element, () => void>()
  class TableObserver extends ResizeObserver {
    constructor(readonly callback: ResizeObserverCallback) {
      super(callback)
    }

    override observe(target: Element): void {
      measurements.set(target, () => this.callback([], this))
    }
  }

  vi.stubGlobal('ResizeObserver', TableObserver)

  return async function setWidth(width: number): Promise<void> {
    const frame = main().querySelector('table')!.parentElement!
    Object.defineProperty(frame, 'clientWidth', { configurable: true, value: width })
    await act(async () => measurements.get(frame)!())
  }
}

it('터치 주간 현황은 헤더 드래그를 끄고 열 설정에서 화면에 표시된 폭을 8px씩 조절한다', async () => {
  const matchMedia = window.matchMedia
  vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
    Object.assign(matchMedia(query), { matches: query === '(pointer: coarse)' })
  )
  const setWidth = observeRosterWidth()
  await openWeeklyRoster()
  await setWidth(375)
  const header = [...main().querySelectorAll('th')].find((cell) => cell.textContent === '디레지에')!
  vi.spyOn(header, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 59, 40))
  expect(main().querySelector('thead [draggable="true"]')).toBeNull()
  expect(main().querySelector('thead [aria-label$="열 너비 조절"]')).toBeNull()
  const drag = new Event('dragstart', { bubbles: true, cancelable: true })
  expect(header.dispatchEvent(drag)).toBe(false)

  await clickText('main button', '열 설정')
  const popup = document.querySelector<HTMLElement>('[role="dialog"]')!
  const button = (label: string) =>
    popup.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!
  const wider = button('디레지에 열 너비 늘리기')
  const narrower = button('디레지에 열 너비 줄이기')
  const raidWidth = () =>
    JSON.parse(localStorage.getItem(tableKey)!).ownedRoster.columns.columnSizing[
      'raid/디레지에 레이드'
    ]

  expect(button('명성 열 너비 늘리기').disabled).toBe(true)
  expect(button('캐릭터 열 너비 늘리기').disabled).toBe(false)
  await act(async () => wider.click())
  expect(raidWidth()).toBe(67)
  await act(async () => narrower.click())
  expect(raidWidth()).toBe(59)
  await act(async () => narrower.click())
  expect(raidWidth()).toBe(51)
  await act(async () => narrower.click())
  expect(raidWidth()).toBe(48)
  expect(narrower.disabled).toBe(true)

  const visibility = [...popup.querySelectorAll('label')]
    .find((label) => label.textContent === '디레지에')!
    .querySelector<HTMLElement>('[role="checkbox"]')!
  await act(async () => visibility.click())
  expect(wider.disabled).toBe(true)
  await act(async () => visibility.click())
  expect(wider.disabled).toBe(false)
  expect(narrower.disabled).toBe(true)
  await clickText('main button', '열 설정')
  await resetRoster()
  expect(localStorage.getItem(tableKey)).toBeNull()
})

it('넓은 주간 현황에서 각 열에 여유 폭을 나누고 조절한 열만 저장한다', async () => {
  const setWidth = observeRosterWidth()
  await openWeeklyRoster()
  await setWidth(1160)
  const widths = () =>
    [...main().querySelectorAll('col')].map((column) => Number.parseInt(column.style.width, 10))
  const initial = widths()
  expect(initial[0]).toBeGreaterThanOrEqual(260)
  expect(initial[0]).toBeLessThanOrEqual(320)
  expect(initial.reduce((sum, width) => sum + width, 0)).toBe(1160)
  const base = [96, 108, 64, 64, 64, 88]
  for (const [index, width] of base.entries()) {
    expect(initial[index + 1]).toBeGreaterThan(width)
  }

  const resize = main().querySelector('[aria-label="캐릭터 열 너비 조절"]')!
  await act(async () => {
    resize.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
  })
  const resized = initial[0]! - 8
  expect(widths()).toEqual([resized, ...initial.slice(1)])
  const stored = JSON.parse(localStorage.getItem(tableKey)!)
  expect(stored.ownedRoster.columns.columnSizing).toEqual({ character: resized })
  await resetRoster()
  expect(widths()).toEqual(initial)
})

it('좁은 표에서 다른 열의 너비를 바꿔도 넓은 화면에서 저장한 캐릭터 열 너비를 유지한다', async () => {
  const setWidth = observeRosterWidth()
  const columns = { columnSizing: { character: 600 } }
  localStorage.setItem(tableKey, JSON.stringify({ version: 1, ownedRoster: { columns } }))
  await openWeeklyRoster()
  const characterWidth = () => main().querySelectorAll('col')[0]?.style.width
  await setWidth(1280)
  expect(characterWidth()).toBe('600px')
  await setWidth(360)
  expect(characterWidth()).toBe('312px')
  const resize = main().querySelector('[aria-label="디레지에 열 너비 조절"]')!
  await act(async () => {
    resize.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  })
  const stored = localStorage.getItem(tableKey)!
  expect(JSON.parse(stored).ownedRoster.columns.columnSizing).toEqual({
    character: 600,
    'raid/디레지에 레이드': 68
  })
  await setWidth(1280)
  expect(characterWidth()).toBe('600px')
})

it('좁은 표에서는 캐릭터 열의 저장된 너비를 수치 표시 폭까지 늘리고 넓은 표에서는 복원한다', async () => {
  const setWidth = observeRosterWidth()
  const columns = { columnSizing: { character: 168 } }
  const saved = JSON.stringify({ version: 1, ownedRoster: { columns } })
  localStorage.setItem(tableKey, saved)
  await openWeeklyRoster()
  const characterWidth = () => main().querySelector('col')?.style.width

  await setWidth(320)
  expect(characterWidth()).toBe('176px')
  expect(rosterHeadings()).not.toContain('명성')
  expect(rosterHeadings()).not.toContain('점수')

  await setWidth(1280)
  expect(characterWidth()).toBe('168px')
  expect(rosterHeadings().slice(1, 3)).toEqual(['명성', '점수'])
  expect(localStorage.getItem(tableKey)).toBe(saved)
})

it.each([
  { id: 'fame', label: '명성', width: 320 },
  { id: 'score', label: '점수', width: 324 }
])('좁은 표에서 캐릭터 열 너비를 줄여 $label 열을 고정한다', async ({ id, label, width }) => {
  const setWidth = observeRosterWidth()
  await openWeeklyRoster()

  await setWidth(width)
  const characterWidth = () => main().querySelector('col')?.style.width
  expect(characterWidth()).toBe('176px')
  await clickText('main button', '열 설정')
  const pin = document.querySelector<HTMLButtonElement>(`[aria-label="${label} 열 고정"]`)!
  expect(pin.disabled).toBe(false)
  await act(async () => pin.click())

  expect(characterWidth()).toBe('168px')
  expect(main().querySelector('th[data-pinned-edge]')?.textContent).toBe(label)
  expect(JSON.parse(localStorage.getItem(tableKey)!).ownedRoster.columns.pinned).toEqual([id])
})

it('고정할 공간이 부족한 열은 이동할 수 있고 표가 다시 넓어지면 저장한 고정을 복원한다', async () => {
  const setWidth = observeRosterWidth()
  await openWeeklyRoster()
  await setWidth(320)
  await clickText('main button', '열 설정')
  const popup = document.querySelector<HTMLElement>('[role="dialog"]')!
  const button = (label: string) =>
    popup.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!
  expect(button('점수 열 고정').disabled).toBe(true)
  expect(button('디레지에 열 고정').disabled).toBe(false)
  await setWidth(1280)
  await act(async () => button('점수 열 고정').click())
  expect(main().querySelector('th[data-pinned-edge]')?.textContent).toBe('점수')
  await setWidth(320)
  expect(main().querySelector('th[data-pinned-edge]')?.textContent).toBe('캐릭터')
  expect(button('점수 열 고정').getAttribute('aria-pressed')).toBe('false')
  expect(button('점수 열 고정').disabled).toBe(true)
  expect(button('점수 열 왼쪽으로 이동').disabled).toBe(false)
  await act(async () => button('점수 열 왼쪽으로 이동').click())
  expect(rosterHeadings().slice(1, 3)).toEqual(['점수', '명성'])
  await setWidth(1280)
  expect(button('점수 열 고정 해제').getAttribute('aria-pressed')).toBe('true')
  expect(main().querySelector('th[data-pinned-edge]')?.textContent).toBe('점수')
})

it('이전 선택 열 설정이 있어도 캐릭터가 첫 열이고 선택과 필터 전용 열은 노출되지 않는다', async () => {
  localStorage.setItem(
    tableKey,
    JSON.stringify({
      version: 1,
      ownedRoster: {
        columns: {
          columnOrder: ['select', 'score', 'character', 'role', 'score', 'clears', 'gone'],
          columnVisibility: { select: false, character: false, role: true, clears: true },
          columnSizing: { select: 500, score: 999 },
          pinned: ['gone', 'select', 'character']
        }
      }
    })
  )
  await openWeeklyRoster()
  expect(rosterHeadings()).toEqual([
    '캐릭터',
    '점수',
    '명성',
    '디레지에',
    '미카엘라',
    '아포칼립스',
    '상태'
  ])
  expect(main().querySelector('col')?.style.width).toBe('260px')
  expect(main().querySelectorAll('col')[1]?.style.width).toBe('220px')
})

it('로그인 전에는 내 모험단 표와 탭을 숨기고 설정 화면으로 돌아오는 로그인 링크를 제공한다', async () => {
  account = null
  const href = '/adventures?adventureId=%2231%22&panel=settings'
  await open(href)

  await shown('로그인이 필요합니다.')
  const login = main().querySelector<HTMLAnchorElement>('a[href^="/api/auth/discord/start"]')!
  expect(login.textContent).toBe('Discord로 로그인')
  expect(new URL(login.href).searchParams.get('returnTo')).toBe(href)
  expect(main().querySelector('table, [role="tablist"]')).toBeNull()
})

it('내 모험단 표는 캐릭터 열 고정과 명성, 점수 임시 다중 정렬을 지원하고 저장 순서를 덮어쓰지 않는다', async () => {
  const orderPosts: string[] = []
  const charA = {
    ...firstCharacter,
    characterId: 'char-a',
    characterName: '캐릭터A',
    fame: 100_000,
    score: { calculator: 'equipment' as const, value: 1_200_000, approximate: null }
  }
  const charB = {
    ...firstCharacter,
    characterId: 'char-b',
    characterName: '캐릭터B',
    fame: 100_000,
    score: { calculator: 'equipment' as const, value: 1_500_000, approximate: null }
  }
  const charC = {
    ...firstCharacter,
    characterId: 'char-c',
    characterName: '캐릭터C',
    fame: 120_000,
    score: null
  }
  const charD = {
    ...firstCharacter,
    characterId: 'char-d',
    characterName: '캐릭터D',
    fame: null,
    score: { calculator: 'equipment' as const, value: 2_000_000, approximate: null }
  }
  const savedOrder = [charA, charC, charB, charD]
  const second = { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
  const secondChar = { ...charA, characterId: 'char-e', characterName: '캐릭터E', fame: 90_000 }

  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure, second] })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({
        adventureName: initialAdventure.adventureName,
        characters: savedOrder,
        customOrder: true
      })
    ),
    http.get(`${adventurePath}/32/characters`, () =>
      HttpResponse.json({ adventureName: second.adventureName, characters: [secondChar] })
    ),
    http.get(`${adventurePath}/:adventureId/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
    http.post(`${adventurePath}/:adventureId/characters/order`, () => {
      orderPosts.push('order')

      return new HttpResponse(null, { status: 204 })
    })
  )

  await open('/adventures?adventureId=%2231%22')
  await shown('캐릭터A')
  const names = () => [...main().querySelectorAll('tbody tr a')].map((a) => a.textContent)
  const sortBtn = (label: string) =>
    [...main().querySelectorAll<HTMLButtonElement>('thead button')].find((b) =>
      b.getAttribute('aria-label')?.startsWith(`${label} 정렬`)
    )!

  expect(main().querySelector('[aria-label="캐릭터 정렬"]')).toBeNull()
  expect(names()).toEqual(['캐릭터A', '캐릭터C', '캐릭터B', '캐릭터D'])
  expect(main().querySelector('table')?.getAttribute('data-pinned')).toBe('true')
  expect(main().querySelectorAll('th[data-pinned="left"]')).toHaveLength(1)
  expect(main().querySelector('th[data-pinned="left"][data-pinned-edge="true"]')?.textContent).toBe(
    '캐릭터'
  )
  expect(main().querySelector('td[data-pinned="left"]')).not.toBeNull()

  await click('main button[aria-label="캐릭터 열 고정 해제"]')
  expect(main().querySelector('table')?.getAttribute('data-pinned')).toBeNull()
  await resetRoster()
  expect(localStorage.getItem(tableKey)).toBeNull()
  await click('main button[aria-label="캐릭터 열 고정 해제"]')
  await click('main button[aria-label="캐릭터 열 고정"]')
  expect(main().querySelector('table')?.getAttribute('data-pinned')).toBe('true')

  await act(async () => sortBtn('명성').click())
  expect(sortBtn('명성').getAttribute('aria-label')).toBe('명성 정렬, 1순위 내림차순')
  expect(sortBtn('명성').textContent).toBe('명성1')
  expect(names()).toEqual(['캐릭터C', '캐릭터A', '캐릭터B', '캐릭터D'])

  await act(async () => sortBtn('점수').click())
  expect(sortBtn('점수').getAttribute('aria-label')).toBe('점수 정렬, 2순위 내림차순')
  expect(sortBtn('점수').textContent).toBe('점수2')
  expect(localStorage.getItem(tableKey)).toBeNull()
  expect(names()).toEqual(['캐릭터C', '캐릭터B', '캐릭터A', '캐릭터D'])

  await clickText('main button', '정렬 해제')
  expect(names()).toEqual(['캐릭터A', '캐릭터C', '캐릭터B', '캐릭터D'])
  expect(orderPosts).toEqual([])

  await act(async () => sortBtn('명성').click())
  await clickText('[role="tab"]', '모험단2')
  await shown('캐릭터E')
  expect(sortBtn('명성').getAttribute('aria-label')).toBe('명성 정렬')
  expect(
    [...main().querySelectorAll('button')].find((b) => b.textContent?.trim() === '정렬 해제')
  ).toBeUndefined()
})

async function setInputValue(input: HTMLInputElement, value: string): Promise<void> {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  await act(async () => {
    setter?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function chooseSelectOption(
  triggerLabel: string,
  optionLabel: string,
  scope = '[role="dialog"]'
): Promise<void> {
  const trigger = await vi.waitFor(() => {
    const target = document.querySelector<HTMLButtonElement>(
      `${scope} button[aria-label="${triggerLabel}"]`
    )
    expect(target).not.toBeNull()

    return target!
  })
  await act(async () => trigger.click())
  const option = await vi.waitFor(() => {
    const listbox = document.querySelector<HTMLElement>(
      `[role="listbox"][aria-label="${triggerLabel}"]`
    )
    expect(listbox).not.toBeNull()
    if (triggerLabel === '페이지당 행 수' || triggerLabel === '페이지당 모험단 수') {
      expect(
        listbox?.closest('[data-sheet-panel]')?.querySelector('.bottom-sheet-title')?.textContent
      ).toBe(triggerLabel)
    }
    const items = [...listbox!.querySelectorAll<HTMLElement>('[role="option"]')]
    const match = items.find((item) => item.textContent?.trim() === optionLabel)
    expect(match).toBeDefined()

    return match!
  })
  await act(async () => option.click())
}

it('미완료 캐릭터를 선택한 뒤 주간 현황을 갱신하면 완료한 캐릭터는 일괄 제거에서 빠진다', async () => {
  const clear = { kind: 'legion', name: '아포칼립스' }
  const characters = Array.from({ length: 18 }, (_, index) => ({
    ...firstCharacter,
    characterId: `pending-${index + 1}`,
    characterName: `캐릭터${String(index + 1).padStart(2, '0')}`,
    fame: 100_000 - index
  }))
  const changes: unknown[] = []
  let refreshed = false

  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({ adventureName: initialAdventure.adventureName, characters })
    ),
    http.get(`${adventurePath}/31/weekly`, () => {
      const weekly = characters.map((character) => {
        const weeklyClears = refreshed && character.characterId === 'pending-1' ? [clear] : []

        return { ...character, weeklyClears }
      })

      return HttpResponse.json({
        adventureName: initialAdventure.adventureName,
        clearNames: [clear],
        characters: weekly
      })
    }),
    http.post(`${adventurePath}/31/refresh`, () => HttpResponse.json({ accepted: true })),
    http.get(`${adventurePath}/31/refresh`, () => {
      refreshed = true

      return HttpResponse.json({ pending: false })
    }),
    http.post(`${adventurePath}/31/characters`, async ({ request }) => {
      changes.push(await request.json())

      return new HttpResponse(null, { status: 204 })
    })
  )

  await open('/adventures')
  await clickText('main button', '필터')
  await chooseSelectOption('클리어 여부', '미완료 있음')
  await click('main [aria-label="상태 일괄 변경"]')
  await click('main [aria-label="캐릭터01 선택"]')
  await click('main [aria-label="캐릭터02 선택"]')
  await clickText('main nav[aria-label="페이지"] button', '2')
  await click('main [aria-label="캐릭터18 선택"]')
  await shown('3명 선택')
  await clickText('main header button', '갱신')
  await act(async () => {
    await vi.waitFor(() => expect(refreshed).toBe(true))
  })
  await shown('17 / 18명')
  expect(main().textContent).toContain('2명 선택')

  await clickText('main button', '제거')
  await shown('2명 변경됨')
  await clickText('main button', '저장')
  await shown('캐릭터 상태를 저장했습니다.')
  expect(changes).toEqual([
    {
      accountId: '1',
      targets: [
        { serverId: firstCharacter.serverId, characterId: 'pending-2' },
        { serverId: firstCharacter.serverId, characterId: 'pending-18' }
      ],
      visibility: 'removed'
    }
  ])
})

it('내 모험단에서 검색과 복합 필터를 적용하고 정보 없음과 미완료를 구분하며 초기화로 저장 순서를 복원한다', async () => {
  const [sampleA, sampleB, sampleC, sampleD] = storyAdventureWeekly.characters
  const allClears = storyAdventureWeekly.clearNames
  const oneClear = [allClears[0]!]
  const charA = {
    ...sampleA!,
    characterId: 'f-a',
    characterName: '검사알파',
    jobName: '귀검사(남)',
    role: 'dealer' as const,
    fame: 60_000,
    score: { calculator: 'equipment' as const, value: 10_000, approximate: null },
    adventureName: initialAdventure.adventureName,
    visible: true
  }
  const charB = {
    ...sampleB!,
    characterId: 'f-b',
    characterName: '버퍼베타',
    jobName: '프리스트(여)',
    role: 'buffer' as const,
    fame: 70_000,
    score: { calculator: 'buff' as const, value: 30_000, approximate: null },
    adventureName: initialAdventure.adventureName,
    visible: true
  }
  const charC = {
    ...sampleC!,
    characterId: 'f-c',
    characterName: '검사감마',
    jobName: '귀검사(남)',
    role: 'dealer' as const,
    fame: 55_000,
    score: { calculator: 'equipment' as const, value: 20_000, approximate: null },
    adventureName: initialAdventure.adventureName,
    visible: true
  }
  const charD = {
    ...sampleD!,
    characterId: 'f-d',
    characterName: '검사델타',
    jobName: '귀검사(남)',
    role: 'dealer' as const,
    fame: 75_000,
    score: { calculator: 'equipment' as const, value: 40_000, approximate: null },
    adventureName: initialAdventure.adventureName,
    visible: true
  }
  const savedOrder = [charC, charA, charD, charB]
  const requestsAfterLoad: string[] = []
  let loaded = false
  let failWeekly = false

  server.use(
    http.get(adventurePath, ({ request }) => {
      if (loaded) {
        requestsAfterLoad.push(request.url)
      }

      return HttpResponse.json({ adventures: [initialAdventure] })
    }),
    http.get(`${adventurePath}/31/characters`, ({ request }) => {
      if (loaded) {
        requestsAfterLoad.push(request.url)
      }

      return HttpResponse.json({
        adventureName: initialAdventure.adventureName,
        characters: savedOrder,
        customOrder: true
      })
    }),
    http.get(`${adventurePath}/31/weekly`, ({ request }) => {
      if (loaded) {
        requestsAfterLoad.push(request.url)
      }

      if (failWeekly) {
        return fail(500)
      }

      // charD는 주간 응답에서 빠져 weeklyClears가 null(정보 없음)로 남는다.

      return HttpResponse.json({
        adventureName: initialAdventure.adventureName,
        clearNames: allClears,
        characters: [
          { ...charA, weeklyClears: allClears },
          { ...charB, weeklyClears: oneClear },
          { ...charC, weeklyClears: [] }
        ]
      })
    }),
    http.post(`${adventurePath}/:adventureId/characters/order`, ({ request }) => {
      requestsAfterLoad.push(`POST ${request.url}`)

      return new HttpResponse(null, { status: 204 })
    })
  )

  await open('/adventures?adventureId=%2231%22')
  await shown('검사델타')
  loaded = true

  const names = () => [...main().querySelectorAll('tbody tr a')].map((a) => a.textContent)
  const searchInput = () =>
    main().querySelector<HTMLInputElement>('input[aria-label="캐릭터 검색"]')!

  expect(names()).toEqual(['검사감마', '검사알파', '검사델타', '버퍼베타'])

  await setInputValue(searchInput(), '검사')
  expect(names()).toEqual(['검사감마', '검사알파', '검사델타'])

  await click('main [aria-label="상태 일괄 변경"]')
  await click('main [aria-label="검사알파 선택"]')
  await click('main [aria-label="검사감마 선택"]')
  await shown('2명 선택')
  await clickText('main button', '필터')
  await chooseSelectOption('클리어 여부', '미완료 있음')
  expect(names()).toEqual(['검사감마'])
  expect(main().textContent).not.toContain('명 선택')

  await chooseSelectOption('클리어 여부', '정보 없음')
  expect(names()).toEqual(['검사델타'])

  await chooseSelectOption('클리어 여부', '전체')
  expect(names()).toEqual(['검사감마', '검사알파', '검사델타'])

  expect(document.querySelector('[role="dialog"] [aria-label="직업"]')).toBeNull()
  await chooseSelectOption('역할', '딜러')
  const minFameInput = document.querySelector<HTMLInputElement>(
    '[role="dialog"] [role="spinbutton"]'
  )!
  await setInputValue(minFameInput, '60000')
  expect(minFameInput.value).toBe('60,000')
  expect(names()).toEqual(['검사알파', '검사델타'])

  await setInputValue(searchInput(), '없는캐릭터')
  expect(main().textContent).toContain('조건에 맞는 캐릭터가 없습니다.')
  expect(main().querySelector('[role="alert"]')).toBeNull()

  await setInputValue(searchInput(), '검사')
  expect(names()).toEqual(['검사알파', '검사델타'])
  const fameSort = [...main().querySelectorAll<HTMLButtonElement>('thead button')].find((b) =>
    b.getAttribute('aria-label')?.startsWith('명성 정렬')
  )!
  await act(async () => fameSort.click())
  expect(fameSort.getAttribute('aria-label')).toBe('명성 정렬, 1순위 내림차순')
  expect(names()).toEqual(['검사델타', '검사알파'])

  await resetRoster()
  expect(searchInput().value).toBe('')
  expect(fameSort.getAttribute('aria-label')).toBe('명성 정렬')
  expect(names()).toEqual(['검사감마', '검사알파', '검사델타', '버퍼베타'])
  expect(requestsAfterLoad).toEqual([])

  failWeekly = true
  await act(async () => root.unmount())
  root = createRoot(container)
  await open('/adventures?adventureId=%2231%22')
  await shown('주간 현황을 조회하지 못했습니다.')
  expect(main().querySelector('[role="alert"]')?.textContent).toContain(
    '주간 현황을 조회하지 못했습니다.'
  )
  await clickText('main button', '필터')
  await chooseSelectOption('클리어 여부', '미완료 있음')
  expect(main().textContent).toContain('조건에 맞는 캐릭터가 없습니다.')
  await chooseSelectOption('클리어 여부', '정보 없음')
  expect(names()).toEqual(['검사감마', '검사알파', '검사델타', '버퍼베타'])
})

it('전체 보기 필터가 통합 목록과 모험단별 그룹에 공통으로 적용되고 계정 전환 시 초기화된다', async () => {
  const second = { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
  const third = { ...initialAdventure, adventureId: '33', adventureName: '모험단3' }
  const firstChar = {
    ...roster[0]!,
    characterId: 'g-1',
    characterName: '파이터일',
    jobName: '격투가(남)',
    role: 'dealer' as const,
    adventureName: initialAdventure.adventureName
  }
  const secondChar = {
    ...roster[1]!,
    characterId: 'g-2',
    characterName: '프리스트이',
    jobName: '프리스트(여)',
    role: 'buffer' as const,
    adventureName: second.adventureName
  }
  const nextAccountChar = {
    ...roster[0]!,
    characterId: 'g-3',
    characterName: '다음계정캐릭터',
    adventureName: third.adventureName
  }
  const firstClear = storyAdventureWeekly.clearNames[0]!
  const secondClear = storyAdventureWeekly.clearNames[1]!

  server.use(
    http.get(adventurePath, ({ request }) => {
      const id = request.headers.get(accessHeader)

      return HttpResponse.json({ adventures: id === '1' ? [initialAdventure, second] : [third] })
    }),
    http.get(`${adventurePath}/:adventureId/characters`, ({ params }) => {
      const id = String(params.adventureId)
      if (id === '31') {
        return HttpResponse.json({
          adventureName: initialAdventure.adventureName,
          characters: [firstChar]
        })
      }

      if (id === '32') {
        return HttpResponse.json({ adventureName: second.adventureName, characters: [secondChar] })
      }

      return HttpResponse.json({
        adventureName: third.adventureName,
        characters: [nextAccountChar]
      })
    }),
    http.get(`${adventurePath}/:adventureId/weekly`, ({ params }) => {
      if (params.adventureId === '31') {
        return HttpResponse.json({
          adventureName: initialAdventure.adventureName,
          clearNames: [firstClear, secondClear],
          characters: [{ ...firstChar, weeklyClears: [firstClear] }]
        })
      }

      if (params.adventureId === '32') {
        return HttpResponse.json({
          adventureName: second.adventureName,
          clearNames: [firstClear],
          characters: [{ ...secondChar, weeklyClears: [firstClear] }]
        })
      }

      return HttpResponse.json({
        adventureName: third.adventureName,
        clearNames: [firstClear],
        characters: [{ ...nextAccountChar, weeklyClears: [firstClear] }]
      })
    })
  )

  await open('/adventures?adventureId=all')
  await shown('파이터일')
  await shown('프리스트이')
  expectRosterToolbar()

  await clickText('main button', '필터')
  await chooseSelectOption('클리어 여부', '모두 완료')
  expect(main().textContent).toContain('1 / 2명')
  expect([...main().querySelectorAll('tbody tr a')].map((a) => a.textContent)).toEqual([
    '프리스트이'
  ])
  await chooseSelectOption('클리어 여부', '전체')

  const searchInput = () =>
    main().querySelector<HTMLInputElement>('input[aria-label="캐릭터 검색"]')!
  await setInputValue(searchInput(), '파이터')
  expect([...main().querySelectorAll('tbody tr a')].map((a) => a.textContent)).toEqual(['파이터일'])

  await clickText('main button', '모험단별 그룹')
  const summaries = groupHeaderText()
  expect(summaries[0]).toContain('1 / 1명')
  expect(summaries[1]).toContain('0 / 1명')

  await resetRoster()
  expect(searchInput().value).toBe('')
  expect(groupHeaderText().every((text) => !text.includes('/'))).toBe(true)

  await click('main button[aria-label="캐릭터 열 고정 해제"]')
  const accountKey = 'dfragon:adventures:preferences:1'
  const grouped = localStorage.getItem(accountKey)
  expect(JSON.parse(grouped!)).toEqual({ adventureId: 'all', view: 'grouped' })
  await setInputValue(searchInput(), '파이터')
  account = { ...profile, id: '2', displayName: '프로필2' }
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  await shown('다음계정캐릭터')
  expect(searchInput().value).toBe('')
  expect(main().querySelector('[aria-label="캐릭터 열 고정"]')).not.toBeNull()
  expect(localStorage.getItem(accountKey)).toBe(grouped)
  expect(JSON.parse(localStorage.getItem(tableKey)!)).toEqual({
    version: 1,
    ownedRoster: { pinned: false, pageSize: 16, groupPageSize: 2 }
  })
  await resetRoster()
  expect(main().querySelector('[aria-label="캐릭터 열 고정 해제"]')).not.toBeNull()
  expect(localStorage.getItem(accountKey)).toBe(grouped)
  expect(localStorage.getItem(tableKey)).toBeNull()
})

it('숨긴 던전을 모두 완료 필터에서 빼고 개별, 통합, 그룹 표에 반영한다', async () => {
  const second = { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
  const diregie = { kind: 'raid', name: '디레지에 레이드' }
  const mikaela = { kind: 'raid', name: '무너진 성자 미카엘라' }
  const apocalypse = { kind: 'legion', name: '아포칼립스' }
  const clearNames = [diregie, mikaela, apocalypse]
  const partial = {
    ...firstCharacter,
    characterId: 'partial',
    characterName: '레이드캐릭터',
    fame: 100_000
  }
  const completed = Array.from({ length: 9 }, (_, index) => ({
    ...firstCharacter,
    characterId: `completed-${index}`,
    characterName: `완료캐릭터${index}`,
    fame: 99_000 - index
  }))
  const secondCharacter = {
    ...firstCharacter,
    adventureName: second.adventureName,
    characterId: 'second',
    characterName: '다른모험단캐릭터',
    fame: 90_000
  }
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure, second] })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({
        adventureName: initialAdventure.adventureName,
        characters: [partial, ...completed]
      })
    ),
    http.get(`${adventurePath}/32/characters`, () =>
      HttpResponse.json({ adventureName: second.adventureName, characters: [secondCharacter] })
    ),
    http.get(`${adventurePath}/31/weekly`, () =>
      HttpResponse.json({
        adventureName: initialAdventure.adventureName,
        clearNames,
        characters: [
          { ...partial, weeklyClears: [mikaela, apocalypse] },
          ...completed.map((character) => ({ ...character, weeklyClears: clearNames }))
        ]
      })
    ),
    http.get(`${adventurePath}/32/weekly`, () =>
      HttpResponse.json({
        adventureName: second.adventureName,
        clearNames: [diregie, mikaela],
        characters: [{ ...secondCharacter, weeklyClears: [mikaela] }]
      })
    )
  )

  async function toggleColumn(label: string): Promise<void> {
    await clickText('main button', '열 설정')
    const checkbox = [...document.querySelectorAll('[role="dialog"] label')]
      .find((entry) => entry.textContent === label)!
      .querySelector<HTMLElement>('[role="checkbox"]')!
    await act(async () => checkbox.click())
    await clickText('main button', '열 설정')
  }

  await open('/adventures?adventureId=all')
  await shown('11명')
  await shown('디레지에')
  await chooseSelectOption('페이지당 행 수', '8개씩', 'main')
  await clickText('main button', '필터')
  await chooseSelectOption('클리어 여부', '모두 완료')
  expect(main().textContent).toContain('9 / 11명')
  expect(main().querySelector('tbody')?.textContent).not.toContain(partial.characterName)
  await clickText('main button', '필터1')
  await clickText('main nav[aria-label="페이지"] button', '2')
  await click('main [aria-label="상태 일괄 변경"]')
  await click('main [aria-label="전체 선택"]')
  expect(main().textContent).toContain('9명 선택')

  await toggleColumn('상태')
  expect(main().querySelector('tbody')?.textContent).toContain('완료캐릭터8')
  expect(main().textContent).toContain('9명 선택')

  await toggleColumn('디레지에')
  expect(rosterHeadings()).not.toContain('디레지에')
  expect(main().textContent).toContain('11 / 11명')
  expect(main().querySelector('tbody')?.textContent).toContain(partial.characterName)
  expect(main().textContent).not.toContain('명 선택')
  await click('main [aria-label="전체 선택"]')
  expect(main().textContent).toContain('11명 선택')

  await clickText('main button', '모험단별 그룹')
  expect(groupHeaderText()[0]).toContain('10 / 10명')
  expect(groupHeaderText()[1]).toContain('1 / 1명')
  expect(main().querySelector(`${openGroupContentSelector} tbody`)?.textContent).toContain(
    partial.characterName
  )

  await toggleColumn('디레지에')
  expect(groupHeaderText()[0]).toContain('9 / 10명')
  expect(groupHeaderText()[1]).toContain('0 / 1명')
  expect(main().querySelector(`${openGroupContentSelector} tbody`)?.textContent).not.toContain(
    partial.characterName
  )

  await toggleColumn('디레지에')
  await clickText('[role="tab"]', initialAdventure.adventureName)
  await shown(partial.characterName)
  expect(rosterHeadings()).not.toContain('디레지에')
  await clickText('main button', '필터')
  await chooseSelectOption('클리어 여부', '모두 완료')
  expect(main().textContent).toContain('10 / 10명')
  expect(main().querySelector('tbody')?.textContent).toContain(partial.characterName)
  await clickText('main button', '필터1')

  await toggleColumn('디레지에')
  expect(rosterHeadings()).toContain('디레지에')
  expect(main().textContent).toContain('9 / 10명')
  expect(main().querySelector('tbody')?.textContent).not.toContain(partial.characterName)
})

it('같은 이름의 모험단도 ID로 구분해 필터 결과를 집계하고 캐릭터별로 공개를 변경한다', async () => {
  const firstAdv = {
    ...initialAdventure,
    adventureId: '31',
    adventureName: '동일모험단'
  }
  const secondAdv = {
    ...initialAdventure,
    adventureId: '32',
    adventureName: '동일모험단'
  }
  const charA = {
    ...firstCharacter,
    serverId: 'cain' as const,
    characterId: 'dup-a',
    characterName: '검사일',
    fame: 60_000,
    visible: true,
    adventureName: '동일모험단'
  }
  const charB = {
    ...firstCharacter,
    serverId: 'cain' as const,
    characterId: 'dup-b',
    characterName: '버퍼이',
    fame: null,
    visible: true,
    adventureName: '동일모험단'
  }
  const charC = {
    ...firstCharacter,
    serverId: 'siroco' as const,
    characterId: 'dup-c',
    characterName: '검사삼',
    fame: 80_000,
    visible: false,
    adventureName: '동일모험단'
  }
  const clearNames = storyAdventureWeekly.clearNames
  const visibilityPosts: { adventureId: string; body: unknown }[] = []

  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [firstAdv, secondAdv] })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({ adventureName: firstAdv.adventureName, characters: [charA, charB] })
    ),
    http.get(`${adventurePath}/32/characters`, () =>
      HttpResponse.json({ adventureName: secondAdv.adventureName, characters: [charC] })
    ),
    http.get(`${adventurePath}/:adventureId/weekly`, ({ params }) => {
      if (params.adventureId === '31') {
        return HttpResponse.json({
          adventureName: firstAdv.adventureName,
          clearNames,
          characters: [{ ...charA, weeklyClears: [clearNames[0]!] }]
        })
      }

      return HttpResponse.json({
        adventureName: secondAdv.adventureName,
        clearNames,
        characters: [{ ...charC, weeklyClears: clearNames }]
      })
    }),
    http.post(`${adventurePath}/:adventureId/characters`, async ({ params, request }) => {
      const body = await request.json()
      visibilityPosts.push({ adventureId: String(params.adventureId), body })

      return new HttpResponse(null, { status: 204 })
    })
  )

  await open('/adventures?adventureId=all')
  await shown('검사일')
  await shown('버퍼이')
  await shown('검사삼')

  expect(main().querySelector('tbody [aria-label$="클리어 상세"]')).toBeNull()
  expect(main().querySelector('table [aria-label="전체 선택"]')).toBeNull()
  await click('main [aria-label="상태 일괄 변경"]')
  expect(main().querySelector('table [aria-label="전체 선택"]')).not.toBeNull()
  const searchInput = () =>
    main().querySelector<HTMLInputElement>('input[aria-label="캐릭터 검색"]')!

  await click('main [aria-label="버퍼이 선택"]')
  await click('main [aria-label="검사일 선택"]')
  await shown('2명 선택')
  await setInputValue(searchInput(), '검사')
  expect(main().textContent).not.toContain('명 선택')
  await click('main [aria-label="전체 선택"]')
  await shown('2명 선택')
  await clickText('main button', '제거')
  await shown('2명 변경됨')
  expect(visibilityPosts).toEqual([])
  await clickText('main button', '저장')
  await shown('캐릭터 상태를 저장했습니다.')
  expect(visibilityPosts).toHaveLength(2)
  expect(visibilityPosts).toEqual(
    expect.arrayContaining([
      {
        adventureId: '31',
        body: {
          accountId: '1',
          targets: [{ serverId: 'cain', characterId: 'dup-a' }],
          visibility: 'removed'
        }
      },
      {
        adventureId: '32',
        body: {
          accountId: '1',
          targets: [{ serverId: 'siroco', characterId: 'dup-c' }],
          visibility: 'removed'
        }
      }
    ])
  )

  await clickText('main button', '모험단별 그룹')
  expect(main().querySelector('table [aria-label="전체 선택"]')).toBeNull()
  await click('main [aria-label="상태 일괄 변경"]')
  expect(main().querySelector('table [aria-label="전체 선택"]')).not.toBeNull()
  const summaries = groupHeaderText()
  expect(summaries).toHaveLength(2)
  expect(summaries[0]).toContain('1 / 2명')
  expect(summaries[0]).not.toContain('평균 명성')
  expect(summaries[0]).not.toContain('60,000')
  expect(summaries[1]).toContain('1 / 1명')
  expect(summaries[1]).not.toContain('평균 명성')
  expect(summaries[1]).not.toContain('80,000')

  const characterRows = [...main().querySelectorAll('tbody tr')]
  const charARow = characterRows.find((row) => row.textContent?.includes('검사일'))
  const charCRow = characterRows.find((row) => row.textContent?.includes('검사삼'))
  expect(charARow?.textContent).toContain('60,000')
  expect(charCRow?.textContent).toContain('80,000')

  await setInputValue(searchInput(), '버퍼')
  const bufferSummaries = groupHeaderText()
  expect(bufferSummaries[0]).toContain('1 / 2명')
  expect(bufferSummaries[0]).not.toContain('평균 명성')
  expect(bufferSummaries[1]).toContain('0 / 1명')
  expect(bufferSummaries[1]).not.toContain('평균 명성')

  await resetRoster()
  expect(searchInput().value).toBe('')
})

it('방문자 공개 목록에는 숨긴 캐릭터와 선택, 상세 펼침, 일괄 변경 버튼이 보이지 않는다', async () => {
  account = null
  server.use(
    http.get(`${API_BASE_URL}/public/adventures/by-name/:name`, () =>
      HttpResponse.json({ adventureId: '31', adventureName: '모험단1', hasVisibleCharacters: true })
    ),
    http.get(`${API_BASE_URL}/public/adventures/31/characters`, () =>
      HttpResponse.json({
        adventureId: '31',
        adventureName: '모험단1',
        characters: [firstCharacter]
      })
    )
  )

  await open('/?adventureName=모험단1')
  await vi.waitFor(() =>
    expect(document.querySelector('.adventure-roster-dialog')?.textContent).toContain(
      firstCharacter.characterName
    )
  )
  const dialog = document.querySelector('.adventure-roster-dialog')!
  expect(dialog.textContent).toContain(firstCharacter.characterName)
  expect(dialog.textContent).not.toContain(excludedCharacter.characterName)
  expect(dialog.querySelector('[role="checkbox"], input[type="checkbox"]')).toBeNull()
  expect(dialog.querySelector('button[aria-expanded]')).toBeNull()
  expect(dialog.textContent).not.toContain('갱신')
  expect(dialog.textContent).not.toContain('선택 공개')
  expect(dialog.textContent).not.toContain('선택 숨김')
})

it('통합 목록과 그룹의 열 변경, 그룹별 페이지 이동이나 정렬만 있어도 필터 옆에서 한 번에 초기화한다', async () => {
  const second = { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
  const changes = vi.fn(() => new HttpResponse(null, { status: 204 }))
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure, second] })),
    http.get(`${adventurePath}/:adventureId/characters`, ({ params }) => {
      const characters = Array.from({ length: 9 }, (_, index) => ({
        ...firstCharacter,
        characterId: `char-${params.adventureId}-${index}`,
        characterName: `캐릭터${params.adventureId}-${index}`
      }))

      return HttpResponse.json({ adventureName: '모험단', characters })
    }),
    http.get(`${adventurePath}/:adventureId/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
    http.post(`${adventurePath}/:adventureId/characters`, changes)
  )

  await open('/adventures?adventureId=all')
  await shown('캐릭터31-0')
  await shown('18명')
  for (const view of ['통합 목록', '모험단별 그룹']) {
    await clickText('main button', view)
    await click('main button[aria-label="캐릭터 열 고정 해제"]')
    await resetRoster()
    expect(main().querySelector('[aria-label="캐릭터 열 고정"]')).toBeNull()

    await clickText('main button', '열 설정')
    const visibility = [...document.querySelectorAll('[role="dialog"] label')]
      .find((label) => label.textContent === '상태')!
      .querySelector<HTMLElement>('[role="checkbox"]')!
    await act(async () => visibility.click())
    await clickText('main button', '열 설정')
    expect(rosterHeadings()).not.toContain('상태')
    await resetRoster()
    expect(rosterHeadings()).toContain('상태')
    expect(main().querySelector('[aria-label="캐릭터31-0 숨기기"]')).not.toBeNull()
  }

  expect(container.querySelectorAll(`${openGroupContentSelector} tbody tr`)).toHaveLength(9)
  await chooseSelectOption('페이지당 행 수', '8개씩', openGroupContentSelector)
  expect(container.querySelectorAll(`${openGroupContentSelector} tbody tr`)).toHaveLength(8)
  expect(rosterResetButtons()).toHaveLength(0)
  await clickText(`${openGroupContentSelector} nav[aria-label="페이지"] button`, '2')
  await shown('캐릭터31-8')
  await resetRoster()
  expect(main().textContent).toContain('캐릭터31-0')
  expect(main().textContent).not.toContain('캐릭터31-8')

  await click(`${openGroupContentSelector} button[aria-label="명성 정렬"]`)
  expect(rosterResetButtons()).toHaveLength(1)
  const firstToggle = groupToggles()[0]!
  const secondToggle = groupToggles()[1]!
  expect(firstToggle.getAttribute('aria-expanded')).toBe('true')
  expect(secondToggle.getAttribute('aria-expanded')).toBe('false')
  await act(async () => secondToggle.click())
  expect(firstToggle.getAttribute('aria-expanded')).toBe('true')
  expect(secondToggle.getAttribute('aria-expanded')).toBe('true')
  expect(groupHeaderButton(firstToggle, '관리')).toBeDefined()
  expect(groupHeaderButton(firstToggle, '열 설정')).toBeDefined()
  expect(groupHeaderButton(firstToggle, '정렬 해제')).toBeDefined()
  expect(groupHeaderButton(secondToggle, '열 설정')).toBeDefined()
  expect(groupHeaderButton(secondToggle, '정렬 해제')).toBeUndefined()

  await act(async () => firstToggle.click())
  expect(firstToggle.getAttribute('aria-expanded')).toBe('false')
  expect(secondToggle.getAttribute('aria-expanded')).toBe('true')
  expect(groupHeaderButton(firstToggle, '열 설정')).toBeUndefined()
  await act(async () => firstToggle.click())
  await act(async () => groupHeaderButton(firstToggle, '정렬 해제')!.click())
  expect(rosterResetButtons()).toHaveLength(0)
  await act(async () => secondToggle.click())
  await click(`${openGroupContentSelector} button[aria-label="명성 정렬"]`)
  await click(`${openGroupContentSelector} button[aria-label="캐릭터 열 고정 해제"]`)
  await resetRoster()
  expect(main().textContent).not.toContain('정렬 해제')
  expect(main().querySelectorAll('[aria-label="캐릭터 열 고정 해제"]')).toHaveLength(2)
  expect(changes).not.toHaveBeenCalled()
})

it('통합 목록은 기본 16명씩 표시하고 그룹 보기를 초기화해도 저장한 행 수를 유지한다', async () => {
  const firstAdv = { ...initialAdventure, adventureId: '31', adventureName: '모험단가' }
  const secondAdv = { ...initialAdventure, adventureId: '32', adventureName: '모험단나' }
  const thirdAdv = { ...initialAdventure, adventureId: '33', adventureName: '모험단다' }
  const makeChar = (index: number) => ({
    ...firstCharacter,
    serverId: 'cain' as const,
    characterId: `page-char-${index}`,
    characterName: `페이지캐릭터${String(index).padStart(2, '0')}`,
    fame: 100_000 - index * 100,
    visible: true,
    adventureName: firstAdv.adventureName
  })
  const firstAdvChars = Array.from({ length: 17 }, (_, idx) => makeChar(idx + 1))
  const secondAdvChars = [
    { ...makeChar(18), adventureName: secondAdv.adventureName, characterId: 'g2-char' }
  ]
  const thirdAdvChars = [
    { ...makeChar(19), adventureName: thirdAdv.adventureName, characterId: 'g3-char' }
  ]
  const visibilityPosts: { adventureId: string; body: unknown }[] = []

  server.use(
    http.get(adventurePath, () =>
      HttpResponse.json({ adventures: [firstAdv, secondAdv, thirdAdv] })
    ),
    http.get(`${adventurePath}/:adventureId/characters`, ({ params }) => {
      if (params.adventureId === '31') {
        return HttpResponse.json({
          adventureName: firstAdv.adventureName,
          characters: firstAdvChars
        })
      }

      if (params.adventureId === '32') {
        return HttpResponse.json({
          adventureName: secondAdv.adventureName,
          characters: secondAdvChars
        })
      }

      return HttpResponse.json({ adventureName: thirdAdv.adventureName, characters: thirdAdvChars })
    }),
    http.get(`${adventurePath}/:adventureId/weekly`, () =>
      HttpResponse.json({
        adventureName: '모험단',
        clearNames: storyAdventureWeekly.clearNames,
        characters: []
      })
    ),
    http.post(`${adventurePath}/:adventureId/characters`, async ({ params, request }) => {
      visibilityPosts.push({ adventureId: String(params.adventureId), body: await request.json() })

      return new HttpResponse(null, { status: 204 })
    })
  )

  await open('/adventures?adventureId=all')
  await shown('페이지캐릭터01')
  expect(main().querySelectorAll('tbody tr')).toHaveLength(16)
  expect(main().textContent).not.toContain('페이지캐릭터17')

  await click('main [aria-label="상태 일괄 변경"]')
  await click('main [aria-label="페이지캐릭터01 선택"]')
  await clickText('main nav[aria-label="페이지"] button', '2')
  await shown('페이지캐릭터17')
  expect(localStorage.getItem(tableKey)).toBeNull()
  expect(main().querySelectorAll('tbody tr')).toHaveLength(3)
  await click('main [aria-label="페이지캐릭터17 선택"]')
  await shown('2명 선택')
  await clickText('main button', '숨김')
  await shown('2명 변경됨')
  expect(visibilityPosts).toEqual([])
  await clickText('main button', '저장')
  await shown('캐릭터 상태를 저장했습니다.')
  expect(visibilityPosts).toEqual([
    {
      adventureId: '31',
      body: {
        accountId: '1',
        targets: [
          { serverId: 'cain', characterId: 'page-char-1' },
          { serverId: 'cain', characterId: 'page-char-17' }
        ],
        visibility: 'hidden'
      }
    }
  ])

  expect(localStorage.getItem(tableKey)).toBeNull()
  const other = {
    version: 1,
    equipment: { columnVisibility: { 하의: false } },
    rankings: { columnSizing: { score: 144 } }
  }
  localStorage.setItem(tableKey, JSON.stringify(other))
  await chooseSelectOption('페이지당 행 수', '24개씩', 'main')
  expect(main().querySelectorAll('tbody tr')).toHaveLength(19)
  expect(rosterResetButtons()).toHaveLength(0)
  await click('main button[aria-label="캐릭터 열 고정 해제"]')
  await clickText('main button', '모험단별 그룹')
  expect(groupToggles()).toHaveLength(2)
  expect(main().querySelector('nav[aria-label="모험단 페이지"]')?.textContent).toBe('이전12다음')
  const secondToggle = groupToggles().find((el) => el.textContent === '모험단나')!
  await act(async () => secondToggle.click())
  expect(secondToggle.getAttribute('aria-expanded')).toBe('true')
  expect(
    main().querySelector('nav[aria-label="모험단 페이지"] [aria-current="page"]')?.textContent
  ).toBe('1')

  await clickText('main nav[aria-label="모험단 페이지"] button', '2')
  expect(groupToggles()).toHaveLength(1)
  expect(main().textContent).toContain('모험단다')

  await chooseSelectOption('페이지당 모험단 수', '1개씩', 'main')
  await clickText('main nav[aria-label="모험단 페이지"] button', '2')
  expect(groupToggles()[0]?.textContent).toBe('모험단나')
  expect(groupToggles()[0]?.getAttribute('aria-expanded')).toBe('true')
  await chooseSelectOption('페이지당 모험단 수', '2개씩', 'main')
  expect(groupToggles()[1]?.textContent).toBe('모험단나')
  expect(groupToggles()[1]?.getAttribute('aria-expanded')).toBe('false')

  await chooseSelectOption('페이지당 모험단 수', '3개씩', 'main')
  const accountKey = 'dfragon:adventures:preferences:1'
  const grouped = localStorage.getItem(accountKey)
  expect(JSON.parse(localStorage.getItem(tableKey)!)).toEqual({
    ...other,
    ownedRoster: { pinned: false, pageSize: 24, groupPageSize: 3 }
  })
  await act(async () => root.render(null))
  await open('/adventures?adventureId=all')
  await shown('페이지캐릭터01')
  expect(groupToggles()).toHaveLength(3)
  expect(main().querySelector('[aria-label="캐릭터 열 고정"]')).not.toBeNull()
  await clickText('main button', '통합 목록')
  await vi.waitFor(() => expect(main().querySelectorAll('tbody tr')).toHaveLength(19))
  expect(main().querySelector('tbody tr[data-detail]')).toBeNull()
  expect(main().querySelector('[aria-label="페이지당 행 수"]')?.textContent).toContain('24개씩')
  expect(main().querySelector('[aria-label="캐릭터 열 고정"]')).not.toBeNull()
  await clickText('main button', '모험단별 그룹')
  await resetRoster()
  expect(localStorage.getItem(accountKey)).toBe(grouped)
  expect(JSON.parse(localStorage.getItem(tableKey)!)).toEqual({
    ...other,
    ownedRoster: { pinned: true, pageSize: 24, groupPageSize: 2 }
  })
  expect(main().querySelector('[aria-label="캐릭터 열 고정 해제"]')).not.toBeNull()
  expect(groupToggles()).toHaveLength(2)
  expect(
    main().querySelector('nav[aria-label="모험단 페이지"] [aria-current="page"]')?.textContent
  ).toBe('1')
})

async function sheetButton(label: string): Promise<void> {
  const button = await vi.waitFor(() => {
    const match = [
      ...document.querySelectorAll<HTMLButtonElement>('.bottom-sheet-panel button')
    ].find((item) => item.textContent?.trim() === label)
    expect(match?.disabled).toBe(false)

    return match!
  })
  await act(async () => button.click())
}

it('모바일 검색을 닫으면 검색어를 지우고 필터 시트에서 수치 열 없이도 정렬과 역할을 바꾼다', async () => {
  mobileViewport()
  const setWidth = observeRosterWidth()
  const characters = [
    { ...firstCharacter, role: 'dealer', fame: 110000 },
    {
      ...excludedCharacter,
      role: 'buffer',
      fame: 120000,
      score: { calculator: 'buff', value: 90000, approximate: null }
    }
  ]
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({ adventureName: '모험단1', characters, customOrder: true })
    ),
    http.get(`${adventurePath}/31/weekly`, () => HttpResponse.json(storyAdventureWeekly))
  )
  await open('/adventures')
  await shown(firstCharacter.characterName)
  await setWidth(374)
  const names = () => [...main().querySelectorAll('tbody tr a')].map((a) => a.textContent)
  const search = () => main().querySelector<HTMLInputElement>('input[aria-label="캐릭터 검색"]')
  expect(search()).toBeNull()
  await click('main button[aria-label="캐릭터 검색"]')
  await setInputValue(search()!, firstCharacter.characterName)
  expect(names()).toEqual([firstCharacter.characterName])
  await click('main button[aria-label="검색 닫기"]')
  expect(search()).toBeNull()
  const initial = characters.map((character) => character.characterName)
  expect(names()).toEqual(initial)
  expect(rosterHeadings()).not.toContain('명성')
  expect(rosterHeadings()).not.toContain('점수')
  await clickText('main button', '필터')
  const pressedLabels = [
    ...document.querySelectorAll('.bottom-sheet-panel [aria-pressed="true"]')
  ].map((node) => node.textContent?.trim())
  expect(pressedLabels).toEqual(['기본순', '전체', '전체'])
  await sheetButton('명성순')
  expect(names()).toEqual(initial.toReversed())
  await sheetButton('점수순')
  expect(names()).toEqual(initial)
  await sheetButton('버퍼')
  expect(names()).toEqual([excludedCharacter.characterName])
  expect(document.querySelector('.bottom-sheet-footer')?.textContent).toContain('1명 보기')
  await sheetButton('초기화')
  expect(names()).toEqual(initial)
  await sheetButton('2명 보기')
  await vi.waitFor(() => expect(document.querySelector('.bottom-sheet-panel')).toBeNull())
})

it('모바일 열 설정에서 캐릭터 열 고정, 표시, 순서를 조정하고 열 설정만 초기화한다', async () => {
  mobileViewport()
  const setWidth = observeRosterWidth()
  await openWeeklyRoster()
  await setWidth(374)
  expect(main().querySelector('col')?.style.width).toBe('176px')
  expect(rosterHeadings().slice(0, 4)).toEqual(['캐릭터', '디레지에', '미카엘라', '아포칼립스'])
  await clickText('main button', '필터')
  await sheetButton('명성순')
  await sheetButton('딜러')
  await act(async () =>
    document.querySelector<HTMLButtonElement>('.bottom-sheet-footer .btn-primary')!.click()
  )
  await vi.waitFor(() => expect(document.querySelector('.bottom-sheet-panel')).toBeNull())
  expect(main().textContent).toContain('명성순')
  expect(main().textContent).toContain('필터1')
  await clickText('main button', '열 설정')
  const sheet = document.querySelector<HTMLElement>('.bottom-sheet-panel')!
  const pin = sheet.querySelector<HTMLElement>('[role="switch"][aria-label="캐릭터 열 고정"]')!
  expect(pin.getAttribute('aria-checked')).toBe('true')
  expect(sheet.querySelector('[aria-label$="열 너비 늘리기"]')).toBeNull()
  await act(async () => pin.click())
  expect(main().querySelector('th[data-pinned]')).toBeNull()
  const move = sheet.querySelector<HTMLButtonElement>('[aria-label="미카엘라 열 위로 이동"]')!
  await act(async () => move.click())
  expect(rosterHeadings().slice(1, 3)).toEqual(['미카엘라', '디레지에'])
  const status = [...sheet.querySelectorAll('label')].find((label) => label.textContent === '상태')!
  await act(async () => status.querySelector<HTMLElement>('[role="checkbox"]')!.click())
  expect(rosterHeadings()).not.toContain('상태')
  await sheetButton('초기화')
  expect(pin.getAttribute('aria-checked')).toBe('true')
  expect(rosterHeadings()).toEqual(['캐릭터', '디레지에', '미카엘라', '아포칼립스', '상태'])
  await sheetButton('적용')
  await vi.waitFor(() => expect(document.querySelector('.bottom-sheet-panel')).toBeNull())
  expect(main().textContent).toContain('명성순')
  expect(main().textContent).toContain('필터1')
})

it('모바일 설정에서 전체 선택과 순서 변경을 취소하고 다시 저장하면 실패한 순서만 재시도한다', async () => {
  mobileViewport()
  const second = { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
  let adventures = [initialAdventure, second]
  let characters = roster
  const posts: unknown[] = []
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({ adventureName: '모험단1', characters })
    ),
    http.get(`${adventurePath}/31/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
    http.post(`${adventurePath}/31/characters`, async ({ request }) => {
      posts.push(await request.json())
      characters = characters.map((row) => ({ ...row, visibility: 'removed', visible: false }))

      return new HttpResponse(null, { status: 204 })
    }),
    http.post(`${adventurePath}/31/characters/order`, async ({ request }) => {
      posts.push(await request.json())
      characters = characters.toReversed()

      return new HttpResponse(null, { status: 204 })
    }),
    http.post(`${adventurePath}/order`, async ({ request }) => {
      posts.push(await request.json())
      if (posts.length === 3) {
        return fail(500)
      }
      adventures = [second, initialAdventure]

      return new HttpResponse(null, { status: 204 })
    })
  )
  await open('/adventures?adventureId=%2231%22&panel=settings')
  await shown(firstCharacter.characterName)
  const bar = () => main().querySelector('.roster-visibility-actions[data-dirty]')
  const cards = () =>
    [...main().querySelectorAll('ul[aria-label="캐릭터 관리"] li a')].map(
      (link) => link.textContent
    )
  const initial = roster.map((row) => row.characterName)
  expect(bar()).toBeNull()
  await click('main button[aria-label="모험단 탭 순서"]')
  async function edit(): Promise<void> {
    await click('main [aria-label="전체 선택"]')
    await shown('2명 선택')
    await clickText('main button', '제거')
    expect(main().querySelectorAll('li[data-visibility="removed"]')).toHaveLength(2)
    await click(`main [aria-label="${firstCharacter.characterName} 최하단으로"]`)
    await click('main [aria-label="모험단2 위로"]')
    expect(cards()).toEqual(initial.toReversed())
    expect(bar()?.textContent).toBe('4건 변경됨취소저장')
  }
  await edit()
  await clickText('main button', '취소')
  expect(cards()).toEqual(initial)
  expect(bar()).toBeNull()
  await edit()
  expect(posts).toEqual([])
  await clickText('main button', '저장')
  await shown('요청을 처리하지 못했습니다.')
  expect(bar()?.textContent).toBe('1건 변경됨취소저장')
  await clickText('main button', '저장')
  await vi.waitFor(() => expect(bar()).toBeNull())
  const order = { accountId: '1', adventureIds: ['32', '31'] }
  expect(posts).toEqual([
    { accountId: '1', visibility: 'removed', targets: [firstTarget, secondTarget] },
    { accountId: '1', characters: [secondTarget, firstTarget] },
    order,
    order
  ])
})

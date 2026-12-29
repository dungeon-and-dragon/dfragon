// @vitest-environment jsdom
import { onlineManager } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AccountSessionProvider } from '#entities/account'
import { AdventureLink } from '#widgets/character-table'
import { storyAdventureWeekly } from '#pages/weekly/api/adventure.fixture'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { IsolatedBroadcastChannel } from '#testing/test-support/isolated-broadcast-channel'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { TODAY_GRADE_URL } from '#widgets/global-bar/api/today-grade.handlers'
import { getRouter } from './router'

vi.mock('#app/RootDocument', () => ({
  RootDocument: ({ children }: { children: React.ReactNode }) => children
}))

const account = { id: '1', displayName: '프로필1', username: 'profile1', avatarUrl: null }
const ownerRecord = {
  adventureId: '31',
  adventureName: '같은 이름',
  color: 'blue',
  needsVerification: false,
  defaultVisible: false,
  defaultWeekly: true
}
const weekly = storyAdventureWeekly.characters[0]!
const publicCharacter = {
  serverId: weekly.serverId,
  characterId: weekly.characterId,
  characterName: '공개캐릭터',
  jobName: weekly.jobName,
  jobGrowName: weekly.jobGrowName,
  jobId: weekly.jobId,
  jobGrowId: weekly.jobGrowId,
  score: weekly.score,
  fame: weekly.fame,
  role: weekly.role,
  level: weekly.level
}
let container: HTMLDivElement
let root: Root
let identity: typeof account | null

beforeEach(() => {
  identity = null
  onlineManager.setOnline(true)
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('BroadcastChannel', IsolatedBroadcastChannel)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  server.use(
    http.get(TODAY_GRADE_URL, () =>
      HttpResponse.json({ percent: 85, expiresAt: new Date(Date.now() + 60_000).toISOString() })
    ),
    http.get(`${API_BASE_URL}/auth/session`, () => HttpResponse.json({ account: identity }))
  )
})

afterEach(async () => {
  await act(async () => root.unmount())
  onlineManager.setOnline(true)
  container.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function restored(): PageTransitionEvent {
  return new PageTransitionEvent('pageshow', { persisted: true })
}

async function openSearch(): Promise<void> {
  server.use(
    http.get(`${API_BASE_URL}/public/adventures/by-name/:name`, () =>
      HttpResponse.json({
        adventureId: '31',
        adventureName: '같은 이름',
        hasVisibleCharacters: true
      })
    )
  )
  window.history.replaceState(null, '', '/?adventureName=같은%20이름')
  const router = getRouter()
  await act(async () => root.render(<RouterProvider router={router} />))
}

it('공개 캐릭터만 보여 주고 오프라인으로 복귀하면 직전 공개 카드를 숨긴다', async () => {
  let characters = [publicCharacter]
  let reads = 0
  server.use(
    http.get(`${API_BASE_URL}/public/adventures/31/characters`, () => {
      reads++

      return HttpResponse.json({ adventureId: '31', adventureName: '같은 이름', characters })
    })
  )
  await openSearch()

  await vi.waitFor(() =>
    expect(document.querySelector('.adventure-roster-dialog ul')?.textContent).toContain(
      publicCharacter.characterName
    )
  )
  const dialog = () => document.querySelector('.adventure-roster-dialog')!

  expect(dialog().querySelector('h2')?.textContent).toBe('같은 이름')
  expect(dialog().querySelector('.section-title-count')).toBeNull()
  expect(dialog().textContent).not.toContain('주간 현황')
  expect(dialog().textContent).not.toContain('로그인')
  expect(dialog().querySelector('a[href*="/owned/"]')).toBeNull()

  characters = []
  await act(async () => {
    onlineManager.setOnline(false)
    window.dispatchEvent(restored())
  })
  await vi.waitFor(() =>
    expect(dialog().querySelector('[role="status"]')?.textContent).toBe('받는 중')
  )
  expect(dialog().textContent).not.toContain(publicCharacter.characterName)
  expect(reads).toBe(1)

  await act(async () => onlineManager.setOnline(true))
  await vi.waitFor(() => expect(dialog().textContent).toContain('공개 캐릭터가 없습니다.'))
  expect(dialog().textContent).not.toContain(publicCharacter.characterName)
  expect(reads).toBe(2)
})

it('검색 화면을 복원하면 세션을 확인하는 동안 이전 카드를 숨기고 공개 목록을 한 번 다시 읽는다', async () => {
  const url = `${API_BASE_URL}/public/adventures/31/characters`
  let characters = [publicCharacter]
  server.use(
    http.get(url, () =>
      HttpResponse.json({ adventureId: '31', adventureName: '같은 이름', characters })
    )
  )
  await openSearch()
  await vi.waitFor(() => expect(document.body.textContent).toContain(publicCharacter.characterName))

  characters = []
  // MSW 처리 전에 취소된 요청도 센다.
  const transport = vi.spyOn(globalThis, 'fetch')
  const rosterRequests = () =>
    transport.mock.calls.filter(
      ([input]) => (input instanceof Request ? input.url : String(input)) === url
    )
  const session = Promise.withResolvers<void>()
  server.use(
    http.get(`${API_BASE_URL}/auth/session`, async () => {
      await session.promise

      return HttpResponse.json({ account: null })
    })
  )

  try {
    await act(async () => window.dispatchEvent(restored()))
    await vi.waitFor(() => expect(container.textContent).toContain('모험단을 찾는 중입니다.'))
    expect(document.body.textContent).not.toContain(publicCharacter.characterName)
    expect(rosterRequests()).toHaveLength(0)
  } finally {
    session.resolve()
  }

  await vi.waitFor(() => expect(document.body.textContent).toContain('공개 캐릭터가 없습니다.'))
  expect(rosterRequests()).toHaveLength(1)
})

it('검색으로 열면 현재 캐릭터 표시 없이 응답 순서대로 첫 12명을 보여 준다', async () => {
  const lowerFame = {
    ...publicCharacter,
    characterId: 'lower',
    characterName: '첫 캐릭터',
    fame: 1000
  }
  const higherFame = {
    ...publicCharacter,
    characterId: 'higher',
    characterName: '둘째 캐릭터',
    fame: 9999
  }
  server.use(
    http.get(`${API_BASE_URL}/public/adventures/31/characters`, () => {
      const others = Array.from({ length: 11 }, (_, i) => ({
        ...publicCharacter,
        characterId: `other-${i}`,
        characterName: `나머지${i + 1}`
      }))

      return HttpResponse.json({
        adventureId: '31',
        adventureName: '같은 이름',
        characters: [lowerFame, higherFame, ...others]
      })
    })
  )

  await openSearch()
  const names = () =>
    [...document.querySelectorAll('.adventure-roster-dialog li button .character-card-name')].map(
      (character) => character.textContent
    )

  await vi.waitFor(() =>
    expect(names()).toEqual([
      '첫 캐릭터',
      '둘째 캐릭터',
      ...Array.from({ length: 10 }, (_, i) => `나머지${i + 1}`)
    ])
  )
  expect(document.querySelector('.adventure-roster-dialog li button[aria-current]')).toBeNull()
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('.adventure-roster-dialog [aria-label="마지막 페이지"]')!
      .click()
  )
  expect(names()).toEqual(['나머지11'])
})

it('다른 모험단 응답은 보여 주지 않고 재시도하면 다시 조회한다', async () => {
  let id = '32'
  server.use(
    http.get(`${API_BASE_URL}/public/adventures/31/characters`, () =>
      HttpResponse.json({
        adventureId: id,
        adventureName: '같은 이름',
        characters: [publicCharacter]
      })
    )
  )
  await openSearch()
  await vi.waitFor(() =>
    expect(document.querySelector('.adventure-roster-dialog [role="alert"]')?.textContent).toBe(
      '캐릭터 목록을 불러오지 못했습니다'
    )
  )
  expect(document.body.textContent).not.toContain(publicCharacter.characterName)
  id = '31'
  await act(async () =>
    [...document.querySelectorAll<HTMLButtonElement>('.adventure-roster-dialog button')]
      .find((button) => button.textContent === '다시 시도')!
      .click()
  )
  await vi.waitFor(() =>
    expect(document.querySelector('.adventure-roster-dialog ul')?.textContent).toContain(
      publicCharacter.characterName
    )
  )
})

it.each([
  { action: '탭 복귀', visible: true },
  { action: '탭 복귀', visible: false },
  { action: '페이지 복원', visible: false }
])(
  '$action 후 팝업을 닫으면 새 모험단 버튼이나 이름에 초점을 돌린다 (공개 캐릭터 있음 $visible)',
  async ({ action, visible }) => {
    const affiliation = { adventureId: '31', adventureName: '같은 이름' }
    const next = Promise.withResolvers<void>()
    let checking = false
    server.use(
      http.get(`${API_BASE_URL}/public/adventures/by-character/cain/first`, async () => {
        if (checking) {
          await next.promise
        }

        return HttpResponse.json({ ...affiliation, hasVisibleCharacters: !checking || visible })
      }),
      http.get(`${API_BASE_URL}/public/adventures/31/characters`, () =>
        HttpResponse.json({
          ...affiliation,
          characters: checking && !visible ? [] : [publicCharacter]
        })
      )
    )
    await act(async () =>
      root.render(
        <TestQueryClient>
          <TestRouter>
            <AccountSessionProvider>
              <AdventureLink
                name={affiliation.adventureName}
                serverId="cain"
                characterId="first"
                eager
              />
            </AccountSessionProvider>
          </TestRouter>
        </TestQueryClient>
      )
    )
    const trigger = () =>
      container.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')
    await vi.waitFor(() => expect(trigger()).not.toBeNull())
    const opener = trigger()!
    opener.focus()
    await act(async () => opener.click())
    const dialog = () => document.querySelector('.adventure-roster-dialog')
    await vi.waitFor(() => expect(dialog()?.textContent).toContain(publicCharacter.characterName))

    checking = true
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    try {
      await act(async () => {
        if (action === '탭 복귀') {
          document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
        } else {
          window.dispatchEvent(restored())
        }
      })
      await vi.waitFor(() => expect(trigger()).toBeNull())
    } finally {
      next.resolve()
    }

    if (visible) {
      await vi.waitFor(() => expect(trigger()).not.toBeNull())
    } else {
      await vi.waitFor(() => expect(dialog()?.textContent).toContain('공개 캐릭터가 없습니다.'))
      expect(dialog()?.textContent).not.toContain(publicCharacter.characterName)
    }
    await act(async () =>
      dialog()!.querySelector<HTMLButtonElement>('[aria-label="닫기"]')!.click()
    )
    expect(dialog()).toBeNull()
    if (visible) {
      expect(document.activeElement).toBe(trigger())
    } else {
      expect(container.contains(document.activeElement)).toBe(true)
      expect(document.activeElement?.textContent).toBe(affiliation.adventureName)
    }
  }
)

it('동명이인 모험단 링크는 캐릭터에서 확인한 ID를 사용하고, 숨긴 모험단은 소유 계정에서만 관리 링크가 생긴다', async () => {
  let secondVisible = true
  const ownerReads: (string | null)[] = []
  server.use(
    http.get(`${API_BASE_URL}/public/adventures/by-character/cain/first`, () =>
      HttpResponse.json({
        adventureId: '31',
        adventureName: '같은 이름',
        hasVisibleCharacters: false
      })
    ),
    http.get(`${API_BASE_URL}/public/adventures/by-character/cain/second`, () =>
      HttpResponse.json({
        adventureId: '32',
        adventureName: '같은 이름',
        hasVisibleCharacters: secondVisible
      })
    ),
    http.get(`${API_BASE_URL}/public/adventures/32/characters`, () =>
      HttpResponse.json({
        adventureId: '32',
        adventureName: '같은 이름',
        characters: [publicCharacter]
      })
    ),
    http.get(`${API_BASE_URL}/account/adventures`, ({ request }) => {
      const accountId = request.headers.get('X-DFragon-Account-Id')
      ownerReads.push(accountId)
      const adventures = accountId === '1' ? [ownerRecord] : [{ ...ownerRecord, adventureId: '32' }]

      return HttpResponse.json({ adventures })
    })
  )
  await act(async () =>
    root.render(
      <TestQueryClient>
        <TestRouter>
          <AccountSessionProvider>
            <div id="first">
              <AdventureLink name="같은 이름" serverId="cain" characterId="first" eager />
            </div>
            <div id="second">
              <AdventureLink name="같은 이름" serverId="cain" characterId="second" eager />
            </div>
          </AccountSessionProvider>
        </TestRouter>
      </TestQueryClient>
    )
  )
  const first = container.querySelector('#first')!
  const second = container.querySelector('#second')!
  const trigger = () => second.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')
  await vi.waitFor(() => expect(trigger()?.textContent).toBe('같은 이름'))
  expect(first.textContent).toBe('같은 이름')
  expect(first.querySelector('a, button')).toBeNull()
  await act(async () => trigger()!.click())
  await vi.waitFor(() =>
    expect(document.querySelector('.adventure-roster-dialog ul')?.textContent).toContain(
      publicCharacter.characterName
    )
  )
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('.adventure-roster-dialog [aria-label="닫기"]')!
      .click()
  )
  expect(document.querySelector('.adventure-roster-dialog')).toBeNull()

  identity = account
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  await vi.waitFor(() =>
    expect(
      new URL(first.querySelector('a')?.getAttribute('href') ?? '', window.location.origin).pathname
    ).toBe('/adventures')
  )
  expect(first.querySelector('a')?.getAttribute('href')).toContain('31')
  expect(first.querySelector('a')?.hasAttribute('target')).toBe(false)

  identity = { ...account, id: '2' }
  secondVisible = false
  await act(async () => {
    onlineManager.setOnline(false)
    window.dispatchEvent(restored())
  })
  await vi.waitFor(() => expect(second.querySelector('a, button')).toBeNull())
  expect(first.querySelector('a, button')).toBeNull()
  await act(async () => onlineManager.setOnline(true))
  await vi.waitFor(() =>
    expect(second.querySelector('a')?.getAttribute('href')).toMatch(
      /^\/adventures\?adventureId=.*32/
    )
  )
  expect(ownerReads).toContain('2')
  expect(first.querySelector('a, button')).toBeNull()
})

it('새 탭 옵션을 지정한 소유 모험단 링크는 관리 화면을 새 탭에 연다', async () => {
  identity = account
  server.use(
    http.get(`${API_BASE_URL}/public/adventures/by-character/cain/first`, () =>
      HttpResponse.json({
        adventureId: ownerRecord.adventureId,
        adventureName: ownerRecord.adventureName,
        hasVisibleCharacters: true
      })
    ),
    http.get(`${API_BASE_URL}/account/adventures`, () =>
      HttpResponse.json({ adventures: [ownerRecord] })
    )
  )
  await act(async () =>
    root.render(
      <TestQueryClient>
        <TestRouter>
          <AccountSessionProvider>
            <AdventureLink
              name="같은 이름"
              serverId="cain"
              characterId="first"
              eager
              openInNewTab
            />
          </AccountSessionProvider>
        </TestRouter>
      </TestQueryClient>
    )
  )

  const link = () => container.querySelector<HTMLAnchorElement>('a[href^="/adventures?"]')
  await vi.waitFor(() => expect(link()?.target).toBe('_blank'))
  expect(new URL(link()!.href).searchParams.get('adventureId')).toBe(JSON.stringify('31'))
  expect(link()?.relList.contains('noopener')).toBe(true)
  expect(link()?.relList.contains('noreferrer')).toBe(true)
})

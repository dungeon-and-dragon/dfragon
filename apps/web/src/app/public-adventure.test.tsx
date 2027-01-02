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
  weeklyClears: weekly.weeklyClears,
  setupWarnings: [],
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
  localStorage.removeItem('dfragon:table-preferences')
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

const weeklyUrl = `${API_BASE_URL}/public/adventures/31/weekly`
const publicWeekly = {
  adventureId: '31',
  adventureName: '같은 이름',
  clearNames: storyAdventureWeekly.clearNames,
  characters: [publicCharacter]
}

it.each([false, true])(
  '통합 검색으로 다른 모험단의 공개 주간 표를 연다 (로그인 %s)',
  async (loggedIn) => {
    identity = loggedIn ? account : null
    server.use(
      http.get(`${API_BASE_URL}/account/adventures`, () =>
        HttpResponse.json({ adventures: [{ ...ownerRecord, adventureId: '32' }] })
      ),
      http.get(weeklyUrl, () => HttpResponse.json(publicWeekly))
    )
    await openSearch()
    await vi.waitFor(() =>
      expect(container.querySelector('main tbody')?.textContent).toContain(
        publicCharacter.characterName
      )
    )
    const url = new URL(window.location.href)
    expect(url.pathname).toBe('/adventures')
    expect(url.searchParams.get('publicAdventureId')).toBe(JSON.stringify('31'))
    expect(url.searchParams.get('adventureName')).toBe(publicWeekly.adventureName)
    expect(container.querySelector('main input[aria-label="모험단 이름"]') !== null).toBe(!loggedIn)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(container.querySelector('main')?.textContent).not.toContain('모험단 연동')
  }
)

it('비로그인 공개 주간 표에서 나벨과 베누스를 켜면 클리어 여부를 표시하고 열 설정을 저장한다', async () => {
  const nabel = { kind: 'raid', name: '만들어진 신 나벨' }
  const venus = { kind: 'legion', name: '베누스' }
  const clearNames = [...publicWeekly.clearNames, nabel, venus]
  const first = { ...publicCharacter, weeklyClears: [...publicWeekly.clearNames, nabel] }
  const second = {
    ...publicCharacter,
    characterId: 'complete-character',
    characterName: '모두완료캐릭터',
    weeklyClears: clearNames
  }
  server.use(
    http.get(weeklyUrl, () =>
      HttpResponse.json({ ...publicWeekly, clearNames, characters: [first, second] })
    )
  )

  const headings = () => [...container.querySelectorAll('thead th')].map((cell) => cell.textContent)
  const rows = () => container.querySelector('main tbody')?.textContent
  const clickButton = async (label: string) => {
    const button = [...container.querySelectorAll<HTMLButtonElement>('main button')].find(
      (item) => item.textContent?.trim() === label
    )!
    await act(async () => button.click())
  }

  await openSearch()
  await vi.waitFor(() => expect(rows()).toContain(first.characterName))
  expect(headings()).not.toContain('나벨')
  expect(headings()).not.toContain('베누스')

  await clickButton('열 설정')
  for (const label of ['나벨', '베누스']) {
    const checkbox = [...document.querySelectorAll('[role="dialog"] label')]
      .find((item) => item.textContent === label)!
      .querySelector<HTMLElement>('[role="checkbox"]')!
    expect(checkbox.getAttribute('aria-checked')).toBe('false')
    await act(async () => checkbox.click())
  }
  await clickButton('열 설정')
  expect(headings().slice(-2)).toEqual(['나벨', '베누스'])
  const firstCells = [...container.querySelectorAll('tbody tr:first-child td')]
  expect(firstCells.at(-2)?.querySelector('[aria-label="완료"]')).toBeInstanceOf(Element)
  expect(firstCells.at(-1)?.querySelector('[aria-label="미완료"]')).toBeInstanceOf(Element)

  await clickButton('필터')
  const clearFilter = document.querySelector<HTMLButtonElement>('button[aria-label="클리어 여부"]')!
  await act(async () => clearFilter.click())
  const completed = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
    (option) => option.textContent === '모두 완료'
  )!
  await act(async () => completed.click())
  expect(rows()).toContain(second.characterName)
  expect(rows()).not.toContain(first.characterName)

  await act(async () => root.unmount())
  root = createRoot(container)
  await openSearch()
  await vi.waitFor(() => expect(rows()).toContain(first.characterName))
  expect(rows()).toContain(second.characterName)
  expect(headings().slice(-2)).toEqual(['나벨', '베누스'])
})

it('오프라인에서 복원하면 직전 주간 표를 숨기고 연결 후 공개 여부를 다시 확인한다', async () => {
  let characters = [publicCharacter]
  let reads = 0
  server.use(
    http.get(weeklyUrl, () => {
      reads++

      return HttpResponse.json({ ...publicWeekly, characters })
    })
  )
  await openSearch()
  await vi.waitFor(() => expect(container.textContent).toContain(publicCharacter.characterName))

  characters = []
  await act(async () => {
    onlineManager.setOnline(false)
    window.dispatchEvent(restored())
  })
  await vi.waitFor(() => expect(container.textContent).toContain('모험단 조회 중'))
  expect(container.textContent).not.toContain(publicCharacter.characterName)
  expect(reads).toBe(1)

  await act(async () => onlineManager.setOnline(true))
  await vi.waitFor(() => expect(container.textContent).toContain('공개 캐릭터가 없습니다.'))
  expect(container.textContent).not.toContain(publicCharacter.characterName)
  expect(reads).toBe(2)
})

it('페이지 복원 후 세션을 확인하는 동안 이전 캐릭터를 숨기고 공개 주간 표를 한 번만 다시 읽는다', async () => {
  const read = vi.fn(() => HttpResponse.json(publicWeekly))
  server.use(http.get(weeklyUrl, read))
  await openSearch()
  await vi.waitFor(() => expect(container.textContent).toContain(publicCharacter.characterName))

  const session = Promise.withResolvers<void>()
  server.use(
    http.get(`${API_BASE_URL}/auth/session`, async () => {
      await session.promise

      return HttpResponse.json({ account: null })
    })
  )
  try {
    await act(async () => window.dispatchEvent(restored()))
    await vi.waitFor(() => expect(container.textContent).toContain('로그인 확인 중'))
    expect(container.textContent).not.toContain(publicCharacter.characterName)
    expect(read).toHaveBeenCalledTimes(1)
  } finally {
    session.resolve()
  }
  await vi.waitFor(() => expect(container.textContent).toContain(publicCharacter.characterName))
  expect(read).toHaveBeenCalledTimes(2)
})

it('다른 모험단 응답은 보여 주지 않고 재시도하면 다시 조회한다', async () => {
  let id = '32'
  server.use(http.get(weeklyUrl, () => HttpResponse.json({ ...publicWeekly, adventureId: id })))
  await openSearch()
  await vi.waitFor(() =>
    expect(container.querySelector('main [role="alert"]')?.textContent).toBe(
      '검색 응답을 확인하지 못했습니다. 다시 시도해 주세요.'
    )
  )
  expect(container.textContent).not.toContain(publicCharacter.characterName)
  id = '31'
  await act(async () =>
    [...container.querySelectorAll<HTMLButtonElement>('main button')]
      .find((button) => button.textContent === '다시 시도')!
      .click()
  )
  await vi.waitFor(() =>
    expect(container.querySelector('main tbody')?.textContent).toContain(
      publicCharacter.characterName
    )
  )
})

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
  const link = () => second.querySelector<HTMLAnchorElement>('a')
  await vi.waitFor(() => expect(link()?.textContent).toBe('같은 이름'))
  expect(first.textContent).toBe('같은 이름')
  expect(first.querySelector('a, button')).toBeNull()
  expect(new URL(link()!.href).searchParams.get('publicAdventureId')).toBe(JSON.stringify('32'))
  expect(link()!.hasAttribute('target')).toBe(false)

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

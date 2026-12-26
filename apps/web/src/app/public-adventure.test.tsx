// @vitest-environment jsdom
import { onlineManager } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AccountSessionProvider } from '#entities/account'
import { AdventureLink } from '#features/adventure-link'
import { storyAdventureWeekly } from '#pages/weekly/api/adventure.fixture'
import { API_BASE_URL } from '#shared/api/dfragon-api'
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

it('공개 주소에서 캐릭터 기본 정보만 보여 주고 오프라인으로 복귀하면 직전 공개 행을 숨긴다', async () => {
  let characters = [publicCharacter]
  let reads = 0
  server.use(
    http.get(`${API_BASE_URL}/public/adventures/31/characters`, () => {
      reads++

      return HttpResponse.json({ adventureId: '31', adventureName: '같은 이름', characters })
    })
  )
  window.history.replaceState(null, '', '/adventures/public/31')
  const router = getRouter()
  await act(async () => root.render(<RouterProvider router={router} />))

  const main = container.querySelector('main')!
  await vi.waitFor(() =>
    expect(main.querySelector('tbody')?.textContent).toContain(publicCharacter.characterName)
  )
  expect(main.querySelector('h1')?.textContent).toBe('같은 이름')
  expect(main.querySelector('.section-title-count')).toBeNull()
  expect(main.textContent).not.toContain('주간 현황')
  expect(main.textContent).not.toContain('로그인')
  expect(main.querySelector('a[href*="/owned/"]')).toBeNull()

  characters = []
  await act(async () => {
    onlineManager.setOnline(false)
    window.dispatchEvent(restored())
  })
  await vi.waitFor(() => expect(main.textContent).toContain('공개 목록 확인 중'))
  expect(main.textContent).not.toContain(publicCharacter.characterName)
  expect(reads).toBe(1)

  await act(async () => onlineManager.setOnline(true))
  await vi.waitFor(() => expect(main.textContent).toContain('공개 캐릭터가 없습니다.'))
  expect(main.textContent).not.toContain(publicCharacter.characterName)
  expect(reads).toBe(2)
})

it('공개 모험단은 명성과 다른 API 응답 순서로 캐릭터를 표시한다', async () => {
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
    http.get(`${API_BASE_URL}/public/adventures/31/characters`, () =>
      HttpResponse.json({
        adventureId: '31',
        adventureName: '같은 이름',
        characters: [lowerFame, higherFame]
      })
    )
  )

  window.history.replaceState(null, '', '/adventures/public/31')
  const router = getRouter()
  await act(async () => root.render(<RouterProvider router={router} />))
  await vi.waitFor(() => {
    const names = [...container.querySelectorAll('main tbody tr td:first-child a')].map(
      (character) => character.textContent
    )
    expect(names).toEqual(['첫 캐릭터', '둘째 캐릭터'])
  })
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
  await vi.waitFor(() =>
    expect(second.querySelector('a')?.getAttribute('href')).toBe('/adventures/public/32')
  )
  expect(first.textContent).toBe('같은 이름')
  expect(first.querySelector('a')).toBeNull()

  identity = account
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  await vi.waitFor(() =>
    expect(
      new URL(first.querySelector('a')?.getAttribute('href') ?? '', window.location.origin).pathname
    ).toBe('/adventures')
  )
  expect(first.querySelector('a')?.getAttribute('href')).toContain('31')

  identity = { ...account, id: '2' }
  secondVisible = false
  await act(async () => {
    onlineManager.setOnline(false)
    window.dispatchEvent(restored())
  })
  await vi.waitFor(() => expect(second.querySelector('a')).toBeNull())
  expect(first.querySelector('a')).toBeNull()
  await act(async () => onlineManager.setOnline(true))
  await vi.waitFor(() =>
    expect(second.querySelector('a')?.getAttribute('href')).toMatch(
      /^\/adventures\?adventureId=.*32/
    )
  )
  expect(ownerReads).toContain('2')
  expect(first.querySelector('a')).toBeNull()
})

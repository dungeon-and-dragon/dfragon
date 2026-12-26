// @vitest-environment jsdom
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider
} from '@tanstack/react-router'
import { http, HttpResponse } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AccountSessionProvider } from '#entities/account'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { server } from '#testing/test-support/msw-server'
import { SiteAccountBar } from './SiteAccount'
import { SitePathTrail } from './SitePathTrail'

const member = { id: '1', username: 'profile1', displayName: '프로필1', avatarUrl: null }
let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  container = document.createElement('div')
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
})

function expectTrail(trail: Element, parents: readonly string[], current: string) {
  expect(trail.textContent).toBe([...parents, current].join(''))
  expect(trail.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(parents.length)
  expect([...trail.querySelectorAll('.text-fg-muted')].map((item) => item.textContent)).toEqual(
    parents
  )
  expect(trail.querySelectorAll('.font-semibold')).toHaveLength(1)
  expect(trail.lastElementChild?.matches('.font-semibold.text-fg.truncate')).toBe(true)
  expect(trail.lastElementChild?.textContent).toBe(current)
}

it.each([
  { path: '/adventures', account: null, title: '모험단', parents: [], current: '모험단' },
  { path: '/adventures', account: member, title: '모험단', parents: [], current: '내 모험단' },
  {
    path: '/account/adventure-verification',
    account: member,
    parents: ['내 모험단'],
    current: '모험단 인증'
  },
  { path: '/account', account: member, parents: ['계정'], current: '계정 설정' },
  { path: '/account/consent', account: null, parents: ['계정'], current: '가입 약관' },
  { path: '/find', account: null, title: '조건 검색', parents: [], current: '조건 검색' }
])(
  '$path 상단 경로에서 마지막 항목인 "$current"만 굵게 표시한다',
  async ({ path, account, title, parents, current }) => {
    server.use(http.get(`${API_BASE_URL}/auth/session`, () => HttpResponse.json({ account })))
    const history = createMemoryHistory({ initialEntries: [path] })
    const meta = title ? [{ title: `${title} - DFragon` }] : []
    const routeTree = createRootRoute({
      component: SiteAccountBar,
      head: () => ({ meta })
    })
    const router = createRouter({ history, routeTree })
    await act(async () =>
      root.render(
        <AccountSessionProvider>
          <RouterProvider router={router} />
        </AccountSessionProvider>
      )
    )

    expectTrail(container.querySelector('header')!.firstElementChild!, parents, current)
  }
)

it('세 단계 경로에서 상위 두 항목 뒤에 구분자를 두고 마지막 제목만 굵게 표시한다', async () => {
  await act(async () =>
    root.render(<SitePathTrail segments={['내 모험단', '전체 보기', '그룹']} />)
  )

  expectTrail(container.firstElementChild!, ['내 모험단', '전체 보기'], '그룹')
})

// @vitest-environment jsdom
import {
  createBrowserHistory,
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider
} from '@tanstack/react-router'
import { act, useRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { server } from '#testing/test-support/msw-server'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { SiteNavigation } from './SiteNavigation'

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('scrollTo', vi.fn())
  server.use(todayGradeHandlers.grade(85))
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function Frame() {
  const main = useRef<HTMLElement>(null)

  return (
    <>
      <SiteNavigation main={main} />
      <main ref={main} tabIndex={-1} />
    </>
  )
}

async function render(path: string, browserHistory = false) {
  if (browserHistory) {
    window.history.replaceState(null, '', path)
  }

  const routeTree = createRootRoute({ component: Frame, notFoundComponent: () => null })
  const history = browserHistory
    ? createBrowserHistory()
    : createMemoryHistory({ initialEntries: [path] })

  const router = createRouter({ routeTree, history })
  await act(async () => root.render(<RouterProvider router={router} />))

  return router
}

function desktopMenu(): HTMLElement {
  return container.querySelector('aside nav')!
}

function drawer(): HTMLDialogElement {
  return container.querySelector('dialog')!
}

function trigger(): HTMLButtonElement {
  return container.querySelector('button[aria-label="사이트 메뉴 열기"]')!
}

function closeButton(): HTMLButtonElement {
  return drawer().querySelector('button[aria-label="사이트 메뉴 닫기"]')!
}

async function openDrawer(): Promise<void> {
  // jsdom은 showModal과 close의 포커스 이동을 구현하지 않아 dialog 상태만 바꾼다.
  const dialog = drawer()
  Object.assign(dialog, {
    showModal: () => {
      dialog.open = true
    },
    close: () => {
      dialog.open = false
    }
  })
  trigger().focus()
  await act(async () => trigger().click())
}

it('탐색 트리는 공개된 경로를 분류하고 필터가 붙은 주소에서도 현재 항목을 연다', async () => {
  await render('/find?jobId=test')

  const menu = desktopMenu()
  const groups = [...menu.querySelectorAll('details')].map((group) => [
    group.querySelector('summary')?.textContent,
    [...group.querySelectorAll('a')].map((link) => [link.textContent, link.getAttribute('href')])
  ])

  expect(groups).toEqual([
    [
      '캐릭터',
      [
        ['캐릭터 검색', '/search'],
        ['조건 검색', '/find'],
        ['모험단', '/adventures'],
        ['멀티서치', '/lab/multisearch']
      ]
    ],
    [
      '장비',
      [
        ['장비 시뮬레이터', '/simulator'],
        ['마법부여', '/lab/enchants'],
        ['마부 현황', '/lab/auction-orbs'],
        ['숨은 에소찾기', '/lab/epic-souls'],
        ['소울 결정 가격', '/soul-prices']
      ]
    ],
    ['통계', [['명성 통계', '/stats']]]
  ])
  expect(menu.querySelector('a[aria-current="page"]')?.textContent).toBe('조건 검색')
  expect(menu.querySelector('details[open] summary[data-current]')?.textContent).toBe('캐릭터')
  expect(container.querySelector('.site-mobile-header')?.textContent).toContain('조건 검색')
})

it('캐릭터 상세에서는 검색 메뉴를 표시하고 모바일 제목은 캐릭터 상세로 표시한다', async () => {
  await render('/c/cain/character1')

  expect(desktopMenu().querySelector('a[aria-current="page"]')?.textContent).toBe('캐릭터 검색')
  expect(container.querySelector('.site-mobile-header')?.textContent).toContain('캐릭터 상세')
})

it('모바일 드로어는 닫기 버튼으로 포커스를 옮기고 Escape와 바깥 클릭 때 기존 버튼으로 돌린다', async () => {
  await render('/')
  vi.mocked(window.scrollTo).mockClear()
  await openDrawer()

  expect(trigger().getAttribute('aria-expanded')).toBe('true')
  expect(drawer().open).toBe(true)
  expect(document.activeElement).toBe(closeButton())
  expect(drawer().querySelector('nav')?.textContent).toBe(desktopMenu().textContent)

  await act(async () => drawer().dispatchEvent(new Event('cancel', { cancelable: true })))
  expect(drawer().open).toBe(false)
  expect(trigger().getAttribute('aria-expanded')).toBe('false')
  expect(document.activeElement).toBe(trigger())
  expect(window.scrollTo).not.toHaveBeenCalled()

  await openDrawer()
  await act(async () => drawer().click())
  expect(drawer().open).toBe(false)
  expect(document.activeElement).toBe(trigger())
})

it('같은 주소의 메뉴를 누르면 포커스를 돌리고 query가 달라지면 드로어를 닫고 본문에 포커스를 둔다', async () => {
  const router = await render('/find?jobId=test', true)
  await openDrawer()

  const link = drawer().querySelector<HTMLAnchorElement>('a[href="/find"]')!
  const newTab = new MouseEvent('click', { ctrlKey: true, bubbles: true, cancelable: true })
  await act(async () => link.dispatchEvent(newTab))
  expect(newTab.defaultPrevented).toBe(false)
  expect(drawer().open).toBe(true)
  expect(router.state.location.searchStr).toBe('?jobId=test')

  await act(async () => link.click())
  expect(router.state.location.href).toBe('/find')
  expect(drawer().open).toBe(false)
  expect(document.activeElement).toBe(container.querySelector('main'))

  await openDrawer()
  await act(async () => link.click())
  expect(drawer().open).toBe(false)
  expect(document.activeElement).toBe(trigger())
})

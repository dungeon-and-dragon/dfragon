import { createRequestHandler, defaultRenderHandler } from '@tanstack/react-router/ssr/server'
import { afterAll, expect, it, vi } from 'vitest'
import { server } from '#testing/test-support/msw-server'
import { getRouter } from './router'

const SELECTED_ALL_TAB = /<button[^>]*aria-selected="true"[^>]*>전체<\/button>/
const MENU_SIDEBAR = /<aside\b[^>]*class="[^"]*\bsite-sidebar\b[^"]*"[^>]*>[\s\S]*?<\/aside>/
const MENU_DIALOG =
  /<dialog\b[^>]* id="([^"]+)"[^>]*aria-label="사이트 메뉴"[^>]*>[\s\S]*?<\/dialog>/
const FOOTER = /<footer\b[^>]*>[\s\S]*?<\/footer>/
const MENU_OPEN = /<button\b[^>]*command="show-modal"[^>]*>/
const MENU_CLOSE = /<button\b[^>]*command="close"[^>]*>/
const SEARCH_FORM = /<form[^>]*role="search"/

vi.hoisted(() => {
  vi.stubEnv('DFRAGON_API_ORIGIN', 'http://api.internal.test:3000')
})

vi.mock('#app/site.css?url', () => ({ default: '/assets/site.css' }))

afterAll(() => {
  vi.unstubAllEnvs()
})

function renderPath(path: string): Promise<Response> {
  const request = new Request(`http://localhost${path}`)
  const handler = createRequestHandler({ createRouter: getRouter, request })

  return handler(defaultRenderHandler)
}

it.each([
  '/amplify',
  '/professions',
  '/professions/alchemist',
  '/professions/doll-controller',
  '/professions/enchanter'
])('%s에는 해당 화면의 대표 주소만 둔다', async (path) => {
  const response = await renderPath(path)
  const html = await response.text()

  expect(response.status).toBe(200)
  expect(html.split('rel="canonical"')).toHaveLength(2)
  expect(html).toContain(`<link rel="canonical" href="https://dfragon.com${path}"/>`)
})

it('첫 화면은 검색창과 대표 주소, WebSite 구조화 데이터를 SSR한다', async () => {
  const response = await renderPath('/')
  const html = await response.text()

  expect(response.status).toBe(200)
  expect(html).toContain('<title>검색 - DFragon</title>')
  expect(html).toContain('<link rel="canonical" href="https://dfragon.com/"/>')
  expect(html).toContain('"@type":"WebSite"')
  expect(html).toMatch(SEARCH_FORM)
  expect(html).not.toMatch(SELECTED_ALL_TAB)
  expect(html).not.toContain('href="/blog/forest-band"')
  expect(html).toContain('href="/skill-code"')
  for (const href of ['href="/notices"', 'href="/blog"']) {
    expect(html.match(FOOTER)?.[0]).toContain(href)
    expect(html.match(MENU_SIDEBAR)?.[0]).not.toContain(href)
    expect(html.match(MENU_DIALOG)?.[0]).not.toContain(href)
  }
})

it('스킬 비교는 공통 메뉴, 화면 읽기용 제목과 검색창 두 개를 SSR한다', async () => {
  const response = await renderPath('/skill-code')
  const html = await response.text()

  expect(response.status).toBe(200)
  expect(html).toContain('<title>스킬 비교 - DFragon</title>')
  expect(html).toContain('name="robots" content="noindex"')
  expect(html).toContain('<h1 class="sr-only">스킬 비교</h1>')
  expect(html.split('placeholder="캐릭터명 또는 스킬 트리 코드"')).toHaveLength(3)
  expect(html.match(MENU_SIDEBAR)?.[0]).toContain('href="/skill-code"')
  expect(html.match(MENU_DIALOG)?.[0]).toContain('href="/skill-code"')
})

it('공지사항의 서버 HTML에서 메뉴 열기와 닫기가 같은 창을 가리키고 두 그룹의 링크가 열려 있다', async () => {
  const response = await renderPath('/notices')
  const html = await response.text()
  const dialog = html.match(MENU_DIALOG)
  const commandTarget = `commandfor="${dialog?.[1]}"`
  const opener = html.match(MENU_OPEN)?.[0]
  const closer = dialog?.[0].match(MENU_CLOSE)?.[0]

  expect(dialog).not.toBeNull()
  expect(opener).toContain('aria-label="사이트 메뉴 열기"')
  expect(opener).toContain(commandTarget)
  expect(closer).toContain('aria-label="사이트 메뉴 닫기"')
  expect(closer).toContain(commandTarget)
  expect(dialog?.[0]).toContain('href="/find"')
  expect(dialog?.[0]).toContain('href="/skill-code"')
  expect(dialog?.[0]).toContain('href="/lab/enchants"')
  expect(dialog?.[0]).not.toContain('aria-expanded="false"')
  expect(dialog?.[0]).not.toContain(' inert=')
})

it.each(['/notices', '/notices?category=unknown'])(
  '%s는 공지사항 전체 탭과 대표 주소를 SSR하고 가격을 조회하지 않는다',
  async (path) => {
    const requested: string[] = []

    function captureRequest({ request }: { request: Request }): void {
      requested.push(new URL(request.url).pathname)
    }

    server.events.on('request:start', captureRequest)

    try {
      const response = await renderPath(path)
      const html = await response.text()

      expect(response.status).toBe(200)
      expect(html).toContain('<title>공지사항 - DFragon</title>')
      expect(html).toContain('<link rel="canonical" href="https://dfragon.com/notices"/>')
      expect(html).toMatch(SELECTED_ALL_TAB)
      expect(html).toContain('아직 등록된 소식이 없습니다.')
      expect(html).not.toContain('href="/blog/forest-band"')
      expect(html).not.toContain('[예시]')
      expect(requested).not.toContain('/blog/packages/forest-band/prices')
      expect(html).toMatch(SEARCH_FORM)
      expect(html).not.toContain('href="/blog/professions-leveling"')
      expect(requested).not.toContain('/items/profession-prices')
      expect(html).not.toContain('직업별 스킬 채택률과 개화 분포 집계')
      expect(requested).not.toContain('/items/soul-prices')
    } finally {
      server.events.removeListener('request:start', captureRequest)
    }
  }
)

it.each([
  ['/search', '/', {}],
  [
    '/search?characterName=합성%20캐릭터&serverId=prey&utm_source=share',
    '/',
    { characterName: '합성 캐릭터', serverId: 'prey', utm_source: 'share' }
  ],
  ['/search?adventureName=합성%20모험단', '/', { adventureName: '합성 모험단' }],
  ['/?category=blog', '/notices', { category: 'blog' }]
])('이전 주소 %s는 쿼리를 보존해 새 주소 %s로 이동한다', async (path, pathname, query) => {
  const response = await renderPath(path)
  const location = response.headers.get('location')
  expect(location).toBeTruthy()
  const destination = new URL(location ?? '', 'http://localhost')

  expect(response.status).toBe(301)
  expect(destination.origin).toBe('http://localhost')
  expect(destination.pathname).toBe(pathname)
  expect(Object.fromEntries(destination.searchParams)).toEqual(query)
})

it('카테고리와 검색 인자가 함께 있으면 검색 주소에 남는다', async () => {
  const response = await renderPath('/?category=blog&characterName=합성&serverId=prey')

  expect(response.status).toBe(200)
  expect(response.headers.has('location')).toBe(false)
})

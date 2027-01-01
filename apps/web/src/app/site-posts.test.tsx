import { createRequestHandler, defaultRenderHandler } from '@tanstack/react-router/ssr/server'
import { http, HttpResponse } from 'msw'
import { afterAll, expect, it, onTestFinished, vi } from 'vitest'
import { server } from '#testing/test-support/msw-server'
import { forestBand, publishedForestBand } from '#testing/test-support/site-posts'
import { getRouter } from './router'
import { indexResponse } from './site-index'

vi.hoisted(() => {
  vi.stubEnv('DFRAGON_API_ORIGIN', 'http://api.internal.test:3000')
})
vi.mock('#app/site.css?url', () => ({ default: '/assets/site.css' }))
afterAll(() => vi.unstubAllEnvs())

const MENU = /<nav[^>]*aria-label="사이트 메뉴"[^>]*>[\s\S]*?<\/nav>/
const MAIN = /<main\b[^>]*>[\s\S]*?<\/main>/
const TOOL_LINK = /<a[^>]*href="\/find"[^>]*>바로 찾기<\/a>/

function renderPage(path: string) {
  const request = new Request('https://dfragon.com' + path)

  return createRequestHandler({ request, createRouter: getRouter })(defaultRenderHandler)
}

it('홈 도구 메뉴는 판매 기간에 공개된 주또주 계산기의 실제 주소만 연결한다', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  onTestFinished(() => {
    vi.useRealTimers()
  })
  const post = {
    ...forestBand,
    slug: 'awakening-cost',
    analysisKey: '2027-awakening',
    hasBody: true
  }
  const posts = [{ ...forestBand, hasBody: true }, post]
  const list = vi.fn(() => HttpResponse.json({ posts }))
  server.use(http.get('*/site-posts', list))

  async function menu() {
    const response = await renderPage('/')
    expect(response.status).toBe(200)

    return (await response.text()).match(MENU)?.[0]
  }

  vi.setSystemTime(new Date('2026-12-31T23:59:59+09:00'))
  expect(await menu()).not.toContain('주또주 계산기')
  expect(list).not.toHaveBeenCalled()

  vi.setSystemTime(new Date('2027-01-01T00:00:00+09:00'))
  const active = await menu()
  expect(active).toContain('주또주 계산기')
  expect(active).toContain('href="/blog/awakening-cost"')
  expect(active).not.toContain('forest-band')

  vi.setSystemTime(new Date('2027-01-28T06:00:00+09:00'))
  expect(await menu()).not.toContain('주또주 계산기')
  expect(list).toHaveBeenCalledTimes(1)

  vi.setSystemTime(new Date('2027-01-20T12:00:00+09:00'))
  posts.pop()
  expect(await menu()).not.toContain('주또주 계산기')
})

it('운영에서 공개한 글을 목록과 상세에 표시하고 다시 숨기면 다음 요청부터 주소와 색인을 닫는다', async () => {
  server.use(...publishedForestBand)
  const notice = {
    ...forestBand,
    kind: 'notice',
    slug: '점검',
    title: '서버 점검',
    category: 'update',
    analysisKey: null
  }
  const brief = { ...notice, slug: 'brief', title: '바로 찾기', toolPath: '/find', hasBody: false }
  server.use(
    http.get('*/site-posts', () =>
      HttpResponse.json({
        posts: [{ ...forestBand, hasBody: true }, { ...notice, hasBody: true }, brief]
      })
    ),
    http.get('*/site-posts/notice/:slug', () =>
      HttpResponse.json({ ...notice, bodyMarkdown: '점검 내용' })
    )
  )
  const noticePath = '/notices/' + encodeURIComponent(notice.slug)
  const feed = await (await renderPage('/notices')).text()
  expect(feed.match(MAIN)?.[0]).toContain(notice.title)
  expect(feed.match(MAIN)?.[0]).toContain(forestBand.title)
  expect(await (await renderPage(noticePath)).text()).toContain('점검 내용')
  const index = await (await renderPage('/blog')).text()
  expect(index.match(MENU)?.[0]).not.toContain('href="/blog')
  expect(index.match(MAIN)?.[0]).toContain('href="/blog/forest-band"')
  expect(index).not.toContain('name="robots" content="noindex"')
  const article = await (await renderPage('/blog/forest-band')).text()
  expect(article).toContain('카드와 칭호')
  expect(article).toContain('class="pkg27-kpi-grid"')
  const main = article.match(MAIN)?.[0] ?? ''
  expect(main.indexOf('카드와 칭호')).toBeGreaterThan(0)
  expect(main.indexOf('class="pkg27-kpi-grid"')).toBeGreaterThan(main.indexOf('카드와 칭호'))

  async function indexes() {
    const xml = await indexResponse('xml')
    const txt = await indexResponse('txt')
    expect(xml.headers.get('content-type')).toContain('application/xml')
    expect(txt.headers.get('content-type')).toContain('text/plain')

    for (const response of [xml, txt]) {
      expect(response.status).toBe(200)
      expect(response.headers.get('cache-control')).toBe('no-store')
    }

    return [await xml.text(), await txt.text()]
  }

  const [xml, txt] = await indexes()
  expect(xml).toContain('<loc>https://dfragon.com/blog</loc>')
  expect(txt).toContain('[블로그](https://dfragon.com/blog)')

  for (const body of [xml, txt]) {
    expect(body).toContain('https://dfragon.com/blog/forest-band')
    expect(body).toContain('https://dfragon.com' + noticePath)
    expect(body).not.toContain('/notices/brief')
  }

  server.resetHandlers()

  for (const body of await indexes()) {
    expect(body).not.toContain('https://dfragon.com/blog')
    expect(body).not.toContain(noticePath)
  }

  const hiddenFeed = await (await renderPage('/notices')).text()
  expect(hiddenFeed).not.toContain(notice.title)
  expect(hiddenFeed).not.toContain(forestBand.title)
  expect((await renderPage(noticePath)).status).toBe(404)
  expect((await renderPage('/blog/forest-band')).status).toBe(404)
  const hidden = await (await renderPage('/blog')).text()
  expect(hidden).not.toContain(forestBand.title)
  expect(hidden.match(MENU)?.[0]).not.toContain('/blog/forest-band')
  expect(hidden).toContain('name="robots" content="noindex"')
})

it('본문 있는 공지는 상세로 연결하고 도구 링크만 있으면 도구로 바로 이동한다', async () => {
  const notice = {
    ...forestBand,
    kind: 'notice',
    slug: 'patch',
    title: '새 기능',
    category: 'update',
    toolPath: '/find',
    analysisKey: null
  }
  const short = { ...notice, slug: 'brief', title: '바로 찾기', hasBody: false }
  server.use(
    http.get('*/site-posts', () =>
      HttpResponse.json({ posts: [{ ...notice, hasBody: true }, short] })
    ),
    http.get('*/site-posts/notice/patch', () =>
      HttpResponse.json({
        ...notice,
        bodyMarkdown:
          '## 안내\n\n**변경** [검색](/find)\n\n<script>alert(1)</script>\n\n[위험](javascript:alert(1))'
      })
    ),
    http.get('*/site-posts/notice/brief', () =>
      HttpResponse.json({ ...notice, slug: 'brief', bodyMarkdown: '' })
    )
  )
  const feed = await (await renderPage('/notices')).text()
  expect(feed).toContain('href="/notices/patch"')
  expect(feed).not.toContain('href="/notices/brief"')
  expect(feed.match(MAIN)?.[0]).toMatch(TOOL_LINK)
  const detail = await (await renderPage('/notices/patch')).text()
  expect(detail).toContain('<strong>변경</strong>')
  expect(detail).toContain('href="/find"')
  expect(detail).not.toContain('<script>alert(1)</script>')
  expect(detail).not.toContain('href="javascript:')
  expect((await renderPage('/notices/brief')).status).toBe(404)
})

it('목록 조회 장애가 공개 글 상세와 검색 진입을 막지 않는다', async () => {
  server.use(...publishedForestBand)
  server.use(http.get('*/site-posts', () => new HttpResponse(null, { status: 503 })))
  const index = await indexResponse('xml')
  expect(index.status).toBe(503)
  expect(index.headers.get('cache-control')).toBe('no-store')
  expect((await renderPage('/')).status).toBe(200)
  const response = await renderPage('/blog/forest-band')
  expect(response.status).toBe(200)
  expect(await response.text()).toContain('카드와 칭호')
})

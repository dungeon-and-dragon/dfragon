import { createRequestHandler, defaultRenderHandler } from '@tanstack/react-router/ssr/server'
import { http, HttpResponse } from 'msw'
import { afterAll, expect, it, vi } from 'vitest'
import { server } from '#testing/test-support/msw-server'
import { forestBand, publishedForestBand } from '#testing/test-support/site-posts'
import { getRouter } from './router'

vi.hoisted(() => {
  vi.stubEnv('DFRAGON_API_ORIGIN', 'http://api.internal.test:3000')
})
vi.mock('#app/site.css?url', () => ({ default: '/assets/site.css' }))
afterAll(() => vi.unstubAllEnvs())

const MENU = /<nav[^>]*aria-label="사이트 메뉴"[^>]*>[\s\S]*?<\/nav>/
const MAIN = /<main\b[^>]*>[\s\S]*?<\/main>/
const POST_LINK = /<a[^>]*href="\/blog\/forest-band"[^>]*>숲속의 유랑악단 패키지 주또주 분석<\/a>/
const TOOL_LINK = /<a[^>]*href="\/find"[^>]*>바로 찾기<\/a>/

function renderPage(path: string) {
  const request = new Request('https://dfragon.com' + path)

  return createRequestHandler({ request, createRouter: getRouter })(defaultRenderHandler)
}

it('운영에서 공개한 글을 메뉴와 상세에 표시하고 다시 숨기면 다음 요청부터 주소와 색인을 닫는다', async () => {
  server.use(...publishedForestBand)
  const index = await (await renderPage('/blog')).text()
  expect(index.match(MENU)?.[0]).toMatch(POST_LINK)
  expect(index.match(MAIN)?.[0]).toContain('href="/blog/forest-band"')
  expect(index).not.toContain('name="robots" content="noindex"')
  const article = await (await renderPage('/blog/forest-band')).text()
  expect(article).toContain('카드와 칭호')
  expect(article).toContain('class="package-summary"')
  server.resetHandlers()
  expect((await renderPage('/blog/forest-band')).status).toBe(404)
  const hidden = await (await renderPage('/blog')).text()
  expect(hidden).not.toContain(forestBand.title)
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
  expect((await renderPage('/')).status).toBe(200)
  const response = await renderPage('/blog/forest-band')
  expect(response.status).toBe(200)
  expect(await response.text()).toContain('카드와 칭호')
})

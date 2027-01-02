import { http, HttpResponse } from 'msw'
import { server } from '#testing/test-support/msw-server'
import { forestBand, publishedForestBand } from '#testing/test-support/site-posts'
import { createRequestHandler, defaultRenderHandler } from '@tanstack/react-router/ssr/server'
import { afterAll, expect, it, vi } from 'vitest'
import { getRouter } from './router'
import { indexResponse } from './site-index'

const SAMPLE_POSTS = [
  { path: '/blog/example-multisearch-ocr', tool: '/lab/multisearch', section: 'name-area' },
  { path: '/blog/example-equipment-simulator', tool: '/simulator', section: 'choose-slot' }
] as const
const PACKAGE_SUMMARY = /<dl class="pkg27-kpi-grid"[^>]*>[\s\S]*?<\/dl>/g
const SITE_NAVIGATION = /<nav[^>]*aria-label="사이트 메뉴"[^>]*>[\s\S]*?<\/nav>/
const MAIN = /<main\b[^>]*>[\s\S]*?<\/main>/
const EXAMPLE_LABEL = /\[예시\]/g

vi.hoisted(() => {
  vi.stubEnv('DFRAGON_API_ORIGIN', 'http://dfragon-api-dev:3000')
})

vi.mock('#app/site.css?url', () => ({ default: '/assets/site.css' }))

afterAll(() => {
  vi.unstubAllEnvs()
})

function renderPath(path: string): Promise<Response> {
  const request = new Request(`https://dev.dfragon.com${path}`)
  const handler = createRequestHandler({ createRouter: getRouter, request })

  return handler(defaultRenderHandler)
}

it('개발 사이트 첫 화면에는 네이버 소유 확인 태그를 넣지 않는다', async () => {
  const response = await renderPath('/')
  const [head] = (await response.text()).split('</head>')

  expect(response.status).toBe(200)
  expect(head).not.toContain('naver-site-verification')
})

it.each(['/simulator', '/skill-code'])(
  '개발 사이트의 %s 입력 화면은 색인을 막는다',
  async (path) => {
    const response = await renderPath(path)
    const [head] = (await response.text()).split('</head>')

    expect(response.status).toBe(200)
    expect(head).toContain('name="robots" content="noindex"')
    expect(head).not.toContain('rel="canonical"')
  }
)

it('개발 공지사항에 세 분류의 예시 소식과 도구, 예시 글의 링크를 그린다', async () => {
  const response = await renderPath('/notices')
  const html = await response.text()
  const main = html.match(MAIN)?.[0]

  expect(response.status).toBe(200)
  expect(html).toContain('name="robots" content="noindex"')
  expect(html).not.toContain('rel="canonical"')
  expect(main?.match(EXAMPLE_LABEL)).toHaveLength(5)
  expect(main).not.toContain('아직 등록된 소식이 없습니다.')
  for (const category of ['tool', 'update', 'blog']) {
    expect(main).toContain(`data-category="${category}"`)
  }

  for (const path of [
    '/soul-prices',
    '/simulator',
    '/',
    ...SAMPLE_POSTS.map((post) => post.path)
  ]) {
    expect(main).toContain(`href="${path}"`)
  }
  expect(main).not.toContain('href="/blog/professions-leveling"')
  expect(html).not.toContain('http://dfragon-api-dev:3000')
})

it('끝에 슬래시가 있는 주소도 /stats로 이동한 뒤 404를 반환한다', async () => {
  const redirect = await renderPath('/stats/')
  expect(redirect.status).toBe(307)
  expect(redirect.headers.get('location')).toBe('/stats')

  const response = await renderPath('/stats')
  expect(response.status).toBe(404)
})

it('개발 블로그 목록과 글을 열면 예시 글, 제목 앵커와 관련 도구 링크가 보인다', async () => {
  const index = await renderPath('/blog')
  const indexHtml = await index.text()
  const indexMain = indexHtml.match(MAIN)?.[0]

  expect(index.status).toBe(200)
  expect(indexHtml).toContain('name="robots" content="noindex"')
  expect(indexHtml).not.toContain('rel="canonical"')
  expect(indexMain).not.toContain('href="/blog/forest-band"')
  expect(indexHtml.match(SITE_NAVIGATION)?.[0]).not.toContain('href="/blog/forest-band"')
  expect(indexMain).not.toContain('href="/blog/professions-leveling"')
  for (const { path, tool, section } of SAMPLE_POSTS) {
    expect(indexMain).toContain(`href="${path}"`)

    const article = await renderPath(path)
    const articleHtml = await article.text()
    const articleMain = articleHtml.match(MAIN)?.[0]

    expect(article.status).toBe(200)
    expect(articleHtml).toContain('name="robots" content="noindex"')
    expect(articleHtml).not.toContain('rel="canonical"')
    expect(articleMain).toContain('[예시]')
    expect(articleMain).toContain(`href="${tool}"`)
    expect(articleMain).toContain(`href="#${section}"`)
    expect(articleMain).toContain(`id="${section}"`)
  }
})

it('개발 사이트에서도 취소한 전문직업 글 주소는 404를 반환한다', async () => {
  const response = await renderPath('/blog/professions-leveling')

  expect(response.status).toBe(404)
})

it('개발 사이트의 숲속의 유랑악단 글은 판매 종료 후 색인을 막고 발행 시세를 유지한다', async ({
  onTestFinished
}) => {
  onTestFinished(() => {
    vi.useRealTimers()
  })
  server.use(...publishedForestBand)
  vi.useFakeTimers({ toFake: ['Date'] })
  for (const time of ['2026-12-31T06:00:00+09:00', '2027-01-01T12:00:00+09:00']) {
    vi.setSystemTime(Date.parse(time))
    const response = await renderPath('/blog/forest-band')
    const html = await response.text()
    expect(response.status).toBe(200)
    expect(html).not.toContain('rel="canonical"')
    expect(html).toContain('name="robots" content="noindex"')
    expect(html).toContain('<title>숲속의 유랑악단 패키지 주또주 분석 - DFragon 디프래곤</title>')
    const [summary] = html.match(PACKAGE_SUMMARY) ?? []
    expect(summary).toContain('380,000원')
    expect(html).toContain('192,000원')
    expect(summary).toContain('377,911,922')
    expect(summary).toContain('2,088원')
    expect(html).not.toContain('실사용 가치')
    expect(html).toContain('실반 소네트 페어리 크리쳐 선택 상자')
    expect(summary).toContain('실결제액')
    expect(html).toContain('판매 종료')
    expect(html).toContain('2026-12-27')
  }
})

it('개발 예시와 주소가 같은 공개 글은 목록과 상세에서 운영자가 쓴 내용을 우선한다', async () => {
  const article = {
    ...forestBand,
    slug: 'example-multisearch-ocr',
    title: '공개한 글',
    analysisKey: null
  }
  server.use(
    http.get('*/site-posts', () => HttpResponse.json({ posts: [{ ...article, hasBody: true }] })),
    http.get('*/site-posts/blog/example-multisearch-ocr', () =>
      HttpResponse.json({ ...article, bodyMarkdown: '새 본문' })
    )
  )
  const index = await (await renderPath('/blog')).text()
  const main = index.match(MAIN)?.[0]
  expect(main).toContain('공개한 글')
  expect(main).not.toContain('멀티서치가 파티원 이름을 읽는 과정')
  const page = await (await renderPath('/blog/example-multisearch-ocr')).text()
  expect(page.match(MAIN)?.[0]).toContain('새 본문')
})

it('개발 사이트는 공개 글이 있어도 검색용 주소 목록을 제공하지 않는다', async () => {
  server.use(...publishedForestBand)
  for (const format of ['xml', 'txt'] as const) {
    const response = await indexResponse(format)
    expect(response.status).toBe(404)
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex')
    expect(await response.text()).toBe('')
  }
})

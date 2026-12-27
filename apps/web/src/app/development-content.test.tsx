import { createRequestHandler, defaultRenderHandler } from '@tanstack/react-router/ssr/server'
import { afterAll, expect, it, vi } from 'vitest'
import { getRouter } from './router'

const SAMPLE_POSTS = [
  { path: '/blog/example-multisearch-ocr', tool: '/lab/multisearch', section: 'name-area' },
  { path: '/blog/example-equipment-simulator', tool: '/simulator', section: 'choose-slot' }
] as const
const PACKAGE_SUMMARY = /<dl class="package-summary"[^>]*>[\s\S]*?<\/dl>/g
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

it('개발 공지사항에 세 분류의 예시 소식과 도구, 예시 글의 링크를 그린다', async () => {
  const response = await renderPath('/notices')
  const html = await response.text()
  const main = html.match(MAIN)?.[0]

  expect(response.status).toBe(200)
  expect(main?.match(EXAMPLE_LABEL)).toHaveLength(5)
  expect(main).not.toContain('아직 등록된 소식이 없습니다.')
  for (const category of ['tool', 'update', 'blog']) {
    expect(main).toContain(`data-category="${category}"`)
  }

  for (const path of [
    '/blog/forest-band',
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
  expect(indexMain).toContain('href="/blog/forest-band"')
  expect(indexHtml.match(SITE_NAVIGATION)?.[0]).toContain('href="/blog/forest-band"')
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

it('개발 사이트의 숲속의 유랑악단 글은 판매 종료 전후 모두 색인을 막고 발행 시세를 유지한다', async ({
  onTestFinished
}) => {
  onTestFinished(() => {
    vi.useRealTimers()
  })
  vi.useFakeTimers({ toFake: ['Date'] })
  for (const [time, ended] of [
    ['2026-12-31T05:59:59+09:00', false],
    ['2026-12-31T06:00:00+09:00', true]
  ] as const) {
    vi.setSystemTime(Date.parse(time))
    const response = await renderPath('/blog/forest-band')
    const html = await response.text()
    expect(response.status).toBe(200)
    expect(html).not.toContain('rel="canonical"')
    expect(html).toContain('name="robots" content="noindex"')
    expect(html).toContain('<title>숲속의 유랑악단 패키지 주또주 분석 - DFragon</title>')
    const [summary, rewards] = html.match(PACKAGE_SUMMARY) ?? []
    expect(summary).toContain('380,000원')
    expect(html).toContain('192,000원')
    expect(summary).toContain('377,911,922')
    expect(summary).toContain('2,088원')
    expect(rewards).toContain('69,445,000')
    expect(rewards).toContain('67,357원')
    expect(html.includes('과거 분석')).toBe(ended)
    expect(html.includes('판매 종료')).toBe(ended)
    expect(html.includes('조회 중')).toBe(!ended)
  }
})

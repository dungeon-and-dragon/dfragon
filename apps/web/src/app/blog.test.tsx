import { createRequestHandler, defaultRenderHandler } from '@tanstack/react-router/ssr/server'
import { afterAll, afterEach, expect, it, vi } from 'vitest'
import type { BlogPost } from '#entities/blog'
import { analysis, packagePost } from '#testing/story-support/package-fixture'
import { getRouter } from './router'

const SITE_NAVIGATION = /<nav[^>]*aria-label="사이트 메뉴"[^>]*>[\s\S]*?<\/nav>/
const ARTICLE_HEADER = /<header class="blog-header">[\s\S]*?<\/header>/
const PACKAGE_SUMMARY = /<dl class="package-summary"[^>]*>[\s\S]*?<\/dl>/g
const BLOG_INDEX = /<div class="blog-index">[\s\S]*?<\/div>/
const CURRENT_ARTICLE = /aria-current="page"[^>]*>같은 이름의 파티원 찾기<\/a>/
const RELATED_TOOL_LINK = /href="\/lab\/multisearch"[^>]*>멀티서치<\/a>/

const { blogFixture } = vi.hoisted(() => {
  vi.stubEnv('DFRAGON_API_ORIGIN', 'http://api.internal.test:3000')

  return { blogFixture: { posts: undefined as readonly BlogPost[] | undefined } }
})

vi.mock('#app/site.css?url', () => ({ default: '/assets/site.css' }))
vi.mock('#entities/blog', async (importOriginal) => {
  const original = await importOriginal<typeof import('#entities/blog')>()

  return {
    ...original,
    get publishedBlogPosts() {
      if (blogFixture.posts !== undefined) {
        return blogFixture.posts
      }

      return original.publishedBlogPosts
    }
  }
})

afterEach(() => {
  vi.useRealTimers()
  blogFixture.posts = undefined
})

afterAll(() => {
  vi.unstubAllEnvs()
})

function renderBlogPath(pathname: string): Promise<Response> {
  const request = new Request(`http://localhost${pathname}`)
  const handler = createRequestHandler({
    createRouter: getRouter,
    request
  })

  return handler(defaultRenderHandler)
}

it('글이 없는 블로그 목록을 서버에서 렌더링하고 색인을 막는다', async () => {
  blogFixture.posts = []
  const response = await renderBlogPath('/blog')
  const html = await response.text()

  expect(response.status).toBe(200)
  expect(html).toContain('아직 등록된 글이 없습니다.')
  expect(html).not.toContain('href="/blog/forest-band"')
  expect(html).toContain('<title>블로그 - DFragon</title>')
  expect(html).toContain('name="robots" content="noindex"')
  expect(html).not.toContain('rel="canonical"')
})

it('없는 글과 시안, 개발 사이트에만 있는 글은 직접 주소를 열면 404를 렌더링한다', async () => {
  for (const slug of [
    'missing',
    'professions-leveling',
    'multisearch-ocr',
    '동명-파티원',
    'example-multisearch-ocr'
  ]) {
    const pathname = `/blog/${encodeURIComponent(slug)}`
    const response = await renderBlogPath(pathname)
    const html = await response.text()

    expect(response.status).toBe(404)
    expect(html).toContain('없는 주소입니다.')
    expect(html).not.toContain('아직 등록된 글이 없습니다.')
  }
})

it('한글 주소의 공개 글을 직접 열면 글과 현재 메뉴, 발행 시각, 목차, 도구 링크를 서버에서 그린다', async () => {
  blogFixture.posts = [
    {
      slug: '동명-파티원',
      title: '같은 이름의 파티원 찾기',
      published: true,
      publishedAt: '2026-12-19T09:20:00Z',
      lead: '파티원의 이름으로 캐릭터를 검색합니다.',
      tool: { to: '/lab/multisearch', label: '멀티서치' },
      sections: [{ id: 'results', title: '결과 확인하기', body: '서버와 명성을 확인합니다.' }]
    }
  ]
  const pathname = `/blog/${encodeURIComponent('동명-파티원')}`
  const index = await renderBlogPath('/blog')
  const indexHtml = await index.text()
  expect(indexHtml).toContain(`href="${pathname}"`)
  expect(indexHtml).toContain('href="https://dfragon.com/blog"')
  expect(indexHtml).not.toContain('name="robots" content="noindex"')

  const response = await renderBlogPath(pathname)
  const html = await response.text()
  const nav = html.match(SITE_NAVIGATION)?.[0]
  const header = html.match(ARTICLE_HEADER)?.[0]

  expect(response.status).toBe(200)
  expect(html).toContain('<title>같은 이름의 파티원 찾기 - DFragon</title>')
  expect(html).toContain(`href="https://dfragon.com${pathname}"`)
  expect(nav).toMatch(CURRENT_ARTICLE)
  expect(header).toContain('2026-12-19 18:20')
  expect(html).toContain('href="#results"')
  expect(html).toContain('id="results"')
  expect(html).toContain('서버와 명성을 확인합니다.')
  expect(header).toMatch(RELATED_TOOL_LINK)
})

it('패키지 글의 발행 요약, 네 표와 판매 종료 상태를 시세 요청 없이 서버에서 그린다', async () => {
  const path = '/blog/' + packagePost.slug
  blogFixture.posts = [packagePost]
  const response = await renderBlogPath(path)
  const html = await response.text()
  expect(response.status).toBe(200)
  expect(html).toContain('381,500원')
  expect(html).toContain('144,494원')
  for (const section of ['market', 'routes', 'rounds', 'rewards']) {
    expect(html).toContain('aria-labelledby="' + section + '"')
  }
  expect(html).toContain('10회 이득 (원)')
  expect(html).toContain('23,000,000')
  expect(html).toContain('조회 중')
  expect(html).not.toContain('aria-labelledby="latest"')
  blogFixture.posts = [
    { ...packagePost, analysis: { ...analysis, saleEndsAt: '2020-01-01T00:00:00Z' } }
  ]
  const ended = await renderBlogPath(path)
  const past = await ended.text()
  expect(past).toContain('판매 종료')
  expect(past).toContain('과거 분석')
  expect(past).toContain('144,494원')
})

it('공개 목록과 좌측 메뉴에 숲속의 유랑악단 글이 보이고 예시 글은 보이지 않는다', async () => {
  const response = await renderBlogPath('/blog')
  const html = await response.text()
  const link = 'href="/blog/forest-band"'

  expect(response.status).toBe(200)
  expect(html).toContain('rel="canonical" href="https://dfragon.com/blog"')
  expect(html).not.toContain('name="robots" content="noindex"')
  expect(html).not.toContain('/blog/example-')
  expect(html.match(SITE_NAVIGATION)?.[0]).toContain(link)
  expect(html.match(BLOG_INDEX)?.[0]).toContain(link)
})

it('숲속의 유랑악단 판매 종료 전후로 과거 분석 표시만 바뀌고 공개 주소와 발행 시세는 유지된다', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  for (const [time, ended] of [
    ['2026-12-31T05:59:59+09:00', false],
    ['2026-12-31T06:00:00+09:00', true]
  ] as const) {
    vi.setSystemTime(Date.parse(time))
    const response = await renderBlogPath('/blog/forest-band')
    const html = await response.text()
    expect(response.status).toBe(200)
    expect(html).toContain('rel="canonical" href="https://dfragon.com/blog/forest-band"')
    expect(html).not.toContain('name="robots" content="noindex"')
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

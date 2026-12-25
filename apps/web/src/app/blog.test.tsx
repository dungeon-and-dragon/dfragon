import { createRequestHandler, defaultRenderHandler } from '@tanstack/react-router/ssr/server'
import { afterAll, afterEach, expect, it, vi } from 'vitest'
import type { BlogPost } from '#entities/blog'
import { getRouter } from './router'

const SITE_NAVIGATION = /<nav[^>]*aria-label="사이트 메뉴"[^>]*>[\s\S]*?<\/nav>/
const ARTICLE_HEADER = /<header class="blog-header">[\s\S]*?<\/header>/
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
  expect(html).toContain('<title>블로그 - DFragon</title>')
  expect(html).toContain('name="robots" content="noindex"')
  expect(html).not.toContain('rel="canonical"')
})

it('없는 글과 시안, 개발 사이트에만 있는 글은 직접 주소를 열면 404를 렌더링한다', async () => {
  for (const slug of ['missing', 'multisearch-ocr', '동명-파티원', 'example-multisearch-ocr']) {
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

it('전문직업 공개 글에 목차, 계산기, 참고 금액과 해체기 비용을 서버에서 그린다', async () => {
  const path = '/blog/professions-leveling'
  const index = await renderBlogPath('/blog')
  expect(await index.text()).toContain('href="/blog/professions-leveling"')

  const response = await renderBlogPath(path)
  const html = await response.text()
  const header = html.match(ARTICLE_HEADER)?.[0]
  expect(response.status).toBe(200)
  expect(html).toContain('href="https://dfragon.com/blog/professions-leveling"')
  expect(header).toContain('2026-12-25 22:00')
  expect(header).toContain('href="/professions"')
  expect(header).toContain('전문직업 계산기')
  for (const id of [
    'overview',
    'summary',
    'alchemist',
    'doll-controller',
    'enchanter',
    'disjointer',
    'faq'
  ]) {
    expect(html).toContain(`href="#${id}"`)
    expect(html).toContain(`id="${id}"`)
  }
  expect(html).toContain('2026-12-25 기준 참고 금액')
  for (const amount of [
    '1,887,193',
    '1,724,275',
    '2,741,595',
    '2,234,492',
    '2,054,736',
    '1,565,296',
    '2,580,000'
  ]) {
    expect(html).toContain(amount)
  }
  expect(html).toContain('258만')
  expect(html).toContain('해체기 관리 비용')
  expect(html).toContain('600,000')
  expect(html).toContain('60,000')
})

import { createRequestHandler, defaultRenderHandler } from '@tanstack/react-router/ssr/server'
import { afterAll, expect, it, vi } from 'vitest'
import { getRouter } from './router'

const SAMPLE_POSTS = [
  { path: '/blog/example-multisearch-ocr', tool: '/lab/multisearch', section: 'name-area' },
  { path: '/blog/example-equipment-simulator', tool: '/simulator', section: 'choose-slot' }
] as const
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

it('개발 홈에 네 분류의 예시 소식과 도구, 통계, 예시 글의 링크를 그린다', async () => {
  const response = await renderPath('/')
  const html = await response.text()
  const main = html.match(MAIN)?.[0]

  expect(response.status).toBe(200)
  expect(main?.match(EXAMPLE_LABEL)).toHaveLength(6)
  expect(main).not.toContain('아직 등록된 소식이 없습니다.')
  for (const category of ['tool', 'stats', 'update', 'blog']) {
    expect(main).toContain(`data-category="${category}"`)
  }

  for (const path of [
    '/soul-prices',
    '/simulator',
    '/stats',
    '/search',
    ...SAMPLE_POSTS.map((post) => post.path)
  ]) {
    expect(main).toContain(`href="${path}"`)
  }
  expect(html).not.toContain('http://dfragon-api-dev:3000')
})

it('개발 블로그 목록과 글을 열면 예시 글, 제목 앵커와 관련 도구 링크가 보인다', async () => {
  const index = await renderPath('/blog')
  const indexHtml = await index.text()
  const indexMain = indexHtml.match(MAIN)?.[0]

  expect(index.status).toBe(200)
  expect(indexHtml).toContain('name="robots" content="noindex"')
  expect(indexHtml).not.toContain('rel="canonical"')
  expect(indexMain).toContain('href="/blog/professions-leveling"')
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

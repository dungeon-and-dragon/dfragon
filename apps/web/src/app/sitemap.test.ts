import { readFileSync } from 'node:fs'
import { afterAll, expect, it, vi } from 'vitest'

// 서버 쪽 API 주소는 module을 읽을 때 정하므로 router를 import하기 전에 넣는다.
vi.hoisted(() => {
  vi.stubEnv('DFRAGON_API_ORIGIN', 'http://api.internal.test:3000')
})

// 모든 route module을 읽는 데 시간이 들어, 테스트 제한 시간에 들지 않게 파일을 읽을 때 import한다.
import { publishedBlogPosts, blogPostPath } from '#entities/blog'
import { getRouter } from './router'

const SITE_ORIGIN = 'https://dfragon.com'
const SITEMAP_LOC_PATTERN = /<loc>(.*?)<\/loc>/g
const LLMS_LINK_PATTERN = /\]\(([^)]+)\)/g

afterAll(() => {
  vi.unstubAllEnvs()
})

function sitemapUrls(): string[] {
  const xml = readFileSync(new URL('../../public/sitemap.xml', import.meta.url), 'utf8')

  return [...xml.matchAll(SITEMAP_LOC_PATTERN)].map(([, url]) => url ?? '')
}

type Head = { links?: { rel: string; href: string }[]; meta?: Record<string, string>[] }

it('sitemap의 주소는 모두 있는 route이고, 그 화면이 같은 주소를 canonical로 내며 noindex가 아니다', () => {
  const router = getRouter()
  const urls = sitemapUrls()

  expect(urls).toContain(`${SITE_ORIGIN}/soul-prices`)

  for (const url of urls) {
    expect(url.startsWith(SITE_ORIGIN)).toBe(true)

    const pathname = url.slice(SITE_ORIGIN.length)
    const [matchedRoutes, params, foundRoute] = router.getMatchedRoutes(pathname)
    const head = matchedRoutes.at(-1)?.options.head as ((context: object) => Head) | undefined
    const context = { params, loaderData: undefined, match: { search: {} } }
    const { links = [], meta = [] } = head?.(context) ?? {}

    expect(foundRoute, url).toBeDefined()
    expect(links, url).toContainEqual({ rel: 'canonical', href: url })
    expect(
      meta.some(({ name }) => name === 'robots'),
      url
    ).toBe(false)
  }
})

it.each(['/professions', '/lab/activity', '/lab/auction-orbs', '/lab/epic-souls'])(
  'sitemap에 %s 공개 도구 주소를 싣는다',
  (path) => {
    expect(sitemapUrls()).toContain(`${SITE_ORIGIN}${path}`)
  }
)

it('robots.txt는 운영 사이트의 sitemap 주소를 알린다', () => {
  const robots = readFileSync(new URL('../../public/robots.txt', import.meta.url), 'utf8')

  expect(robots.split('\n')).toContain(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`)
})

it('robots.txt는 /api/ 경로를 막는다', () => {
  const robots = readFileSync(new URL('../../public/robots.txt', import.meta.url), 'utf8')

  expect(robots.split('\n')).toContain('Disallow: /api/')
})

it('llms.txt가 링크로 알리는 주소는 sitemap의 주소와 같다', () => {
  const llms = readFileSync(new URL('../../public/llms.txt', import.meta.url), 'utf8')
  const linked = [...llms.matchAll(LLMS_LINK_PATTERN)].map(([, url]) => url ?? '')

  expect(linked.toSorted()).toEqual(sitemapUrls().toSorted())
})

it('아카이브 목록과 각 기록 화면은 공개 주소 목록에서 빼고 noindex로 유지한다', () => {
  const router = getRouter()
  const llms = readFileSync(new URL('../../public/llms.txt', import.meta.url), 'utf8')
  const urls = sitemapUrls()

  expect(urls.some((url) => url.startsWith(`${SITE_ORIGIN}/clears`))).toBe(false)
  expect(urls).not.toContain(`${SITE_ORIGIN}/stats`)

  for (const path of [
    '/archive',
    '/clears',
    '/clears/michaela',
    '/clears/closed/nightmare',
    '/stats/jobs',
    '/stats/skills-before-after'
  ]) {
    expect(urls).not.toContain(`${SITE_ORIGIN}${path}`)
    expect(llms).not.toContain(path)

    const [matches, params, found] = router.getMatchedRoutes(path)
    const head = matches.at(-1)?.options.head as ((context: object) => Head) | undefined
    const metadata = head?.({ params, match: { search: {} }, loaderData: undefined })

    expect(found, path).toBeDefined()
    expect(metadata?.meta, path).toContainEqual({ name: 'robots', content: 'noindex' })
    expect(metadata?.links, path).toEqual([])
  }
})

it('검색과 공지사항은 sitemap에 싣고 기존 검색 주소, 취소한 글과 예시 글, 쿼리 주소는 뺀다', () => {
  const urls = sitemapUrls()

  expect(urls).toContain(`${SITE_ORIGIN}/`)
  expect(urls).toContain(`${SITE_ORIGIN}/notices`)
  expect(urls).not.toContain(`${SITE_ORIGIN}/search`)
  expect(urls).not.toContain(`${SITE_ORIGIN}/blog/professions-leveling`)
  expect(urls.some((url) => url.includes('/blog/example-'))).toBe(false)
  expect(urls.some((url) => new URL(url).search !== '')).toBe(false)
})

it('sitemap과 llms.txt에 블로그 목록과 공개한 글만 싣는다', () => {
  const urls = sitemapUrls().filter((url) => url.startsWith(SITE_ORIGIN + '/blog'))
  const articles = publishedBlogPosts.map((post) => SITE_ORIGIN + blogPostPath(post.slug))

  expect(articles).toContain(SITE_ORIGIN + '/blog/forest-band')
  expect(urls.toSorted()).toEqual([SITE_ORIGIN + '/blog', ...articles].toSorted())
})

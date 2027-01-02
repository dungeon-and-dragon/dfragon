import { readFileSync } from 'node:fs'
import { afterAll, expect, it, vi } from 'vitest'

// 서버 쪽 API 주소는 module을 읽을 때 정하므로 router를 import하기 전에 넣는다.
vi.hoisted(() => {
  vi.stubEnv('DFRAGON_API_ORIGIN', 'http://api.internal.test:3000')
})

// 모든 route module을 읽는 데 시간이 들어, 테스트 제한 시간에 들지 않게 파일을 읽을 때 import한다.
import { getRouter } from './router'
import { sitemap, llms as renderLlms } from './site-index'

const SITE_ORIGIN = 'https://dfragon.com'
const SITEMAP_LOC_PATTERN = /<loc>(.*?)<\/loc>/g
const LLMS_LINK_PATTERN = /\]\(([^)]+)\)/g

afterAll(() => {
  vi.unstubAllEnvs()
})

function sitemapUrls(): string[] {
  const xml = sitemap([])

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
    const matches = matchedRoutes.map((route) => ({ routeId: route.id, search: {} }))
    const match = matches.at(-1)
    const context = { params, loaderData: undefined, match, matches }
    const { links = [], meta = [] } = head?.(context) ?? {}

    expect(foundRoute, url).toBeDefined()
    expect(links, url).toContainEqual({ rel: 'canonical', href: url })
    expect(
      meta.some(({ name, content }) => name === 'robots' && content.includes('noindex')),
      url
    ).toBe(false)
  }
})

it.each([
  '/simulator',
  '/skill-code',
  '/amplify',
  '/professions',
  '/professions/alchemist',
  '/professions/doll-controller',
  '/professions/enchanter',
  '/lab/activity',
  '/lab/auction-orbs',
  '/lab/epic-souls'
])('sitemap에 %s 공개 도구 주소를 싣는다', (path) => {
  expect(sitemapUrls()).toContain(`${SITE_ORIGIN}${path}`)
})

it('robots.txt는 운영 사이트의 sitemap 주소를 알린다', () => {
  const robots = readFileSync(new URL('../../public/robots.txt', import.meta.url), 'utf8')

  expect(robots.split('\n')).toContain(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`)
})

it('robots.txt에서 Googlebot-Image는 Googlebot과 같은 공개 경로에 접근할 수 있다', () => {
  const robots = readFileSync(new URL('../../public/robots.txt', import.meta.url), 'utf8')
  const search = robots
    .split('\n\n')
    .find((block) => block.split('\n').includes('User-agent: Googlebot'))

  expect(search).toContain('User-agent: Googlebot-Image')
  expect(search).toContain('Allow: /')
  expect(search).toContain('Disallow: /api/')
  expect(search).toContain('Disallow: /c/*/*/')
  expect(search).toContain('Disallow: /c/*?')
})

it('robots.txt는 /api/ 경로를 막는다', () => {
  const robots = readFileSync(new URL('../../public/robots.txt', import.meta.url), 'utf8')

  expect(robots.split('\n')).toContain('Disallow: /api/')
})

it('robots.txt는 AI 검색 에이전트에 공개 경로만 허용하고 AI 학습 크롤러는 차단한다', () => {
  const robots = readFileSync(new URL('../../public/robots.txt', import.meta.url), 'utf8')
  const blocks = robots.split('\n\n')
  const aiSearchBlock = blocks.find((block) => block.includes('User-agent: ChatGPT-User'))
  const aiTrainBlock = blocks.find((block) => block.includes('User-agent: GPTBot'))

  expect(aiSearchBlock).toContain('User-agent: OAI-SearchBot')
  expect(aiSearchBlock).toContain('User-agent: Perplexity-User')
  expect(aiSearchBlock).toContain('User-agent: Claude-User')
  expect(aiSearchBlock).toContain('User-agent: Google-Agent')
  expect(aiSearchBlock).toContain('Allow: /')
  expect(aiSearchBlock).toContain('Disallow: /api/')
  expect(aiSearchBlock).toContain('Disallow: /c/')
  expect(aiSearchBlock).not.toContain('Disallow: /\n')

  expect(aiTrainBlock).toContain('User-agent: ClaudeBot')
  expect(aiTrainBlock).toContain('User-agent: Google-Extended')
  expect(aiTrainBlock).toContain('Disallow: /')
})

it('llms.txt는 계산기 설명과 블로그 글 요약을 포함하고 sitemap.xml은 부정확한 lastmod를 넣지 않는다', () => {
  const post = {
    kind: 'blog' as const,
    slug: 'amplify-expected-cost',
    title: '강화, 증폭 계산기에서 기대 비용과 운 분포 50%는 왜 다를까요?',
    summary: '일반 증폭 비용을 기하분포로 계산합니다.',
    publishedAt: '2026-12-30T11:44:55.835Z',
    sortOrder: 0,
    category: null,
    toolPath: null,
    baselineDate: null,
    analysisKey: null,
    hasBody: true
  }
  const llms = renderLlms([post])
  const xml = sitemap([post])

  expect(llms).toContain(
    '- [던파 강화, 증폭 기댓값 계산기](https://dfragon.com/amplify): 던전앤파이터(던파) 115레벨 강화, 증폭 기댓값 계산기.'
  )
  expect(llms).toContain(
    `- [${post.title}](https://dfragon.com/blog/amplify-expected-cost): ${post.summary}`
  )
  expect(xml).toContain('<url><loc>https://dfragon.com/blog/amplify-expected-cost</loc></url>')
  expect(xml).not.toContain('<lastmod>')
})

it('llms.txt가 링크로 알리는 주소는 sitemap의 주소와 같다', () => {
  const llms = renderLlms([])
  expect(llms).toContain(
    '> 던전앤파이터 캐릭터와 모험단을 검색하고, 장비 시뮬레이터, 파티 멀티서치'
  )
  const linked = [...llms.matchAll(LLMS_LINK_PATTERN)].map(([, url]) => url ?? '')

  expect(linked.toSorted()).toEqual(sitemapUrls().toSorted())
})

it('아카이브 목록과 각 기록 화면은 공개 주소 목록에서 빼고 noindex로 유지한다', () => {
  const router = getRouter()
  const llms = renderLlms([])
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

it('검색과 공지사항은 sitemap에 싣고 기존 검색 주소, 빈 블로그 목록, 취소한 글과 예시 글, 쿼리 주소는 뺀다', () => {
  const urls = sitemapUrls()

  expect(urls).toContain(`${SITE_ORIGIN}/`)
  expect(urls).toContain(`${SITE_ORIGIN}/notices`)
  expect(urls).not.toContain(`${SITE_ORIGIN}/search`)
  expect(urls).not.toContain(`${SITE_ORIGIN}/blog`)
  expect(urls).not.toContain(`${SITE_ORIGIN}/blog/forest-band`)
  expect(urls).not.toContain(`${SITE_ORIGIN}/blog/professions-leveling`)
  expect(urls.some((url) => url.includes('/blog/example-'))).toBe(false)
  expect(urls.some((url) => new URL(url).search !== '')).toBe(false)
})

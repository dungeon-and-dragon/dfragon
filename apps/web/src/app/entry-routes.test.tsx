import { createRequestHandler, defaultRenderHandler } from '@tanstack/react-router/ssr/server'
import { http, HttpResponse } from 'msw'
import { fameRankingFixture } from '#entities/ranking/api/fame-ranking.fixture'
import { soulPricesHandlers } from '#pages/home/api/soul-prices.handlers'
import { labItemsHandlers } from '#pages/lab/api/lab-items.handlers'
import { forestBand } from '#testing/test-support/site-posts'
import { afterAll, expect, it, vi } from 'vitest'
import { server } from '#testing/test-support/msw-server'
import { getRouter } from './router'
import { startInstance } from './start'

const SELECTED_ALL_TAB = /<button[^>]*aria-selected="true"[^>]*>전체<\/button>/
const MENU_SIDEBAR = /<aside\b[^>]*class="[^"]*\bsite-sidebar\b[^"]*"[^>]*>[\s\S]*?<\/aside>/
const MENU_DIALOG =
  /<dialog\b[^>]* id="([^"]+)"[^>]*aria-label="사이트 메뉴"[^>]*>[\s\S]*?<\/dialog>/
const FOOTER = /<footer\b[^>]*>[\s\S]*?<\/footer>/
const MENU_OPEN = /<button\b[^>]*command="show-modal"[^>]*>/
const MENU_CLOSE = /<button\b[^>]*command="close"[^>]*>/
const MENU_NAV = /<nav\b[^>]*aria-label="사이트 메뉴"[^>]*>([\s\S]*?)<\/nav>/
const MENU_LINK = /<a\b[^>]*href="([^"]+)"/g
const MORE_TRIGGER = /<button\b[^>]*aria-expanded="false"[^>]*>[\s\S]*?더보기[\s\S]*?<\/button>/
const MORE_PANEL = /<div\b[^>]* inert=""[^>]*>([\s\S]*?)<\/div>/
const NAVER_VERIFICATION = /<meta name="naver-site-verification" content="[a-f0-9]{40}"\/>/g
const SEARCH_FORM = /<form[^>]*role="search"/

vi.hoisted(() => {
  vi.stubEnv('DFRAGON_API_ORIGIN', 'http://api.internal.test:3000')
})

vi.mock('#app/site.css?url', () => ({ default: '/assets/site.css' }))

afterAll(() => {
  vi.unstubAllEnvs()
})

async function renderPath(path: string): Promise<Response> {
  const request = new Request(`http://localhost${path}`)
  const { defaultSsr } = await startInstance.getOptions()
  const handler = createRequestHandler({
    createRouter: () => {
      const router = getRouter()
      router.options.defaultSsr = defaultSsr

      return router
    },
    request
  })

  return handler(defaultRenderHandler)
}

it.each([
  ['/amplify', '던파 강화, 증폭 기댓값 계산기'],
  ['/professions', '전문직업 계산기'],
  ['/professions/alchemist', '연금술사 계산기'],
  ['/professions/doll-controller', '인형사 계산기'],
  ['/professions/enchanter', '마법부여가 계산기']
])('%s의 서버 HTML에는 해당 화면의 제목과 대표 주소만 둔다', async (path, title) => {
  const response = await renderPath(path)
  const [head] = (await response.text()).split('</head>')

  expect(response.status).toBe(200)
  expect(head).toContain(`<title>${title} - DFragon 디프래곤</title>`)
  expect(head).toContain(`property="og:title" content="${title} - DFragon 디프래곤"`)
  expect(head?.split('property="og:title"')).toHaveLength(2)
  expect(head).toContain(`property="og:url" content="https://dfragon.com${path}"`)
  expect(head?.split('rel="canonical"')).toHaveLength(2)
  expect(head).toContain(`<link rel="canonical" href="https://dfragon.com${path}"/>`)
})

it.each([
  ['/simulator', '장비 시뮬레이터', 'role="search"'],
  ['/skill-code', '스킬 비교', 'placeholder="캐릭터명 또는 스킬 트리 코드"']
])('%s의 공개 입력 화면은 API 조회 없이 SSR하고 색인을 허용한다', async (path, title, input) => {
  const requested = vi.fn()
  server.events.on('request:start', requested)

  try {
    const response = await renderPath(path)
    const [head, body] = (await response.text()).split('</head>')

    expect(response.status).toBe(200)
    expect(head).toContain(`<title>${title} - DFragon 디프래곤</title>`)
    expect(head).toContain(`property="og:title" content="${title} - DFragon 디프래곤"`)
    expect(head).toContain(`<link rel="canonical" href="https://dfragon.com${path}"/>`)
    expect(head).not.toContain('noindex')
    expect(body).toContain(input)
    expect(requested).not.toHaveBeenCalled()
  } finally {
    server.events.removeListener('request:start', requested)
  }
})

it.each([
  ['/find', '직업, 세트, 무기'],
  ['/simulator', '장비 점수'],
  ['/skill-code', '스킬 트리 코드'],
  ['/lab/multisearch', '스크린샷'],
  ['/lab/enchants', '마법부여 카드'],
  ['/soul-prices', '계시 하나당'],
  ['/professions', '연금술사, 인형사, 마법부여가'],
  ['/professions/alchemist', '연금술사 제작법'],
  ['/professions/doll-controller', '인형사 제작법'],
  ['/professions/enchanter', '보주'],
  ['/dungeon-life', 'NPC 상점'],
  ['/lab/activity', '클리어 기록'],
  ['/lab/auction-orbs', '경매 보주'],
  ['/lab/epic-souls', '에픽 소울'],
  ['/notices', '업데이트 소식'],
  ['/blog', '패키지']
])('%s의 검색 설명과 공유 설명은 해당 화면의 기능을 안내한다', async (path, topic) => {
  server.use(soulPricesHandlers.prices, labItemsHandlers.items)
  const response = await renderPath(path)
  const [head] = (await response.text()).split('</head>')
  const description = head.split('name="description" content="')[1]?.split('"')[0]

  expect(response.status).toBe(200)
  expect(description).toContain(topic)
  expect(head.split('name="description"')).toHaveLength(2)
  expect(head.split('property="og:description"')).toHaveLength(2)
  expect(head).toContain(`property="og:description" content="${description}"`)
  expect(head).toContain(`name="twitter:description" content="${description}"`)
})

it.each([
  ['/?characterName=합성&serverId=all', '검색'],
  ['/?adventureName=합성', '검색'],
  ['/c/prey/sample/simulator', '장비 시뮬레이터'],
  ['/adventures/owned/sample', '모험단 활동'],
  ['/adventures/owned/sample/equipment', '모험단 장비'],
  ['/adventures/owned/sample/timeline', '모험단 타임라인'],
  ['/simulator?characterName=합성&serverId=all', '장비 시뮬레이터'],
  ['/simulator?characterName=&serverId=cain', '장비 시뮬레이터'],
  ['/skill-code?from=share', '스킬 비교']
])('%s는 서버에서 API 조회 없이 제목과 noindex를 낸다', async (path, title) => {
  const requested = vi.fn()
  server.events.on('request:start', requested)

  try {
    const response = await renderPath(path)
    const [head] = (await response.text()).split('</head>')

    expect(response.status).toBe(200)
    expect(head).toContain(`<title>${title} - DFragon 디프래곤</title>`)
    expect(head).toContain(`property="og:title" content="${title} - DFragon 디프래곤"`)
    expect(head).toContain('name="robots" content="noindex"')
    expect(head).not.toContain('rel="canonical"')
    expect(requested).not.toHaveBeenCalled()
  } finally {
    server.events.removeListener('request:start', requested)
  }
})

it.each([
  '/missing',
  '/c/invalid/sample',
  '/c/prey/sample%21',
  '/c/invalid/sample/simulator',
  '/c/prey/sample%21/simulator'
])('%s는 API 조회 없이 404와 기본 제목, noindex를 낸다', async (path) => {
  const requested = vi.fn()
  server.events.on('request:start', requested)

  try {
    const response = await renderPath(path)
    const [head] = (await response.text()).split('</head>')

    expect(response.status).toBe(404)
    expect(head).toContain('<title>DFragon 디프래곤</title>')
    expect(head).toContain('property="og:title" content="DFragon 디프래곤"')
    expect(head).toContain('name="robots" content="noindex"')
    expect(head).not.toContain('rel="canonical"')
    expect(requested).not.toHaveBeenCalled()
  } finally {
    server.events.removeListener('request:start', requested)
  }
})

it.each(['/find?utm_source=share', '/find?foo=bar'])(
  '%s는 랭킹 조회와 ItemList를 생략한다',
  async (path) => {
    const ranking = vi.fn(() => HttpResponse.json(fameRankingFixture.firstPage))
    server.use(http.get('*/rankings/fame', ranking))
    const response = await renderPath(path)
    const [head] = (await response.text()).split('</head>')

    expect(response.status).toBe(200)
    expect(head).toContain('<title>조건 검색 - DFragon 디프래곤</title>')
    expect(head).not.toContain('"@type":"ItemList"')
    expect(ranking).not.toHaveBeenCalled()
  }
)

it.each([
  ['blog', 'blog', 'BlogPosting'],
  ['notices', 'notice', 'Article']
])(
  '%s 상세는 글 요약과 발행일을 메타 태그와 구조화 데이터에 넣는다',
  async (section, kind, type) => {
    const post = { ...forestBand, kind, analysisKey: null, bodyMarkdown: '본문' }
    server.use(http.get(`*/site-posts/${kind}/${post.slug}`, () => HttpResponse.json(post)))
    const path = `/${section}/${post.slug}`
    const response = await renderPath(path)
    const [head] = (await response.text()).split('</head>')

    expect(response.status).toBe(200)
    expect(head).toContain(`<title>${post.title} - DFragon 디프래곤</title>`)
    expect(head).toContain(`property="og:title" content="${post.title} - DFragon 디프래곤"`)
    expect(head).toContain(`name="description" content="${post.summary}"`)
    expect(head).toContain(`property="og:description" content="${post.summary}"`)
    expect(head?.split('name="description"')).toHaveLength(2)
    expect(head?.split('property="og:description"')).toHaveLength(2)
    expect(head).toContain('property="og:type" content="article"')
    expect(head).not.toContain('property="og:type" content="website"')
    expect(head).toContain(`property="article:published_time" content="${post.publishedAt}"`)
    expect(head).toContain(`"@type":"${type}"`)
    expect(head).toContain(`"headline":"${post.title}"`)
    expect(head).toContain(`"description":"${post.summary}"`)
    expect(head).toContain(`"datePublished":"${post.publishedAt}"`)
    expect(head).toContain(`"url":"https://dfragon.com${path}"`)
  }
)

it('/amplify는 SEO, GEO 메타 태그, WebApplication 그래프와 스크린 리더용 제목을 서버에서 그린다', async () => {
  const response = await renderPath('/amplify')
  const html = await response.text()
  const [head, body] = html.split('</head>')

  expect(response.status).toBe(200)
  expect(head).toContain('<title>던파 강화, 증폭 기댓값 계산기 - DFragon 디프래곤</title>')
  expect(head).toContain(
    'property="og:title" content="던파 강화, 증폭 기댓값 계산기 - DFragon 디프래곤"'
  )
  expect(head).toContain(
    'name="twitter:title" content="던파 강화, 증폭 기댓값 계산기 - DFragon 디프래곤"'
  )
  expect(head).toContain('증폭 이벤트 효율을 비교합니다.')
  expect(head?.split('name="description"')).toHaveLength(2)
  expect(head?.split('property="og:description"')).toHaveLength(2)
  expect(head).toContain('name="twitter:description"')
  expect(head).toContain('name="keywords"')
  expect(head).toContain('max-snippet:-1, max-image-preview:large, max-video-preview:-1')
  expect(head).toContain('"@type":"WebApplication"')
  expect(head).toContain('"@id":"https://dfragon.com/amplify#app"')
  expect(head).toContain('"url":"https://dfragon.com/blog/amplify-expected-cost"')
  expect(head).toContain('"@type":"BreadcrumbList"')
  expect(body).toContain('<h1 class="sr-only">던파 강화, 증폭 기댓값 계산기</h1>')
})

it('최신 주또주 주소는 직전에 조회한 공개 글의 게시 시각으로 계산기를 선택한다', async () => {
  const previous = { ...forestBand, hasBody: true }
  const latest = {
    ...previous,
    slug: 'awakening-calculator',
    analysisKey: '2027-awakening',
    publishedAt: '2027-01-01T00:00:00+09:00',
    sortOrder: 1
  }
  const unrelated = { ...latest, slug: 'update', analysisKey: null }
  const empty = {
    ...latest,
    slug: 'empty-calculator',
    publishedAt: '2027-01-02T00:00:00+09:00',
    hasBody: false
  }
  const notice = { ...empty, kind: 'notice', slug: 'calculator-notice', hasBody: true }
  let published = [notice, empty, unrelated, previous, latest]
  server.use(http.get('*/site-posts', () => HttpResponse.json({ posts: published })))

  const initial = await renderPath('/seriashop-packages/latest')

  expect(initial.status).toBe(307)
  expect(initial.headers.get('location')).toBe('/blog/awakening-calculator')

  published = [notice, empty, unrelated, previous]
  const fallback = await renderPath('/seriashop-packages/latest')

  expect(fallback.status).toBe(307)
  expect(fallback.headers.get('location')).toBe('/blog/forest-band')

  published = [notice, empty, unrelated]
  const missing = await renderPath('/seriashop-packages/latest')

  expect(missing.status).toBe(404)
  expect(missing.headers.has('location')).toBe(false)
})

it.each([
  { status: 200, reference: '시세 기준 2027-01-01 12:10', cost: '181,400원' },
  { status: 503, reference: '시세 기준 미확인', cost: '미확인' }
])(
  '시세 응답이 $status일 때 주또주 글과 구매 요약을 서버 HTML에 표시한다',
  async ({ status, reference, cost }) => {
    const post = {
      ...forestBand,
      slug: 'awakening-calculator',
      title: '던파 2027 각성의 서 패키지 주또주 계산기',
      summary: '경매장 시세로 10개 구매 부담액을 비교합니다.',
      analysisKey: '2027-awakening',
      bodyMarkdown: '회차별 보상을 확인하세요.'
    }
    server.use(
      http.get('*/site-posts/blog/awakening-calculator', () => HttpResponse.json(post)),
      http.get('*/blog/packages/2027-awakening/history', () =>
        status === 503
          ? new HttpResponse(null, { status })
          : HttpResponse.json({
              slug: post.analysisKey,
              revision: '2027-01-01.1',
              observedFrom: null,
              ended: false,
              scheduledAt: [],
              items: {}
            })
      ),
      http.get('*/blog/packages/2027-awakening/snapshot', () =>
        status === 503
          ? new HttpResponse(null, { status })
          : HttpResponse.json({
              slug: post.analysisKey,
              revision: '2027-01-01.1',
              goldRate: {
                wonPerMillionGold: 600,
                checkedAt: '2027-01-01T03:00:00.000Z',
                sampleCount: 9
              },
              quotes: [
                {
                  marketId: 'awakening-bundle',
                  kind: 'listing',
                  gold: 30_000_000,
                  checkedAt: '2027-01-01T03:10:00.000Z'
                }
              ]
            })
      )
    )

    const response = await renderPath('/blog/awakening-calculator')
    const [head, body] = (await response.text()).split('</head>')
    const article = body.split('<article')[1].split('</article>')[0]
    const burden = article.split('최저 실질 부담액')[1].split('</dd>')[0]

    expect(response.status).toBe(200)
    expect(head).toContain(`<title>${post.title} - DFragon 디프래곤</title>`)
    expect(head).toContain(`name="description" content="${post.summary}"`)
    expect(head).toContain('"@type":"Thing","name":"2027 각성의 서 패키지"')
    expect(head).not.toContain('"wordCount"')
    expect(article).toContain(reference)
    expect(burden).toContain(cost)
    expect(article).toContain('회차별 보상과 부담액')
  }
)

it('/blog/amplify-expected-cost는 계산기 연결과 블로그 메타 태그, 구조화 데이터 그래프를 서버에서 그린다', async () => {
  const post = {
    ...forestBand,
    kind: 'blog' as const,
    slug: 'amplify-expected-cost',
    title: '강화, 증폭 계산기에서 기대 비용과 운 분포 50%는 왜 다를까요?',
    summary: '방어구 +4에서 +5까지 일반 증폭하는 비용을 계산합니다.',
    analysisKey: null,
    bodyMarkdown: '## 계산\n\n[강화, 증폭 기댓값 계산기](/amplify) 기준을 설명합니다.'
  }
  server.use(http.get('*/site-posts/blog/amplify-expected-cost', () => HttpResponse.json(post)))

  const response = await renderPath('/blog/amplify-expected-cost')
  const [head] = (await response.text()).split('</head>')

  expect(response.status).toBe(200)
  expect(head).toContain('name="twitter:title"')
  expect(head).toContain('name="twitter:description"')
  expect(head).toContain('name="keywords"')
  expect(head).toContain('property="article:section" content="던전앤파이터"')
  expect(head).toContain('property="article:tag" content="강화, 증폭 기댓값"')
  expect(head).toContain('max-snippet:-1, max-image-preview:large, max-video-preview:-1')
  expect(head).toContain('"@type":"BlogPosting"')
  expect(head).toContain('"@id":"https://dfragon.com/blog/amplify-expected-cost#article"')
  expect(head).toContain('"@id":"https://dfragon.com/amplify#app"')
  expect(head).toContain('"@type":"BreadcrumbList"')
  expect(head).toContain('"wordCount":7')
})

it('첫 화면은 한글 읽기가 포함된 제목, 검색창, 대표 주소, WebSite 구조화 데이터를 SSR한다', async () => {
  const response = await renderPath('/')
  const html = await response.text()
  const [head] = html.split('</head>')

  expect(response.status).toBe(200)
  expect(head.match(NAVER_VERIFICATION)).toHaveLength(1)
  expect(head).toContain('<title>던파 캐릭터 검색, 장비 시뮬레이터 - DFragon 디프래곤</title>')
  expect(head).toContain(
    'property="og:title" content="던파 캐릭터 검색, 장비 시뮬레이터 - DFragon 디프래곤"'
  )
  const description =
    '던전앤파이터 캐릭터와 모험단을 검색하고, 장비 시뮬레이터, 파티 멀티서치, 강화와 증폭 계산기, 마법부여 시세까지 한곳에서 확인해 보세요.'
  expect(head).toContain(`name="description" content="${description}"`)
  expect(head).toContain(`property="og:description" content="${description}"`)
  expect(head).toContain('<link rel="canonical" href="https://dfragon.com/"/>')
  expect(head).toContain('"@type":"WebSite"')
  expect(head).toContain('"name":"DFragon"')
  expect(head).toContain('"alternateName":"디프래곤"')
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

it('공지사항의 서버 HTML에서 메뉴 열기와 닫기가 같은 창을 가리키고 더보기만 접혀 있다', async () => {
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
  const nav = dialog![0].match(MENU_NAV)![1]
  const [primary, more] = nav.split(MORE_TRIGGER)
  expect(primary).not.toContain(' inert=')
  expect(primary).not.toContain(' hidden=')
  expect([...primary.matchAll(MENU_LINK)].map((match) => match[1])).toEqual([
    '/',
    '/find',
    '/lab/multisearch',
    '/adventures',
    '/simulator',
    '/skill-code',
    '/lab/enchants',
    '/amplify'
  ])
  const panel = more.match(MORE_PANEL)![1]
  expect([...panel.matchAll(MENU_LINK)].map((match) => match[1])).toEqual([
    '/lab/epic-souls',
    '/lab/auction-orbs',
    '/lab/activity',
    '/soul-prices',
    '/professions',
    '/dungeon-life',
    '/archive'
  ])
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
      expect(html).toContain('<title>공지사항 - DFragon 디프래곤</title>')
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

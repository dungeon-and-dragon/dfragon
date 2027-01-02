import type { SitePostSummary } from '@dfragon/lib/site-posts'
import { blogPostPath, listSitePosts } from '#entities/blog'
import { isDevelopmentSite } from '#shared/config/development-site'
import { SITE_DESCRIPTION, siteUrl } from '#shared/lib/page-head'

type Page = { path: string; title: string; description?: string }

const screens: Page[] = [
  {
    path: '/',
    title: '캐릭터 검색',
    description: '전체 서버나 고른 서버의 캐릭터 이름 검색, 모험단 이름 검색'
  },
  { path: '/notices', title: '공지사항', description: '도구, 블로그, 통계, 업데이트 소식' },
  {
    path: '/find',
    title: '조건 검색',
    description: '직업, 세트, 무기, 명성과 점수 범위로 거른 캐릭터 목록'
  },
  {
    path: '/simulator',
    title: '장비 시뮬레이터',
    description: '캐릭터 검색 후 장비, 강화, 마법부여 변경 전후의 점수 비교'
  },
  {
    path: '/skill-code',
    title: '스킬 비교',
    description: '캐릭터 이름이나 스킬 트리 코드로 두 스킬 트리 비교'
  },
  {
    path: '/soul-prices',
    title: '소울 결정 가격',
    description: '소울 결정의 경매장 가격과 계시 한 개당 가격'
  },
  {
    path: '/dungeon-life',
    title: '던전앤라이프',
    description: '제작법, 재료 획득처, NPC 상점, 작물 수익'
  },
  {
    path: '/amplify',
    title: '던파 강화, 증폭 기댓값 계산기',
    description:
      '던전앤파이터(던파) 115레벨 강화, 증폭 기댓값 계산기. 실시간 경매장 시세로 일반, 안전, 최적 루트, 거지증폭 평균 비용과 운 분포(1~99%), 증폭 이벤트 효율을 비교합니다.'
  },
  {
    path: '/professions',
    title: '전문직업 계산기',
    description: '전문직업 제작법별 재료와 제작 비용 비교'
  },
  { path: '/professions/alchemist', title: '연금술사 계산기' },
  { path: '/professions/doll-controller', title: '인형사 계산기' },
  { path: '/professions/enchanter', title: '마법부여가 계산기' },
  {
    path: '/lab/activity',
    title: '활동 기록',
    description: '모험단 캐릭터의 주간 현황과 시즌별 레이드, 레기온 클리어 기록'
  },
  {
    path: '/lab/auction-orbs',
    title: '마부 현황',
    description: '모험단 캐릭터에 적용된 마법부여와 경매장 보주 비교'
  },
  {
    path: '/lab/enchants',
    title: '마법부여',
    description: '부위, 역할별 종결, 준종결 마법부여 카드와 칭호, 크리쳐, 오라의 경매장 최저가'
  },
  {
    path: '/lab/epic-souls',
    title: '숨은 에소찾기',
    description: '모험단 캐릭터의 에픽 장비를 레전더리로 낮출 때 돌려받는 에픽 소울 수량'
  },
  {
    path: '/lab/multisearch',
    title: '멀티서치',
    description: '파티, 공대 화면의 스크린샷이나 화면 공유에서 캐릭터 이름을 읽어 한 번에 조회'
  }
]

const terms: Page[] = [
  { path: '/terms', title: '이용약관' },
  { path: '/privacy', title: '개인정보처리방침' }
]

function postPages(posts: readonly SitePostSummary[]): Page[] {
  const pages: Page[] = []

  if (posts.some((post) => post.kind === 'blog')) {
    pages.push({ path: '/blog', title: '블로그' })
  }

  for (const { kind, slug, title, summary, hasBody } of posts) {
    if (kind === 'notice' && !hasBody) {
      continue
    }

    const path = kind === 'blog' ? blogPostPath(slug) : '/notices/' + encodeURIComponent(slug)
    const description = summary.replace(SPACE, ' ').trim()
    pages.push({ path, title, description: description || undefined })
  }

  return pages
}

export function sitemap(posts: readonly SitePostSummary[]) {
  const pages = [...screens, ...postPages(posts), ...terms]
  const urls = pages.map(({ path }) => '  <url><loc>' + siteUrl(path) + '</loc></url>')

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`
}

const SPACE = /\s+/g
const LINK_MARKUP = /[\\[\]<>]/g
function link({ title, path, description }: Page) {
  const label = title.replace(SPACE, ' ').replace(LINK_MARKUP, '\\$&')
  const suffix = description ? ': ' + description : ''

  return `- [${label}](${siteUrl(path)})${suffix}`
}

export function llms(posts: readonly SitePostSummary[]) {
  const pages = [...screens, ...postPages(posts)]

  return `# DFragon (디프래곤)

> ${SITE_DESCRIPTION}

검색 입력 화면, 공지사항, 블로그, 도구, 캐릭터, 길드 화면은 서버가 본문을 HTML로 내므로 script를 실행하지 않아도 읽을 수 있습니다. 게임 데이터는 Neople Open API에서 받습니다.

## 화면

${pages.map(link).join('\n')}

## 주소 형식

- 캐릭터: \`https://dfragon.com/c/{서버 ID}/{캐릭터 ID}\`. 장비 탭에서 장비, 서약, 버프 강화를 함께 볼 수 있습니다. 스킬, 아바타, 스탯, 이력, 장비 시뮬레이터 탭이 있습니다.
- 길드: \`https://dfragon.com/guilds/{길드 ID}\`. 길드원 목록입니다.

## 약관

${terms.map(link).join('\n')}
`
}

export async function indexResponse(format: 'xml' | 'txt', signal?: AbortSignal) {
  const headers = new Headers({ 'Cache-Control': 'no-store' })

  if (isDevelopmentSite) {
    headers.set('X-Robots-Tag', 'noindex')

    return new Response(null, { status: 404, headers })
  }

  const posts = await listSitePosts(signal).catch(() => null)

  if (!posts) {
    return new Response(null, { status: 503, headers })
  }

  const xml = format === 'xml'
  const body = xml ? sitemap(posts) : llms(posts)
  headers.set('Content-Type', xml ? 'application/xml; charset=utf-8' : 'text/plain; charset=utf-8')

  return new Response(body, { headers })
}

import { PRODUCT_NAME } from '@dfragon/lib'

// 검색 엔진과 링크 미리보기에 내는 주소는 dev나 로컬에서 그려도 운영 사이트의 주소다.
const SITE_ORIGIN = 'https://dfragon.com'
const SITE_TITLE = `${PRODUCT_NAME} 디프래곤`

export const SITE_DESCRIPTION =
  '던전앤파이터 캐릭터와 모험단을 검색하고, 장비 시뮬레이터, 파티 멀티서치, 강화와 증폭 계산기, 마법부여 시세까지 한곳에서 확인해 보세요.'

export const MAX_PREVIEW_ROBOTS =
  'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1'

export const SITE_ORGANIZATION = {
  '@type': 'Organization',
  '@id': `${SITE_ORIGIN}/#organization`,
  name: PRODUCT_NAME,
  url: SITE_ORIGIN,
  logo: {
    '@type': 'ImageObject',
    url: `${SITE_ORIGIN}/apple-touch-icon.png`,
    width: 180,
    height: 180
  }
} as const

export const DNF_GAME = {
  '@type': 'VideoGame',
  name: '던전앤파이터',
  alternateName: ['던파', 'Dungeon & Fighter']
} as const

// schema.org의 구조화 데이터(JSON-LD)다. '@context'는 pageHead가 붙인다.
export type StructuredData = Readonly<{ '@type': string } & Record<string, unknown>>
type StructuredDataInput = StructuredData | readonly StructuredData[]
export type BreadcrumbItem = Readonly<{ name: string; path: string }>

type PageHeadOptions = Readonly<{
  title: string | null
  path: string
  description?: string | null
  keywords?: readonly string[] | null
  author?: string | null
  robots?: string | null
  ogType?: 'website' | 'article'
  publishedAt?: string | null
  articleSection?: string | null
  articleTag?: string | null
  articleAuthor?: string | null
  indexed?: boolean
  structuredData?: StructuredDataInput | null
}>

type PageMeta =
  | { title: string }
  | { property: string; content: string }
  | { name: string; content: string }

type PageHead = {
  meta: PageMeta[]
  links: Array<{ rel: string; href: string }>
  scripts: Array<{ type: string; children: string }>
}

// script 안에 그대로 들어가므로, 이름에 든 '<'가 태그를 닫지 못하게 유니코드 표기로 바꾼다.
function structuredDataScript(structuredData: StructuredDataInput): {
  type: string
  children: string
} {
  const payload = Array.isArray(structuredData)
    ? { '@context': 'https://schema.org', '@graph': structuredData }
    : { '@context': 'https://schema.org', ...structuredData }
  const children = JSON.stringify(payload).replaceAll('<', '\\u003c')

  return { type: 'application/ld+json', children }
}

export function siteUrl(path: string): string {
  return `${SITE_ORIGIN}${path}`
}

export function breadcrumbList(items: readonly BreadcrumbItem[]): StructuredData {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map(({ name, path }, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name,
      item: siteUrl(path)
    }))
  }
}

export function pageTitleMeta(title: string | null): PageMeta[] {
  const fullTitle = title !== null ? `${title} - ${SITE_TITLE}` : SITE_TITLE

  return [{ title: fullTitle }, { property: 'og:title', content: fullTitle }]
}

export function pageHead({
  title,
  path,
  description,
  keywords,
  author,
  robots,
  ogType,
  publishedAt,
  articleSection,
  articleTag,
  articleAuthor,
  indexed = true,
  structuredData = null
}: PageHeadOptions): PageHead {
  const fullTitle = title !== null ? `${title} - ${SITE_TITLE}` : SITE_TITLE
  const url = siteUrl(path)
  const meta: PageMeta[] = [...pageTitleMeta(title), { property: 'og:url', content: url }]

  if (description) {
    meta.push(
      { name: 'description', content: description },
      { property: 'og:description', content: description },
      { name: 'twitter:title', content: fullTitle },
      { name: 'twitter:description', content: description }
    )
  }

  if (keywords && keywords.length > 0) {
    meta.push({ name: 'keywords', content: keywords.join(', ') })
  }

  if (author) {
    meta.push({ name: 'author', content: author })
  }

  if (ogType) {
    meta.push({ property: 'og:type', content: ogType })
  }

  if (ogType === 'article') {
    if (publishedAt) {
      meta.push({ property: 'article:published_time', content: publishedAt })
    }

    if (articleAuthor) {
      meta.push({ property: 'article:author', content: articleAuthor })
    }

    if (articleSection) {
      meta.push({ property: 'article:section', content: articleSection })
    }

    if (articleTag) {
      meta.push({ property: 'article:tag', content: articleTag })
    }
  }

  if (!indexed) {
    const noindexMeta = [...meta, { name: 'robots', content: 'noindex' }]

    return { meta: noindexMeta, links: [], scripts: [] }
  }

  if (robots) {
    meta.push({ name: 'robots', content: robots })
  }

  const scripts = structuredData !== null ? [structuredDataScript(structuredData)] : []

  return { meta, links: [{ rel: 'canonical', href: url }], scripts }
}

export function articleHead({
  title,
  path,
  description,
  publishedAt,
  indexed,
  type,
  robots,
  section,
  tag,
  keywords,
  about,
  mentions,
  wordCount,
  breadcrumbs
}: {
  title: string
  path: string
  description: string
  publishedAt: string
  indexed: boolean
  type: 'BlogPosting' | 'Article'
  robots?: string | null
  section?: string | null
  tag?: string | null
  keywords?: readonly string[] | null
  about?: readonly Record<string, unknown>[] | null
  mentions?: readonly Record<string, unknown>[] | null
  wordCount?: number | null
  breadcrumbs?: readonly BreadcrumbItem[] | null
}): PageHead {
  const url = siteUrl(path)
  const isPartOf =
    type === 'BlogPosting'
      ? { '@type': 'Blog', name: `${PRODUCT_NAME} 블로그`, url: siteUrl('/blog') }
      : { '@type': 'WebSite', name: PRODUCT_NAME, url: siteUrl('/') }
  const articleNode: StructuredData = {
    '@type': type,
    '@id': `${url}#article`,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    headline: title,
    description,
    datePublished: publishedAt,
    inLanguage: 'ko-KR',
    url,
    author: SITE_ORGANIZATION,
    publisher: SITE_ORGANIZATION,
    isPartOf,
    ...(section ? { articleSection: section } : {}),
    ...(keywords && keywords.length > 0 ? { keywords } : {}),
    ...(about && about.length > 0 ? { about } : {}),
    ...(mentions && mentions.length > 0 ? { mentions } : {}),
    ...(wordCount != null && wordCount > 0 ? { wordCount } : {})
  }
  const structuredData: StructuredDataInput =
    breadcrumbs && breadcrumbs.length > 0 ? [articleNode, breadcrumbList(breadcrumbs)] : articleNode

  return pageHead({
    title,
    path,
    description,
    keywords,
    author: PRODUCT_NAME,
    robots,
    ogType: 'article',
    publishedAt,
    articleSection: section,
    articleTag: tag,
    articleAuthor: SITE_ORIGIN,
    indexed,
    structuredData
  })
}

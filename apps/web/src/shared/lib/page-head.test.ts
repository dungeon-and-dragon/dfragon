import { expect, it } from 'vitest'
import { articleHead, breadcrumbList, MAX_PREVIEW_ROBOTS, pageHead } from './page-head'

it('색인하는 화면은 제목 뒤에 제품 이름을 붙이고 운영 사이트 주소를 canonical과 og:url로 낸다', () => {
  expect(pageHead({ title: '이용약관', path: '/terms' })).toEqual({
    meta: [
      { title: '이용약관 - DFragon 디프래곤' },
      { property: 'og:title', content: '이용약관 - DFragon 디프래곤' },
      { name: 'twitter:title', content: '이용약관 - DFragon 디프래곤' },
      { property: 'og:url', content: 'https://dfragon.com/terms' }
    ],
    links: [{ rel: 'canonical', href: 'https://dfragon.com/terms' }],
    scripts: []
  })
})

it('화면 이름이 없으면 제품 이름과 한글 읽기를 제목에 쓴다', () => {
  const { meta } = pageHead({ title: null, path: '/' })

  expect(meta).toContainEqual({ title: 'DFragon 디프래곤' })
  expect(meta).toContainEqual({ property: 'og:title', content: 'DFragon 디프래곤' })
  expect(meta).toContainEqual({ name: 'twitter:title', content: 'DFragon 디프래곤' })
})

it('색인하지 않는 화면은 robots noindex를 내고 canonical을 내지 않는다', () => {
  const head = pageHead({ title: '즐겨찾기', path: '/favorites', indexed: false })

  expect(head.meta).toContainEqual({ name: 'robots', content: 'noindex' })
  expect(head.links).toEqual([])
})

it('구조화 데이터는 schema.org context를 붙인 JSON-LD script로 내고 이름의 <를 태그로 읽히지 않게 바꾼다', () => {
  const structuredData = { '@type': 'ProfilePage', name: '</script><b>' }

  const { scripts } = pageHead({ title: '캐릭터', path: '/c/cain/1', structuredData })

  expect(scripts).toHaveLength(1)
  expect(scripts[0]?.type).toBe('application/ld+json')
  expect(scripts[0]?.children).not.toContain('<')
  expect(JSON.parse(scripts[0]?.children ?? '')).toEqual({
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    name: '</script><b>'
  })
})

it('색인하지 않는 화면은 구조화 데이터를 내지 않는다', () => {
  const structuredData = { '@type': 'WebSite', name: 'DFragon' }

  const { scripts } = pageHead({ title: '검색', path: '/', indexed: false, structuredData })

  expect(scripts).toEqual([])
})

it('설명이 없으면 공통 설명을 덮어쓰지 않는다', () => {
  const { meta } = pageHead({ title: '검색', path: '/', description: null })

  expect(meta).not.toContainEqual(expect.objectContaining({ name: 'description' }))
  expect(meta).not.toContainEqual(expect.objectContaining({ property: 'og:description' }))
})

it('색인하지 않는 글에도 설명과 발행일을 내고 구조화 데이터는 생략한다', () => {
  const publishedAt = '2026-12-27T11:56:24.248Z'
  const { meta, scripts } = pageHead({
    title: '공지사항',
    path: '/notices/sample',
    description: '글 요약',
    ogType: 'article',
    publishedAt,
    indexed: false,
    structuredData: { '@type': 'Article' }
  })

  expect(meta).toContainEqual({ name: 'description', content: '글 요약' })
  expect(meta).toContainEqual({ property: 'og:description', content: '글 요약' })
  expect(meta).toContainEqual({ name: 'twitter:description', content: '글 요약' })
  expect(meta).toContainEqual({ property: 'og:type', content: 'article' })
  expect(meta).toContainEqual({ property: 'article:published_time', content: publishedAt })
  expect(scripts).toEqual([])
})

it('구조화 데이터 배열은 schema.org @graph로 묶고 robots 허용 지시어는 색인할 때만 낸다', () => {
  const breadcrumbs = breadcrumbList([
    { name: '홈', path: '/' },
    { name: '도구', path: '/amplify' }
  ])
  const { meta, scripts } = pageHead({
    title: '도구',
    path: '/amplify',
    description: '도구 설명',
    keywords: ['던파', '증폭'],
    author: 'DFragon',
    robots: MAX_PREVIEW_ROBOTS,
    structuredData: [{ '@type': 'WebApplication', name: '<script>' }, breadcrumbs]
  })

  expect(meta).toContainEqual({ name: 'keywords', content: '던파, 증폭' })
  expect(meta).toContainEqual({ name: 'author', content: 'DFragon' })
  expect(meta).toContainEqual({ name: 'robots', content: MAX_PREVIEW_ROBOTS })
  expect(scripts[0]?.children).not.toContain('<')
  expect(JSON.parse(scripts[0]?.children ?? '')).toEqual({
    '@context': 'https://schema.org',
    '@graph': [{ '@type': 'WebApplication', name: '<script>' }, breadcrumbs]
  })

  const hidden = pageHead({
    title: '도구',
    path: '/amplify',
    robots: MAX_PREVIEW_ROBOTS,
    indexed: false,
    structuredData: [breadcrumbs]
  })

  expect(hidden.meta.filter((tag) => 'name' in tag && tag.name === 'robots')).toEqual([
    { name: 'robots', content: 'noindex' }
  ])
  expect(hidden.scripts).toEqual([])
})

it('articleHead는 글 메타 태그와 BlogPosting, BreadcrumbList 그래프를 만든다', () => {
  const head = articleHead({
    type: 'BlogPosting',
    title: '기대 비용 분석',
    path: '/blog/amplify-expected-cost',
    description: '요약 문장',
    publishedAt: '2026-12-30T11:44:55.835Z',
    indexed: true,
    section: '던전앤파이터',
    tag: '강화, 증폭 기댓값',
    keywords: ['던전앤파이터', '증폭 기댓값'],
    wordCount: 1200,
    breadcrumbs: [
      { name: '홈', path: '/' },
      { name: '블로그', path: '/blog' },
      { name: '기대 비용 분석', path: '/blog/amplify-expected-cost' }
    ]
  })

  expect(head.meta).toContainEqual({ property: 'article:section', content: '던전앤파이터' })
  expect(head.meta).toContainEqual({ property: 'article:tag', content: '강화, 증폭 기댓값' })
  expect(head.meta).toContainEqual({ property: 'article:author', content: 'https://dfragon.com' })
  expect(head.meta).toContainEqual({ name: 'robots', content: MAX_PREVIEW_ROBOTS })

  const graph = (JSON.parse(head.scripts[0]?.children ?? '{}') as { '@graph': unknown[] })['@graph']
  expect(graph).toHaveLength(2)
  expect(graph[0]).toMatchObject({
    '@type': 'BlogPosting',
    '@id': 'https://dfragon.com/blog/amplify-expected-cost#article',
    inLanguage: 'ko-KR',
    wordCount: 1200,
    articleSection: '던전앤파이터',
    keywords: ['던전앤파이터', '증폭 기댓값']
  })
  expect(graph[1]).toMatchObject({ '@type': 'BreadcrumbList' })
})

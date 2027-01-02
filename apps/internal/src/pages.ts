export const OPS_PAGES = [
  { id: 'ops', label: '운영', path: '/' },
  { id: 'stats-settings', label: '통계 설정', path: '/stats-settings' },
  { id: 'members', label: '가입 회원', path: '/members' },
  { id: 'lab-candidates', label: '실험실 후보', path: '/lab-candidates' },
  { id: 'patch-skills', label: '패치 스킬', path: '/patch-skills' },
  { id: 'auction-orbs', label: '경매 보주', path: '/auction-orbs' },
  { id: 'simulator-catalog', label: '시뮬레이터 카탈로그', path: '/simulator-catalog' },
  { id: 'professions', label: '전문직업', path: '/professions' },
  { id: 'site-posts', label: '게시글', path: '/site-posts' },
  { id: 'search-filters', label: '검색 필터', path: '/search-filters' }
] as const

export type OpsPageId = (typeof OPS_PAGES)[number]['id']

const TRAILING_SLASH_PATTERN = /\/+$/

// edge와 Caddy가 모르는 경로도 index.html을 주므로, 모르는 경로는 운영 페이지로 연다.
export function pageOf(pathname: string): OpsPageId {
  const path = pathname.replace(TRAILING_SLASH_PATTERN, '') || '/'
  const page = OPS_PAGES.find((candidate) => candidate.path === path)

  if (page === undefined) {
    return 'ops'
  }

  return page.id
}

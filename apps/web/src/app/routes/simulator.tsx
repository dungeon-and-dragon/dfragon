import { createFileRoute } from '@tanstack/react-router'
import type { CharacterSearchQuery } from '#entities/character'
import { parseCharacterSearch, SimulatorSearchPage } from '#pages/character-search'
import { isDevelopmentSite } from '#shared/config/development-site'
import { pageHead } from '#shared/lib/page-head'

type SimulatorSearch = CharacterSearchQuery | { characterName?: never; serverId?: never }

function parseSimulatorSearch(search: Record<string, unknown>): SimulatorSearch {
  // 빈 주소에 검색 기본값을 채우면 서버가 쿼리 주소로 리다이렉트한다.
  if (Object.keys(search).length === 0) {
    return {}
  }

  return parseCharacterSearch(search)
}

export const Route = createFileRoute('/simulator')({
  validateSearch: parseSimulatorSearch,
  ssr: ({ location }) => location.searchStr === '',
  head: ({ match }) =>
    pageHead({
      title: '장비 시뮬레이터',
      path: '/simulator',
      description:
        '던파 캐릭터를 검색하고 장비, 강화 수치, 마법부여를 바꿔 가며 장비 점수가 얼마나 달라지는지 비교해 보세요.',
      indexed: !isDevelopmentSite && Object.keys(match.search).length === 0
    }),
  component: SimulatorSearchPage
})

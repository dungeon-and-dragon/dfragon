import { createFileRoute } from '@tanstack/react-router'
import { AdventureLandingPage, parseWeeklySearch } from '#pages/weekly'
import { pageHead } from '#shared/lib/page-head'

type AdventureSearch = ReturnType<typeof parseWeeklySearch> & {
  adventureId?: string
  adventureName?: string
  panel?: 'settings'
}

function parseAdventureName(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const name = value.trim()
    if (name !== '') {
      return name
    }
  }

  // 검색 URL에서 따옴표가 없는 숫자는 라우터가 number로 읽는다.
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value)
  }

  return undefined
}

export const Route = createFileRoute('/adventures/')({
  head: () => pageHead({ title: '모험단', path: '/adventures', indexed: false }),
  validateSearch: (search: Record<string, unknown>): AdventureSearch => ({
    ...parseWeeklySearch(search),
    adventureId: typeof search.adventureId === 'string' ? search.adventureId : undefined,
    adventureName: parseAdventureName(search.adventureName),
    panel: search.panel === 'settings' ? search.panel : undefined
  }),
  component: AdventureLandingPage
})

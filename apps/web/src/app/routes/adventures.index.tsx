import { createFileRoute } from '@tanstack/react-router'
import { AdventureLandingPage, parseWeeklySearch } from '#pages/weekly'
import { pageHead } from '#shared/lib/page-head'

type AdventureSearch = ReturnType<typeof parseWeeklySearch> & { adventureId?: string }

export const Route = createFileRoute('/adventures/')({
  head: () => pageHead({ title: '모험단', path: '/adventures', indexed: false }),
  validateSearch: (search: Record<string, unknown>): AdventureSearch => ({
    ...parseWeeklySearch(search),
    adventureId: typeof search.adventureId === 'string' ? search.adventureId : undefined
  }),
  component: AdventureLandingPage
})

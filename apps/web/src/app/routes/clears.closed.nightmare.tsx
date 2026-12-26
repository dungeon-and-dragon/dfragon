import { createFileRoute } from '@tanstack/react-router'
import { NIGHTMARE_TITLE, NightmareClosedPage, parseNightmareSearch } from '#pages/clears'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/clears/closed/nightmare')({
  ssr: true,
  validateSearch: parseNightmareSearch,
  head: ({ match }) => {
    const title = match.search.tab === 2 ? '각인된 악몽 클리어 집계' : NIGHTMARE_TITLE

    return pageHead({ indexed: false, title, path: '/clears/closed/nightmare' })
  },
  component: NightmareClosedPage
})

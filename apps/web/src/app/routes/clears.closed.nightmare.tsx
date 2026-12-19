import { createFileRoute } from '@tanstack/react-router'
import { prefetchOnServer } from '#app/prefetch-on-server'
import { clearStatsQuery, NIGHTMARE_TITLE, NightmareClosedPage } from '#pages/clears'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/clears/closed/nightmare')({
  ssr: true,
  head: () =>
    pageHead({ indexed: false, title: NIGHTMARE_TITLE, path: '/clears/closed/nightmare' }),
  loader: async ({ context: { queryClient } }) => {
    await prefetchOnServer(queryClient, clearStatsQuery)
  },
  component: NightmareClosedPage
})

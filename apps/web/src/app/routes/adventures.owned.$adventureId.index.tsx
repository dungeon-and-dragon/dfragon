import { createFileRoute } from '@tanstack/react-router'
import { OwnedWeeklyPage, parseWeeklySearch } from '#pages/weekly'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/adventures/owned/$adventureId/')({
  head: ({ params }) =>
    pageHead({
      title: '모험단 활동',
      path: `/adventures/owned/${encodeURIComponent(params.adventureId)}`,
      indexed: false
    }),
  validateSearch: parseWeeklySearch,
  component: OwnedWeeklyPage
})

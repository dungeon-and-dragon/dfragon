import { createFileRoute } from '@tanstack/react-router'
import { OwnedTimelinePage, parseTimelineSearch } from '#pages/weekly'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/adventures/owned/$adventureId/timeline')({
  head: ({ params }) =>
    pageHead({
      title: '모험단 타임라인',
      path: `/adventures/owned/${encodeURIComponent(params.adventureId)}/timeline`,
      indexed: false
    }),
  validateSearch: parseTimelineSearch,
  component: OwnedTimelinePage
})

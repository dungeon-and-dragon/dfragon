import { createFileRoute, notFound } from '@tanstack/react-router'
import { PublicAdventurePage } from '#pages/weekly'
import { pageHead } from '#shared/lib/page-head'

const ADVENTURE_ID = /^[1-9][0-9]{0,18}$/

export const Route = createFileRoute('/adventures/public/$adventureId')({
  beforeLoad: ({ params }) => {
    if (!ADVENTURE_ID.test(params.adventureId)) {
      throw notFound()
    }
  },
  head: ({ params }) =>
    pageHead({
      title: '모험단',
      path: `/adventures/public/${encodeURIComponent(params.adventureId)}`,
      indexed: false
    }),
  component: PublicAdventurePage
})

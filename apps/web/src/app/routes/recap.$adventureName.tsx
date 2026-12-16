import { createFileRoute } from '@tanstack/react-router'
import { RecapPage } from '#pages/recap'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/recap/$adventureName')({
  head: ({ params: { adventureName } }) =>
    pageHead({
      title: '모험단 시즌 기록',
      path: `/recap/${encodeURIComponent(adventureName)}`,
      indexed: false
    }),
  component: RecapRoute
})

function RecapRoute(): React.JSX.Element {
  const { adventureName } = Route.useParams()

  return <RecapPage key={adventureName} adventureName={adventureName} />
}

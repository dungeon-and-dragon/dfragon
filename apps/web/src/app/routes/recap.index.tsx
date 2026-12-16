import { createFileRoute } from '@tanstack/react-router'
import { RecapEntryPage } from '#pages/recap'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/recap/')({
  head: () => pageHead({ title: '모험단 시즌 기록', path: '/recap', indexed: false }),
  component: RecapEntryRoute
})

function RecapEntryRoute(): React.JSX.Element {
  const navigate = Route.useNavigate()

  function start(adventureName: string): void {
    navigate({ to: '/recap/$adventureName', params: { adventureName } })
  }

  return <RecapEntryPage onStart={start} />
}

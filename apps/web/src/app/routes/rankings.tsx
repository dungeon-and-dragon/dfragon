import { createFileRoute, redirect } from '@tanstack/react-router'
import { parseRankingSearch } from '#widgets/ranking-filter'

export const Route = createFileRoute('/rankings')({
  ssr: true,
  validateSearch: parseRankingSearch,
  beforeLoad: ({ search }) => {
    throw redirect({ to: '/find', search, replace: true })
  }
})

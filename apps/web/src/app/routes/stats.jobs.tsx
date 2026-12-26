import { createFileRoute } from '@tanstack/react-router'
import { JobStatsPage } from '#pages/stats'
import { parseSetStatsSearch } from '#widgets/ranking-filter'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/stats/jobs')({
  ssr: true,
  head: () => pageHead({ indexed: false, title: '직업 통계', path: '/stats/jobs' }),
  validateSearch: parseSetStatsSearch,
  component: JobStatsPage
})

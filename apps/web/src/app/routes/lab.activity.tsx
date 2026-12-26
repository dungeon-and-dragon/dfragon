import { createFileRoute } from '@tanstack/react-router'
import { ActivityRecordPage, parseWeeklySearch } from '#pages/weekly'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/lab/activity')({
  validateSearch: parseWeeklySearch,
  head: () => pageHead({ title: '활동 기록', path: '/lab/activity' }),
  component: ActivityRecordPage
})

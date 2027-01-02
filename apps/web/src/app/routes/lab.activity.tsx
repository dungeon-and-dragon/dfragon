import { createFileRoute } from '@tanstack/react-router'
import { ActivityRecordPage, parseWeeklySearch } from '#pages/weekly'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/lab/activity')({
  validateSearch: parseWeeklySearch,
  head: () =>
    pageHead({
      title: '활동 기록',
      path: '/lab/activity',
      description:
        '모험단 캐릭터의 주간 활동 현황과 시즌별 레이드, 레기온 클리어 기록을 확인해 보세요.'
    }),
  component: ActivityRecordPage
})

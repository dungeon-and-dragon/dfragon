import { createFileRoute } from '@tanstack/react-router'
import { MultisearchPage } from '#pages/multisearch'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/lab/multisearch')({
  head: () =>
    pageHead({
      title: '멀티서치',
      path: '/lab/multisearch',
      description:
        '파티나 공대 화면을 공유하거나 스크린샷을 올려 여러 캐릭터의 직업, 명성, 점수를 한 번에 확인해 보세요.'
    }),
  component: MultisearchPage
})

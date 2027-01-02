import { createFileRoute } from '@tanstack/react-router'
import { prefetchOnServer } from '#app/prefetch-on-server'
import { LabEnchantsPage, labItemsQuery } from '#pages/lab'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/lab/enchants')({
  ssr: true,
  head: () =>
    pageHead({
      title: '마법부여',
      path: '/lab/enchants',
      description:
        '장비 부위와 역할에 맞는 종결, 준종결 마법부여 카드의 경매장 최저가와 예상 비용을 비교해 보세요.'
    }),
  loader: ({ context: { queryClient } }) => prefetchOnServer(queryClient, labItemsQuery),
  component: LabEnchantsPage
})

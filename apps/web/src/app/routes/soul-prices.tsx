import { createFileRoute } from '@tanstack/react-router'
import { prefetchOnServer } from '#app/prefetch-on-server'
import { SoulPricesPage, soulPricesQuery } from '#pages/home'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/soul-prices')({
  ssr: true,
  head: () =>
    pageHead({
      title: '소울 결정 가격',
      path: '/soul-prices',
      description: '소울 결정별 경매장 시세를 확인하고 계시 하나당 가격을 비교해 보세요.'
    }),
  loader: ({ context: { queryClient } }) => prefetchOnServer(queryClient, soulPricesQuery),
  component: SoulPricesPage
})

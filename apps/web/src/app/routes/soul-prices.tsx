import { createFileRoute } from '@tanstack/react-router'
import { prefetchOnServer } from '#app/prefetch-on-server'
import { SoulPricesPage, soulPricesQuery } from '#pages/home'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/soul-prices')({
  ssr: true,
  head: () => pageHead({ title: '소울 결정 가격', path: '/soul-prices' }),
  loader: ({ context: { queryClient } }) => prefetchOnServer(queryClient, soulPricesQuery),
  component: SoulPricesPage
})

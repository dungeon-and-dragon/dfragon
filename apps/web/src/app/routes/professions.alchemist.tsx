import { createFileRoute } from '@tanstack/react-router'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/professions/alchemist')({
  head: () =>
    pageHead({
      title: '연금술사 계산기',
      path: '/professions/alchemist',
      description:
        '연금술사 제작법에 필요한 재료를 확인하고 직접 만드는 비용과 경매장 구매 가격을 비교해 보세요.'
    })
})

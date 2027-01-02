import { createFileRoute } from '@tanstack/react-router'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/professions/doll-controller')({
  head: () =>
    pageHead({
      title: '인형사 계산기',
      path: '/professions/doll-controller',
      description:
        '인형사 제작법과 제작 횟수에 따라 필요한 재료와 제작 비용, 판매 순수익을 계산해 보세요.'
    })
})

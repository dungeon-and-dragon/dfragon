import { createFileRoute } from '@tanstack/react-router'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/professions/enchanter')({
  head: () =>
    pageHead({
      title: '마법부여가 계산기',
      path: '/professions/enchanter',
      description:
        '마법부여가가 카드를 직접 부여할 때와 보주를 만들 때 드는 재료와 비용을 비교해 보세요.'
    })
})

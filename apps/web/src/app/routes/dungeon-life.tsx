import { createFileRoute } from '@tanstack/react-router'
import { DungeonLifePage } from '#pages/dungeon-life'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/dungeon-life')({
  ssr: true,
  head: () =>
    pageHead({
      title: '던전앤라이프',
      path: '/dungeon-life',
      description:
        '던전앤라이프 제작법과 재료 획득처, NPC 상점에서 파는 물품을 찾고 작물별 재배 효율을 비교해 보세요.'
    }),
  component: DungeonLifePage
})

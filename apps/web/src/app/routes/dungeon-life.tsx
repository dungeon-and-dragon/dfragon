import { createFileRoute } from '@tanstack/react-router'
import { DungeonLifePage } from '#pages/dungeon-life'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/dungeon-life')({
  ssr: true,
  head: () => pageHead({ title: '던전앤라이프', path: '/dungeon-life' }),
  component: DungeonLifePage
})

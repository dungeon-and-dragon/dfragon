import { createFileRoute } from '@tanstack/react-router'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/professions/alchemist')({
  head: () => pageHead({ title: '연금술사 계산기', path: '/professions/alchemist' })
})

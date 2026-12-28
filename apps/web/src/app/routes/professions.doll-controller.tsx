import { createFileRoute } from '@tanstack/react-router'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/professions/doll-controller')({
  head: () => pageHead({ title: '인형사 계산기', path: '/professions/doll-controller' })
})

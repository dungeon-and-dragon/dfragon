import { createFileRoute } from '@tanstack/react-router'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/professions/enchanter')({
  head: () => pageHead({ title: '마법부여가 계산기', path: '/professions/enchanter' })
})

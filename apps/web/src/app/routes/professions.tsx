import { createFileRoute } from '@tanstack/react-router'
import { ProfessionsPage } from '#pages/professions'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/professions')({
  head: () => pageHead({ title: '전문직업 계산기', path: '/professions' }),
  component: ProfessionsPage
})

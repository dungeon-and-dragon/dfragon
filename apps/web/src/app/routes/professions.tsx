import { createFileRoute } from '@tanstack/react-router'
import { parseProfessionSearch, ProfessionsPage } from '#pages/professions'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/professions')({
  ssr: 'data-only',
  validateSearch: parseProfessionSearch,
  head: ({ matches, match }) => {
    if (matches.at(-1)?.routeId !== match.routeId) {
      return {}
    }

    return pageHead({ title: '전문직업 계산기', path: '/professions' })
  },
  component: ProfessionsPage
})

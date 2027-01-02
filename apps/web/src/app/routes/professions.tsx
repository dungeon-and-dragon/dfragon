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

    return pageHead({
      title: '전문직업 계산기',
      path: '/professions',
      description:
        '연금술사, 인형사, 마법부여가의 제작법별 재료와 제작 비용, 판매 순수익을 확인해 보세요.'
    })
  },
  component: ProfessionsPage
})

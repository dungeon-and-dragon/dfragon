import { createFileRoute } from '@tanstack/react-router'
import { SkillPatchPage } from '#pages/stats'
import { parseJobStatsSearch } from '#widgets/ranking-filter'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/stats/skills-before-after')({
  ssr: true,
  head: () =>
    pageHead({ indexed: false, title: '패치 후 스킬 변화', path: '/stats/skills-before-after' }),
  validateSearch: parseJobStatsSearch,
  component: SkillPatchPage
})

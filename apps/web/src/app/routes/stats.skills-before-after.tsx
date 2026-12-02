import { createFileRoute } from '@tanstack/react-router'
import { prefetchOnServer } from '#app/prefetch-on-server'
import { skillStatsSnapshotQuery } from '#entities/ranking'
import { SKILL_PATCH_DATES, SkillPatchPage, skillStatsGrowOf } from '#pages/stats'
import { parseJobStatsSearch } from '#widgets/ranking-filter'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/stats/skills-before-after')({
  ssr: true,
  head: () => pageHead({ title: '스킬 채택률', path: '/stats/skills-before-after' }),
  validateSearch: parseJobStatsSearch,
  loaderDeps: ({ search }) => search,
  loader: async ({ context: { queryClient }, deps }) => {
    const { statsJob } = skillStatsGrowOf(deps)
    const beforeStats = skillStatsSnapshotQuery(statsJob, SKILL_PATCH_DATES.before)
    const afterStats = skillStatsSnapshotQuery(statsJob, SKILL_PATCH_DATES.after)

    await Promise.all([
      prefetchOnServer(queryClient, beforeStats),
      prefetchOnServer(queryClient, afterStats)
    ])
  },
  component: SkillPatchPage
})

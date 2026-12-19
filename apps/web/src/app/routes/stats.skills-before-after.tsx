import { createFileRoute } from '@tanstack/react-router'
import { prefetchOnServer } from '#app/prefetch-on-server'
import { skillStatsSnapshotQuery } from '#entities/ranking'
import {
  patchSkillVisibilityQuery,
  SKILL_PATCH_DATES,
  SkillPatchPage,
  skillStatsGrowOf
} from '#pages/stats'
import { parseJobStatsSearch } from '#widgets/ranking-filter'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/stats/skills-before-after')({
  ssr: true,
  head: () =>
    pageHead({ indexed: false, title: '패치 후 스킬 변화', path: '/stats/skills-before-after' }),
  validateSearch: parseJobStatsSearch,
  loaderDeps: ({ search }) => search,
  loader: async ({ context: { queryClient }, deps }) => {
    const { statsJob } = skillStatsGrowOf(deps)
    const beforeStats = skillStatsSnapshotQuery(statsJob, SKILL_PATCH_DATES.before)
    const afterStats = skillStatsSnapshotQuery(statsJob, SKILL_PATCH_DATES.after)
    const visibility = patchSkillVisibilityQuery(statsJob)

    await Promise.all([
      prefetchOnServer(queryClient, beforeStats),
      prefetchOnServer(queryClient, afterStats),
      prefetchOnServer(queryClient, visibility)
    ])
  },
  component: SkillPatchPage
})

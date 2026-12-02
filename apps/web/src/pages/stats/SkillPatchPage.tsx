import { getRouteApi } from '@tanstack/react-router'
import type { FameRankingFilter } from '#entities/ranking'
import { SkillPatchScreen } from './SkillPatchScreen'

const route = getRouteApi('/stats/skills-before-after')

export function SkillPatchPage(): React.JSX.Element {
  const filter = route.useSearch()
  const navigate = route.useNavigate()

  async function changeFilter({ jobId, jobGrowId, role }: FameRankingFilter): Promise<void> {
    await navigate({ search: { jobId, jobGrowId, role }, resetScroll: false })
  }

  return <SkillPatchScreen filter={filter} onFilterChange={changeFilter} />
}

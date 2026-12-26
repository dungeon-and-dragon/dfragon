import type { PatchSkillVisibility } from '@dfragon/lib/patch-skills'
import { HttpResponse, http } from 'msw'
import type { SkillStats } from '#entities/ranking'
import { archiveSnapshotDateOf, archiveStatsResponses } from './archive-stats.handlers'
import { emptySkillStats } from './skill-patch.fixture'

export const ARCHIVED_SKILL_SNAPSHOT_URL =
  /\/closed\/[^/]+\/[^/.]+\.[^.]+\.[^.]+\.skills\.v1\.json$/
export const ARCHIVED_VISIBILITY_URL = /\/closed\/[^/]+\/[^/.]+\.visibility\.v1\.json$/

export const archivedSkillSnapshotHandlers = archiveStatsResponses<SkillStats>(
  ARCHIVED_SKILL_SNAPSHOT_URL
)

export function skillPatchHandler(statsByDate: Readonly<Record<string, SkillStats>>) {
  return http.get(ARCHIVED_SKILL_SNAPSHOT_URL, ({ request }) => {
    const date = archiveSnapshotDateOf(request)

    return HttpResponse.json(statsByDate[date] ?? emptySkillStats)
  })
}

export function patchSkillVisibilityHandler(visibility: PatchSkillVisibility) {
  return http.get(ARCHIVED_VISIBILITY_URL, () => HttpResponse.json(visibility))
}

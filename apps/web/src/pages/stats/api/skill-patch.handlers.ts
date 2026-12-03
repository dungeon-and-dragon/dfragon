import type { PatchSkillVisibility } from '@dfragon/lib/patch-skills'
import { HttpResponse, http } from 'msw'
import type { SkillStats } from '#entities/ranking'
import { SKILL_STATS_URL } from '#entities/ranking/api/skill-stats.handlers'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { emptySkillStats } from './skill-patch.fixture'
import { PATCH_SKILL_VISIBILITY_PATH } from './usePatchSkillVisibility'

// API는 저장분이 없는 날짜에 표본이 빈 응답을 돌려준다.
export function skillPatchHandler(statsByDate: Readonly<Record<string, SkillStats>>) {
  return http.get(SKILL_STATS_URL, ({ request }) => {
    const snapshotDate = new URL(request.url).searchParams.get('snapshotDate') ?? ''
    const stats = statsByDate[snapshotDate] ?? emptySkillStats

    return HttpResponse.json(stats)
  })
}

export const PATCH_SKILL_VISIBILITY_URL = `${API_BASE_URL}${PATCH_SKILL_VISIBILITY_PATH}`

export function patchSkillVisibilityHandler(visibility: PatchSkillVisibility) {
  return http.get(PATCH_SKILL_VISIBILITY_URL, () => HttpResponse.json(visibility))
}

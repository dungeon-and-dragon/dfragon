import { HttpResponse, http } from 'msw'
import type { SkillStats } from '#entities/ranking'
import { SKILL_STATS_URL } from '#entities/ranking/api/skill-stats.handlers'
import { emptySkillStats } from './skill-patch.fixture'

// API는 저장분이 없는 날짜에 표본이 빈 응답을 돌려준다.
export function skillPatchHandler(statsByDate: Readonly<Record<string, SkillStats>>) {
  return http.get(SKILL_STATS_URL, ({ request }) => {
    const snapshotDate = new URL(request.url).searchParams.get('snapshotDate') ?? ''
    const stats = statsByDate[snapshotDate] ?? emptySkillStats

    return HttpResponse.json(stats)
  })
}

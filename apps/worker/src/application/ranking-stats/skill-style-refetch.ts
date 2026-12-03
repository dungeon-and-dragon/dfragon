import { z } from 'zod'
import { defineJob, NEOPLE_APIS } from '#application/jobs/index.js'
import type { SkillStyleCollectionService } from './skill-style-collection.js'

// 마지막 스킬 패치(2026-12-03 점검 시작) 시각이다. 다음 패치 때 이 값만 바꾼다.
export const SKILL_STYLE_REFETCH_BEFORE = '2026-12-03T05:00:00+09:00'

// 활성 표본 약 28만 명(2026-12-03)을 1시간에 2500명씩 받으면 5일쯤 걸린다.
export const SKILL_STYLE_REFETCH_LIMIT = 2500

export function createSkillStyleRefetchJob(service: SkillStyleCollectionService) {
  return defineJob({
    name: 'skill-style-refetch',
    displayName: '패치 뒤 스킬 스타일 다시 받기',
    description: `1시간마다 스킬 채택률 표본의 활성 캐릭터 가운데 스킬 스타일이 없거나 마지막 패치(${SKILL_STYLE_REFETCH_BEFORE}) 전에 받은 캐릭터를 최대 ${SKILL_STYLE_REFETCH_LIMIT}명 다시 받습니다. 스킬 스타일이 없는 캐릭터를 먼저 받고, 나머지는 전직이 고르게 섞이도록 캐릭터마다 정해진 순서로 받습니다. 대상이 없으면 바로 끝납니다.`,
    schedule: '0 * * * *',
    argsSchema: z.strictObject({}),
    // 다른 수집과 Neople 요청을 나눠 써도 2500명은 1시간 안에 끝나, 다음 정기 실행 전까지로 둔다.
    delayMinutes: 60,
    neopleApi: NEOPLE_APIS.skillStyle,
    run: (_args, { reportProgress }) => {
      const refetchBefore = new Date(SKILL_STYLE_REFETCH_BEFORE)

      return service.refetch({ refetchBefore, limit: SKILL_STYLE_REFETCH_LIMIT }, reportProgress)
    }
  })
}

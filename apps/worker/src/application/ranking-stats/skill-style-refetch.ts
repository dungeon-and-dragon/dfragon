import { z } from 'zod'
import { PATCH_SAMPLE_TOP_COUNT } from '@dfragon/lib'
import { defineJob, NEOPLE_APIS } from '#application/jobs/index.js'
import type { SkillStyleCollectionService } from './skill-style-collection.js'

export const SKILL_STYLE_REFETCH_TOP_COUNT = PATCH_SAMPLE_TOP_COUNT
export const SKILL_STYLE_REFETCH_LIMIT = 2500

export function createSkillStyleRefetchJob(service: SkillStyleCollectionService) {
  return defineJob({
    name: 'skill-style-refetch',
    displayName: '상위 캐릭터 스킬 스타일 다시 받기',
    description: `1시간마다 전직별 명성 상위 ${SKILL_STYLE_REFETCH_TOP_COUNT}명 안의 활성 캐릭터 가운데 스킬 스타일이 없는 캐릭터를 먼저, 그다음 스킬 스타일을 받은 지 오래된 캐릭터부터 최대 ${SKILL_STYLE_REFETCH_LIMIT}명 다시 받습니다. 같은 시간에 받은 캐릭터는 전직이 고르게 섞이도록 캐릭터마다 정해진 순서로 받으며, 패치 뒤에도 바뀌는 스킬 스타일을 계속 돌아가며 갱신합니다.`,
    schedule: '0 * * * *',
    argsSchema: z.strictObject({}),
    // 다른 수집과 Neople 요청을 나눠 써도 2500명은 1시간 안에 끝나, 다음 정기 실행 전까지로 둔다.
    delayMinutes: 60,
    neopleApi: NEOPLE_APIS.skillStyle,
    run: (_args, { reportProgress }) =>
      service.refetch(
        { topCount: SKILL_STYLE_REFETCH_TOP_COUNT, limit: SKILL_STYLE_REFETCH_LIMIT },
        reportProgress
      )
  })
}

import { z } from 'zod'
import { PATCH_SAMPLE_TOP_COUNT } from '@dfragon/lib'
import { defineJob, NEOPLE_APIS } from '#application/jobs/index.js'
import type { SkillStyleCollectionService } from './skill-style-collection.js'

export const SKILL_STYLE_REFETCH_TOP_COUNT = PATCH_SAMPLE_TOP_COUNT

export function createSkillStyleRefetchJob(service: SkillStyleCollectionService) {
  return defineJob({
    name: 'skill-style-refetch',
    displayName: '상위 캐릭터 스킬 스타일 다시 받기',
    description: `1시간마다 전직별 명성 상위 ${SKILL_STYLE_REFETCH_TOP_COUNT}명 안의 활성 캐릭터 전체의 스킬 스타일을 다시 받아, 패치 뒤에도 바뀌는 스킬 스타일을 갱신합니다. 스킬 스타일이 없는 캐릭터를 먼저, 그다음 받은 지 오래된 캐릭터부터 받습니다.`,
    schedule: '0 * * * *',
    argsSchema: z.strictObject({}),
    // 운영에서 2500명을 16~25초에 받아(2026-12-03), 약 7만 명도 다른 수집과 요청을 나눠 쓰며 1시간 안에 끝난다.
    delayMinutes: 60,
    neopleApi: NEOPLE_APIS.skillStyle,
    run: (_args, { reportProgress }) =>
      service.refetch({ topCount: SKILL_STYLE_REFETCH_TOP_COUNT }, reportProgress)
  })
}

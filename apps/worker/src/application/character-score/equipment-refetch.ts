import { z } from 'zod'
import { PATCH_SAMPLE_TOP_COUNT } from '@dfragon/lib'
import { defineJob, LAST_PATCH_STARTED_AT, NEOPLE_APIS } from '#application/jobs/index.js'
import type { ScoreCalculationService } from './calculation-job.js'

// 스킬 스타일 다시 받기와 같은 상위 표본을 같은 한도로 1시간마다 나눠 받는다.
export const EQUIPMENT_REFETCH_LIMIT = 2500

export function createEquipmentRefetchJob(service: ScoreCalculationService) {
  return defineJob({
    name: 'equipment-refetch',
    displayName: '패치 뒤 장비 다시 받기',
    description: `1시간마다 전직별 명성 상위 ${PATCH_SAMPLE_TOP_COUNT}명 안의 활성 캐릭터 가운데 점수가 없거나 마지막 패치(${LAST_PATCH_STARTED_AT}) 전에 계산했고 그 뒤 상세 정보를 받은 적이 없는 캐릭터를 최대 ${EQUIPMENT_REFETCH_LIMIT}명 골라 점수 계산과 같은 방법으로 상세 정보를 다시 받아 저장합니다. 점수가 없는 캐릭터를 먼저 받고, 나머지는 전직이 고르게 섞이도록 캐릭터마다 정해진 순서로 받습니다. 대상이 없으면 바로 끝납니다.`,
    schedule: '0 * * * *',
    argsSchema: z.strictObject({}),
    // 2500명은 캐릭터당 상세 섹션 11번이라 약 2.8만 요청이고, 다른 수집과 Neople 요청을 나눠 써도 1시간 안에 끝나 다음 정기 실행 전까지로 둔다.
    delayMinutes: 60,
    neopleApi: NEOPLE_APIS.characterDetail,
    run: (_args, { reportProgress }) => {
      const refetchBefore = new Date(LAST_PATCH_STARTED_AT)

      return service.refetch(
        { refetchBefore, topCount: PATCH_SAMPLE_TOP_COUNT, limit: EQUIPMENT_REFETCH_LIMIT },
        reportProgress
      )
    }
  })
}

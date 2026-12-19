import { z } from 'zod'
import { defineJob } from '#application/jobs/index.js'
import type { ClearWeekSampleService } from './week-samples.js'

// 운영 DB에서 지난 주 컨텐츠 하나를 계산하는 쿼리는 하나에 2~7초, 모두 합쳐 약 40초다(2026-11-14). 처음 실행은
// 마감한 주 약 360개와 전체 개요 약 80주를 계산해 4~5시간으로 보고 두 배 가까이 둔다.
const WEEK_SAMPLE_DELAY_MINUTES = 8 * 60

export function createClearWeekSampleJob(service: ClearWeekSampleService) {
  return defineJob({
    name: 'clear-week-samples',
    displayName: '마감한 주 클리어 집계',
    description:
      '레이드 수집을 마감한 주의 레기온 클리어를 클리어 기록에서 옮기고, 마감한 주마다 클리어 상세와 전체 개요에 쓰는 집계를 한 번 계산해 저장합니다. 저장한 주는 다시 계산하지 않습니다.',
    schedule: '30 * * * *',
    catchup: false,
    argsSchema: z.object({}),
    delayMinutes: WEEK_SAMPLE_DELAY_MINUTES,
    neopleApi: null,
    run: (_args, { reportProgress }) => service.recordMissing(reportProgress)
  })
}

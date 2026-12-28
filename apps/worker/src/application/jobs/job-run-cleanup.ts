import { subDays, subHours } from 'date-fns'
import { z } from 'zod'
import { defineJob } from './definition.js'
import type { JobRunCleanupRepository } from './repository.js'

const RETENTION_DAYS = 90
const EVENT_RETENTION_DAYS = 30
const PRICE_HISTORY_RETENTION_HOURS = 180 * 24

export class JobRunCleanupService {
  constructor(private readonly repository: JobRunCleanupRepository) {}

  async cleanup() {
    const now = new Date()
    const deleted = await this.repository.deleteJobRunsFinishedBefore(subDays(now, RETENTION_DAYS))
    const deletedEvents = await this.repository.deleteWorkerEventsBefore(
      subDays(now, EVENT_RETENTION_DAYS)
    )
    const deletedPrices = await this.repository.deleteAuctionPriceHistoryBefore(
      subHours(now, PRICE_HISTORY_RETENTION_HOURS)
    )

    return { deleted, deletedEvents, deletedPrices }
  }
}

export function createJobRunCleanupJob(service: JobRunCleanupService) {
  return defineJob({
    name: 'job-run-cleanup',
    displayName: '실행 이력 정리',
    description:
      '끝난 지 90일이 지난 실행 이력, 30일이 지난 worker 이벤트, 180일이 지난 경매장 가격 이력을 지웁니다.',
    schedule: '0 4 * * *',
    argsSchema: z.object({}),
    delayMinutes: 5,
    neopleApi: null,
    run: () => service.cleanup()
  })
}

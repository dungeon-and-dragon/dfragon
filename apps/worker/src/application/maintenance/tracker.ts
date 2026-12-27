import { z } from 'zod'
import { defineJob } from '#application/jobs/index.js'
import type { MaintenanceNotices } from './ports.js'
import type { MaintenanceRepository } from './repository.js'

export const NOTICE_INTERVAL_MINUTES = 10

const NOTICE_DATE = /^\d{1,2}\/\d{1,2}(?:\([월화수목금토일]\))?\s*/
const NOTICE_SCOPE = /^(?:전체\s*서버|일부\s*(?:서버|채널))\s*/
const CANCEL_MARKER = /^(?:\[취소\]|\(취소\))\s*/
const MAINTENANCE_NOTICE = /^(?:정기|임시)\s*점검(?:\s*안내)?(?:\s*\(수정\))?$/
const CANCELLATION_NOTICE = /^(?:정기|임시)\s*점검\s*취소(?:\s*안내)?(?:\s*\(수정\))?$/
const PATCH_NOTICE = /^무\s*점검\s*패치(?:\s*안내)?(?:\s*\(수정\))?$/

function isWithdrawn(title: string) {
  const subject = title.replace(NOTICE_DATE, '')

  const notice = subject
    .replace(CANCEL_MARKER, '')
    .replace(NOTICE_DATE, '')
    .replace(NOTICE_SCOPE, '')

  if (CANCEL_MARKER.test(subject)) {
    return MAINTENANCE_NOTICE.test(notice)
  }

  return CANCELLATION_NOTICE.test(notice) || PATCH_NOTICE.test(notice)
}

export class MaintenanceService {
  constructor(
    readonly notices: MaintenanceNotices,
    readonly repository: MaintenanceRepository
  ) {}

  async refresh() {
    const checkedAt = new Date()
    const notices = await this.notices.list()
    let checked = 0
    let unparsed = 0
    const errors: unknown[] = []

    for (const notice of notices) {
      try {
        if (isWithdrawn(notice.title)) {
          await this.repository.withdraw(notice.noticeId, checkedAt)
          continue
        }

        const window = await this.notices.read(notice)
        await this.repository.save(window)
        checked++

        if (window.parseStatus === 'unparsed') {
          unparsed++
        }
      } catch (error) {
        errors.push(error)
      }
    }

    if (errors.length > 0) {
      throw new AggregateError(errors, '일부 점검 공지를 확인하거나 저장하지 못했습니다.')
    }

    return { checked, unparsed }
  }
}

export function createMaintenanceJob(service: MaintenanceService) {
  const argsSchema = z.object({})

  return defineJob({
    name: 'dnf-maintenance-notices',
    displayName: '던전앤파이터 점검 공지 확인',
    description: '공식 공지에서 정기점검, 임시점검 시간과 대상을 확인해 저장합니다.',
    schedule: `*/${NOTICE_INTERVAL_MINUTES} * * * *`,
    argsSchema,
    delayMinutes: 5,
    neopleApi: null,
    run: () => service.refresh()
  })
}

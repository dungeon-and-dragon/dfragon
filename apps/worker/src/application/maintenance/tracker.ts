import { z } from 'zod'
import { defineJob } from '#application/jobs/index.js'
import type { MaintenanceNotices } from './ports.js'
import type { MaintenanceRepository } from './repository.js'

const PATCH = /무\s*점검\s*패치/
const MAINTENANCE = /(?:정기|임시)\s*점검/
const CANCELLED = /^(?:\[취소\]|\(취소\))|점검\s*취소(?:\s*안내)?(?:\s*\(수정\))?$/

function isWithdrawn(title: string) {
  if (PATCH.test(title)) {
    return !title.replace(PATCH, '').includes('점검')
  }

  const maintenance = MAINTENANCE.test(title)
  const multiple = title.replace(MAINTENANCE, '').includes('점검')

  return maintenance && !multiple && CANCELLED.test(title)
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
    schedule: '*/10 * * * *',
    argsSchema,
    delayMinutes: 5,
    neopleApi: null,
    run: () => service.refresh()
  })
}

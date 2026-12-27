import type { NewsLink, NewsWindow } from '@dfragon/database'
import { z } from 'zod'
import { defineJob } from '#application/jobs/index.js'
import type { MaintenanceNotices, NewsPages } from './ports.js'
import type { NewsRepository } from './repository.js'
import { NOTICE_INTERVAL_MINUTES } from './tracker.js'

const NOTICE_INTERVAL_MS = NOTICE_INTERVAL_MINUTES * 60_000
const LAST_CHECK_MINUTES = 60
const CHECK_MINUTES = [0, 15, LAST_CHECK_MINUTES]

function hasCurrentNotice(startedAt: Date | null, now: Date) {
  if (!startedAt) {
    return false
  }

  return (
    Math.floor(startedAt.getTime() / NOTICE_INTERVAL_MS) ===
    Math.floor(now.getTime() / NOTICE_INTERVAL_MS)
  )
}

function blocked(windows: NewsWindow[], now: Date) {
  return windows.some((window) => window.endsAt > now || window.checkedAt < window.endsAt)
}

function isDue(window: NewsWindow, lastSeenAt: Date | null, now: Date) {
  const { confirmedAt } = window
  if (!confirmedAt || confirmedAt < window.endsAt) {
    return false
  }

  return CHECK_MINUTES.some((minutes) => {
    const due = confirmedAt.getTime() + minutes * 60_000

    return (!lastSeenAt || lastSeenAt.getTime() < due) && due <= now.getTime()
  })
}

export class NewsService {
  constructor(
    readonly notices: MaintenanceNotices,
    readonly pages: NewsPages,
    readonly repository: NewsRepository,
    readonly now: () => Date = () => new Date()
  ) {}

  async #confirm(window: NewsWindow) {
    let { endsAt } = window

    if (window.checkedAt < endsAt) {
      const refreshed = await this.notices.read(window)
      await this.repository.save(refreshed)
      if (refreshed.scope !== 'all' || refreshed.checkedAt < refreshed.endsAt) {
        return
      }

      endsAt = refreshed.endsAt
    }

    await this.repository.confirm(window.noticeId, endsAt, this.now())
  }

  async refresh() {
    const waiting = { checked: 0, added: 0 }
    const now = this.now()
    const state = await this.repository.state(now, LAST_CHECK_MINUTES)
    if (
      !hasCurrentNotice(state.noticeStartedAt, this.now()) ||
      state.windows.some((window) => window.endsAt > now)
    ) {
      return waiting
    }

    if (state.lastSeenAt && !state.windows.length) {
      return waiting
    }

    for (const window of state.windows) {
      if (window.confirmedAt && window.confirmedAt >= window.endsAt) {
        continue
      }

      if (
        !state.lastSeenAt &&
        window.checkedAt >= window.endsAt &&
        window.endsAt.getTime() < now.getTime() - LAST_CHECK_MINUTES * 60_000
      ) {
        continue
      }

      await this.#confirm(window)
    }

    const seenAt = this.now()
    const current = await this.repository.state(seenAt, LAST_CHECK_MINUTES)
    if (
      !hasCurrentNotice(current.noticeStartedAt, this.now()) ||
      blocked(current.windows, seenAt)
    ) {
      return waiting
    }

    const due = current.windows.find((window) => isDue(window, current.lastSeenAt, seenAt))
    if (!due && current.lastSeenAt) {
      return waiting
    }

    const links = await this.#readLists()
    if (!links) {
      return waiting
    }

    const added = await this.repository.record(links, seenAt, due?.noticeId ?? null)

    return { checked: links.length, added: added.length }
  }

  async #readLists() {
    const links = new Map<string, NewsLink>()
    for (const source of ['seriashop', 'event'] as const) {
      let lastPage = 1
      for (let page = 1; page <= lastPage; page++) {
        const checkAt = this.now()
        const { noticeStartedAt, windows, nextStart } = await this.repository.state(
          checkAt,
          LAST_CHECK_MINUTES
        )

        const requestAt = this.now()
        if (
          !hasCurrentNotice(noticeStartedAt, requestAt) ||
          blocked(windows, checkAt) ||
          (nextStart && nextStart <= requestAt)
        ) {
          return null
        }

        const result = await this.pages.read(source, page)
        if (result.links.length === 0 || (page > 1 && lastPage !== result.lastPage)) {
          throw new Error('일부 목록이 비었거나 페이지 수가 바뀌었습니다.')
        }
        lastPage = result.lastPage
        for (const link of result.links) {
          if (!links.has(link.normalizedUrl)) {
            links.set(link.normalizedUrl, link)
          }
        }
      }
    }

    return [...links.values()]
  }
}

export function createNewsJob(service: NewsService) {
  const argsSchema = z.object({})

  return defineJob({
    name: 'dnf-news-links',
    displayName: '던전앤파이터 신규 링크 확인',
    description: '전체 서버 점검이 끝나면 세리아샵과 이벤트 목록에서 새 링크를 확인합니다.',
    schedule: '* * * * *',
    argsSchema,
    delayMinutes: 1,
    neopleApi: null,
    run: () => service.refresh()
  })
}

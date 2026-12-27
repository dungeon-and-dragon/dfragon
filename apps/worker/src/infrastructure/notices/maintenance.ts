import { createHash } from 'node:crypto'
import type { MaintenanceWindow } from '@dfragon/database'
import { JSDOM } from 'jsdom'
import type { MaintenanceNotice, MaintenanceNotices } from '#application/maintenance/ports.js'
import { readSchedule, readPublishedAt } from './schedule.js'

const NOTICE_ROOT = 'https://df.nexon.com/community/news/notice'
const LIST_URL = `${NOTICE_ROOT}/list?categoryType=1`
const NOTICE_ORIGIN = new URL(NOTICE_ROOT).origin
const NOTICE_PATH = /^\/community\/news\/notice\/(\d+)$/
const WHITESPACE = /\s+/g
const TIMEOUT_MS = 10000

function readList(html: string): MaintenanceNotice[] {
  const document = JSDOM.fragment(html)
  const notices = new Map<string, MaintenanceNotice>()

  for (const row of document.querySelectorAll('.board_list ul')) {
    if (row.querySelector('.category')?.textContent.trim() !== '점검') {
      continue
    }

    const link = row.querySelector('.title a')
    const title = link?.textContent.trim().replace(WHITESPACE, ' ')
    const href = link?.getAttribute('href')?.trim()
    const url = href ? new URL(href, NOTICE_ROOT) : null
    const noticeId = url && NOTICE_PATH.exec(url.pathname)?.[1]

    const rowId = row.querySelector('.title')?.getAttribute('data-no')

    if (!title || !noticeId || url.origin !== NOTICE_ORIGIN || (rowId && rowId !== noticeId)) {
      throw new Error('점검 공지 목록의 제목이나 링크를 확인할 수 없습니다.')
    }

    const previous = notices.get(noticeId)

    if (previous && previous.title !== title) {
      throw new Error('같은 점검 공지에 서로 다른 제목이 있습니다.')
    }

    notices.set(noticeId, {
      noticeId,
      noticeUrl: `${NOTICE_ROOT}/${noticeId}?categoryType=1`,
      title
    })
  }

  if (notices.size === 0) {
    throw new Error('점검 공지 목록이 비어 있습니다.')
  }

  return [...notices.values()]
}

export class DnfMaintenanceNotices implements MaintenanceNotices {
  constructor(readonly request: typeof fetch = fetch) {}

  async #html(url: string): Promise<string> {
    const signal = AbortSignal.timeout(TIMEOUT_MS)
    const response = await this.request(url, {
      signal,
      redirect: 'error'
    })

    if (!response.ok) {
      await response.body?.cancel()

      throw new Error(`점검 공지 요청이 실패했습니다. HTTP ${response.status}`)
    }

    return response.text()
  }

  async list(): Promise<MaintenanceNotice[]> {
    return readList(await this.#html(LIST_URL))
  }

  async read(notice: MaintenanceNotice): Promise<MaintenanceWindow> {
    const checkedAt = new Date()
    const { window } = new JSDOM(await this.#html(notice.noticeUrl))

    try {
      const { document } = window
      const schedule = readSchedule(document, notice.title)
      const publishedAt = readPublishedAt(document)
      const text = document
        .querySelector('.notice_guide')
        ?.textContent.trim()
        .replace(WHITESPACE, ' ')

      const sourceHash = createHash('sha256')
        .update(JSON.stringify([notice.title, text, schedule]))
        .digest('hex')

      return { ...notice, ...schedule, sourceHash, publishedAt, checkedAt }
    } finally {
      window.close()
    }
  }
}

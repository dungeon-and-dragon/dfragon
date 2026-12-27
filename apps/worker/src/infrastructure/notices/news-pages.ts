import type { NewsLink } from '@dfragon/database'
import { JSDOM } from 'jsdom'
import type { NewsPages } from '#application/maintenance/ports.js'

const ROOT = 'https://df.nexon.com/community/news'
const EVENT_LIST = `${ROOT}/event/list`
const ORIGIN = new URL(ROOT).origin
const MAX_LIST_PAGES = 100
const ID = /^[1-9]\d*$/
const LOCATION = /^(?:window\.)?location(?:\.href)?\s*=\s*(['"])(.+?)\1\s*;?$/
const ESCAPED_SLASH = /\\(?:\/|u002f|x2f)/gi
const TRAILING_SLASHES = /\/+$/
const SPACE = /\s+/g

function eventUrl(row: Element) {
  const onclick = row.getAttribute('onclick')?.trim()
  const id = row.getAttribute('data-no')
  const href = row.querySelector('a[href]')?.getAttribute('href') ?? row.getAttribute('href')
  const path =
    (onclick && LOCATION.exec(onclick)?.[2]) || (id && ID.test(id) ? `${ROOT}/event/${id}` : href)
  const value = path?.trim().replace(ESCAPED_SLASH, '/')

  if (!value || value.startsWith('#') || value.startsWith('?')) {
    throw new Error('이벤트 상세 링크가 없습니다.')
  }

  const url = new URL(value, EVENT_LIST)
  if (url.origin !== ORIGIN || url.username || url.password || url.pathname === '/') {
    throw new Error('이벤트 상세 링크의 주소를 확인할 수 없습니다.')
  }

  url.hash = ''
  url.pathname = url.pathname.replace(TRAILING_SLASHES, '')
  url.searchParams.sort()

  return url.href
}

function shopUrl(row: Element) {
  const id = row.getAttribute('data-id')
  if (!id || !ID.test(id)) {
    throw new Error('세리아샵 상품 번호를 확인할 수 없습니다.')
  }

  return `${ROOT}/seriashop/${id}`
}

export class DnfNewsPages implements NewsPages {
  constructor(readonly request: typeof fetch = fetch) {}

  async read(source: NewsLink['source'], page: number) {
    const shop = source === 'seriashop'
    const url = new URL(shop ? `${ROOT}/seriashop/list?category=1` : EVENT_LIST)
    if (page > 1) {
      url.searchParams.set('page', String(page))
    }

    const response = await this.request(url.href, { redirect: 'error' })
    if (!response.ok) {
      await response.body?.cancel()

      throw new Error(`목록 요청이 실패했습니다. HTTP ${response.status}`)
    }

    const document = JSDOM.fragment(await response.text())
    const rows = document.querySelectorAll(shop ? 'ul[data-id], .seriashop > ul' : 'li.title')
    const links: NewsLink[] = []
    for (const row of rows) {
      const title = (row.querySelector('b, a') ?? row).textContent.trim().replace(SPACE, ' ')
      if (!title) {
        throw new Error('목록에서 제목을 확인할 수 없습니다.')
      }

      const normalizedUrl = shop ? shopUrl(row) : eventUrl(row)
      links.push({ source, title, normalizedUrl })
    }

    const paging = document.querySelector('.paging')
    const current = paging?.querySelector('span')?.textContent.trim()
    const lastPage = paging ? Number(paging.querySelector('.end')?.getAttribute('data-page')) : 1

    if (
      (shop && !paging) ||
      !Number.isSafeInteger(lastPage) ||
      lastPage < page ||
      lastPage > MAX_LIST_PAGES ||
      ((lastPage > 1 || current) && Number(current) !== page)
    ) {
      throw new Error('목록 페이지 번호를 확인할 수 없습니다.')
    }

    if (shop && lastPage > 1 && !document.querySelector('ul[data-id]:not(.thismonth)')) {
      throw new Error('세리아샵 판매중 목록에 일반 상품이 없습니다.')
    }

    return { links, lastPage }
  }
}

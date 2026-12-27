import type { MaintenanceSchedule } from '@dfragon/database'
import { z } from 'zod'

const DATE = /^(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일(?:\s*([월화수목금토일]요일))?$/
const TIME_RANGE =
  /^(\d{1,2}:\d{2})\s*~\s*(\d{1,2}:\d{2})(?:\s*\(\d{1,2}:\d{2}부터 [^()~]*이용이 제한됩니다\.\))?$/
const PUBLICATION = /^(\d{4})\.(\d{2})\.(\d{2})\s+(\d{2}:\d{2})$/
const REGULAR = /정기\s*점검/
const TEMPORARY = /임시\s*점검/
const MIXED_TITLE = /무\s*점검|취소/
const WHITESPACE = /\s+/g
const PARTIAL_TITLE = /일부\s*서버|채널/
const PARTIAL_TARGET = /^(?:일부\s*서버|(?:[^~()]+\s+)?채널(?:\s*전체)?)$/
const AMBIGUOUS_TARGET = /미정|또는|예정|전체\s*서버/
const ALL_TITLE = /전체\s*서버/
const WEEKDAY = new Intl.DateTimeFormat('ko-KR', { weekday: 'long', timeZone: 'Asia/Seoul' })
const ALL_SERVERS = /^전체\s*서버$/
const LINE_THROUGH = /\bline-through\b/i
const DATE_SCHEMA = z.iso.date()
const TIME_SCHEMA = z.iso.time({ precision: -1 })

function koreanDate(year: string, month: string, day: string, time: string): Date | null {
  const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  const clock = time.padStart(5, '0')

  if (!DATE_SCHEMA.safeParse(date).success || !TIME_SCHEMA.safeParse(clock).success) {
    return null
  }

  return new Date(`${date}T${clock}:00+09:00`)
}

export function readPublishedAt(document: Document): Date | null {
  const value = document.querySelector('.board_view .sinfo .date')?.textContent.trim()
  const match = value && PUBLICATION.exec(value)

  if (!match) {
    return null
  }

  return koreanDate(match[1], match[2], match[3], match[4])
}

function removeCancelled(document: Document) {
  const cancelled = new Set(document.querySelectorAll('del, s, strike'))
  const elements = new Set(document.querySelectorAll('.notice_guide *'))

  for (const guide of document.querySelectorAll('.notice_guide')) {
    for (let parent: Element | null = guide; parent; parent = parent.parentElement) {
      elements.add(parent)
    }
  }

  for (const element of elements) {
    const style = document.defaultView?.getComputedStyle(element)

    if (style && LINE_THROUGH.test(`${style.textDecoration} ${style.textDecorationLine}`)) {
      cancelled.add(element)
    }
  }

  for (const element of cancelled) {
    element.remove()
  }
}

function readFields(document: Document) {
  removeCancelled(document)

  const tables = [...document.querySelectorAll<HTMLTableElement>('.notice_guide table')].filter(
    (table) => [...table.rows].some((row) => row.cells[0]?.textContent.trim() === '시간')
  )

  if (tables.length !== 1) {
    return null
  }

  const fields = new Map<string, string>()

  for (const row of tables[0].rows) {
    const label = row.cells[0]?.textContent.trim()

    if (!['날짜', '시간', '대상'].includes(label)) {
      continue
    }

    if (fields.has(label) || row.cells.length !== 2) {
      return null
    }

    fields.set(label, row.cells[1].textContent.trim())
  }

  return fields
}

export function readSchedule(document: Document, title: string): MaintenanceSchedule {
  const regular = REGULAR.test(title)
  const temporary = TEMPORARY.test(title)
  const kind = regular ? 'regular' : 'temporary'
  const ambiguousKind = regular === temporary || MIXED_TITLE.test(title)
  const unparsed: MaintenanceSchedule = {
    parseStatus: 'unparsed',
    kind: ambiguousKind ? null : kind,
    scope: 'unknown',
    startsAt: null,
    endsAt: null
  }

  const fields = readFields(document)
  const date = DATE.exec(fields?.get('날짜') ?? '')
  const range = TIME_RANGE.exec(fields?.get('시간') ?? '')
  const target = fields?.get('대상')?.normalize('NFC').replace(WHITESPACE, ' ')

  if (!date || !range || !target || ambiguousKind) {
    return unparsed
  }

  const startsAt = koreanDate(date[1], date[2], date[3], range[1])
  const endsAt = koreanDate(date[1], date[2], date[3], range[2])

  if (!startsAt || !endsAt || startsAt >= endsAt) {
    return unparsed
  }

  if (date[4] && WEEKDAY.format(startsAt) !== date[4]) {
    return unparsed
  }

  const all = ALL_SERVERS.test(target) && !PARTIAL_TITLE.test(title)
  const partial =
    PARTIAL_TARGET.test(target) && !AMBIGUOUS_TARGET.test(target) && !ALL_TITLE.test(title)

  if (!all && !partial) {
    return unparsed
  }

  const scope = all ? 'all' : 'partial'

  const targetText = all ? '전체 서버' : target

  return { parseStatus: 'parsed', kind, scope, targetText, startsAt, endsAt }
}

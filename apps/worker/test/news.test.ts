import assert from 'node:assert/strict'
import test from 'node:test'
import type { NewsWindow, NewsLink } from '@dfragon/database'
import { createNewsJob, NewsService } from '../src/application/maintenance/index.js'
import type { NewsRepository } from '../src/application/maintenance/repository.js'
import { DnfMaintenanceNotices, DnfNewsPages } from '../src/infrastructure/notices/index.js'

const root = 'https://df.nexon.com/community/news'
const shop = `${root}/seriashop/list?category=1`
const events = `${root}/event/list`
const detail = `${root}/notice/123?categoryType=1`
const context = { reportProgress: () => undefined }
const at = (minutes: number) => new Date(Date.parse('2026-12-24T10:00:00+09:00') + minutes * 60_000)

function notice(end: string) {
  return `<div class="notice_guide"><table>
    <tr><th>날짜</th><td>2026년 12월 24일</td></tr>
    <tr><th>시간</th><td>04:30 ~ <del>09:30</del> ${end}</td></tr>
    <tr><th>대상</th><td>전체 서버</td></tr>
  </table></div>`
}

function shopPage(id: number, page = 1) {
  return `<ul data-id="${id}"><li><i>추천</i><b>상품 ${id}</b></li></ul>
    <article class="paging"><span>${page}</span><a class="end" data-page="2"></a></article>`
}

const eventPage = String.raw`
  <li class="title" onclick="window.location.href='\/pg/forest';"><b>행사</b></li>
  <li class="title"><a href="https://df.nexon.com/pg/forest/#top">새 제목</a></li>
  <li class="title" data-no="777"><b>행사 777</b></li>
  <li class="title"><a href="/community/news/event/777">다른 제목</a></li>
  <li class="title" onclick="location.href='https:\/\/df.nexon.com\/community/news/seriashop/656'">상품</li>
  <li class="title"><a href="/pr/reserve">예약</a></li>`

function setup() {
  let clock = at(-1)
  const endsAt = at(0)
  const checkedAt = at(-5)
  const lastSeenAt = at(-400)
  const window: NewsWindow = {
    noticeId: '123',
    noticeUrl: detail,
    title: '정기점검 안내',
    endsAt,
    checkedAt,
    confirmedAt: null
  }
  const state: Awaited<ReturnType<NewsRepository['state']>> = {
    initialized: true,
    nextStart: null,
    lastSeenAt,
    windows: [window]
  }
  const saved: { links: NewsLink[]; noticeId: string | null; time: Date }[] = []
  const calls: string[] = []
  const html = new Map([
    [detail, notice('10:30')],
    [shop, shopPage(656)],
    [`${shop}&page=2`, shopPage(656, 2)],
    [events, eventPage]
  ])
  const request: typeof fetch = async (url) => {
    calls.push(String(url))
    const page = html.get(String(url))

    if (page === undefined) {
      return new Response(null, { status: 503 })
    }

    return new Response(page)
  }

  const repository: NewsRepository = {
    async state() {
      return state
    },
    async save(result) {
      if (result.scope === 'all') {
        window.endsAt = result.endsAt
        window.checkedAt = clock
      }
    },
    async confirm(id, end, time) {
      assert.equal(id, window.noticeId)
      assert.deepEqual(end, window.endsAt)
      if (window.checkedAt >= end) {
        window.confirmedAt = time
      }
    },
    async record(links, time, noticeId) {
      saved.push({ links, time, noticeId })
      state.lastSeenAt = time

      return []
    }
  }

  const notices = new DnfMaintenanceNotices(request)
  const run = async (minute: number, now = () => clock) => {
    clock = at(minute)
    const service = new NewsService(notices, new DnfNewsPages(request), repository, now)
    const job = createNewsJob(service)

    return job.run({}, context)
  }

  return { calls, state, html, saved, run, window, repository }
}

test('전체 서버 점검 연장을 저장한 뒤 종료 확인 직후, 15분 뒤와 60분 뒤에만 두 목록을 읽는다', async (t) => {
  const now = at(0)
  t.mock.timers.enable({ apis: ['Date'], now })
  const { calls, run, saved, window } = setup()
  await run(-1)
  assert.deepEqual(calls, [])
  await run(0)
  await run(29)
  assert.deepEqual(calls, [detail])
  assert.deepEqual(window.endsAt, at(30))
  t.mock.timers.setTime(at(30).getTime())
  for (const minute of [30, 31, 44, 45, 46, 89, 90, 91]) {
    await run(minute)
  }
  assert.deepEqual(calls, [
    detail,
    detail,
    ...Array(3)
      .fill([shop, `${shop}&page=2`, events])
      .flat()
  ])
  assert.deepEqual(
    saved.map((row) => [row.time, row.noticeId]),
    [
      [at(30), '123'],
      [at(45), '123'],
      [at(90), '123']
    ]
  )
})

test('최초 저장은 공지 없이 페이지, 출처가 겹친 상품과 서로 다른 표기의 행사 URL을 하나씩 남긴다', async () => {
  const { state, run, saved } = setup()
  state.windows = []
  state.lastSeenAt = null
  await run(0)
  await run(1)
  const time = at(0)
  assert.deepEqual(saved, [
    {
      time,
      noticeId: null,
      links: [
        { source: 'seriashop', title: '상품 656', normalizedUrl: `${root}/seriashop/656` },
        { source: 'event', title: '행사', normalizedUrl: 'https://df.nexon.com/pg/forest' },
        { source: 'event', title: '행사 777', normalizedUrl: `${root}/event/777` },
        { source: 'event', title: '예약', normalizedUrl: 'https://df.nexon.com/pr/reserve' }
      ]
    }
  ])
})

test('종료 공지 해석에 실패하면 조회를 보류하고 목록 중간에 새 점검이 시작되면 저장도 멈춘다', async () => {
  const { calls, html, run, saved, window, repository, state } = setup()
  html.set(detail, '<div>점검</div>')
  await run(0)
  assert.deepEqual(calls, [detail])
  window.checkedAt = at(1)
  repository.state = async () => {
    if (calls.includes(shop)) {
      const endsAt = at(10)
      state.windows.push({ ...window, noticeId: '456', endsAt })
    }

    return state
  }
  await run(1)
  assert.deepEqual(calls, [detail, shop])
  assert.equal(saved.length, 0)
})

test('한 페이지라도 요청 실패, 빈 목록, 잘못된 URL이면 저장하지 않고 다음 실행에서 다시 읽는다', async () => {
  const { state, html, run, saved } = setup()
  state.windows[0].confirmedAt = at(0)
  state.windows[0].checkedAt = at(0)
  html.delete(`${shop}&page=2`)
  const unavailable = /HTTP 503/
  const empty = /목록이 비었/
  const invalid = /이벤트 상세/
  await assert.rejects(run(0), unavailable)
  const missingPage = /페이지 번호/
  html.set(shop, '<ul data-id="656"><li><b>상품 656</b></li></ul>')
  await assert.rejects(run(1), missingPage)
  html.set(shop, shopPage(656))
  html.set(`${shop}&page=2`, shopPage(656).replace('<span>1</span>', ''))
  await assert.rejects(run(1), missingPage)
  html.set(`${shop}&page=2`, shopPage(656, 2))
  html.set(events, '<ul></ul>')
  await assert.rejects(run(1), empty)
  html.set(events, eventPage + '<li class="title"><a href="https://example.org/pg/a">행사</a></li>')
  await assert.rejects(run(2), invalid)
  assert.equal(saved.length, 0)
  html.set(events, eventPage)
  await run(3)
  assert.deepEqual(
    saved.map((row) => row.time),
    [at(3)]
  )
})

test('점검 종료 공지를 늦게 확인한 경우에도 실제 확인 시각부터 재조회 시각을 계산한다', async (t) => {
  const now = at(8)
  t.mock.timers.enable({ apis: ['Date'], now })
  const { run, html, saved, calls } = setup()
  html.set(detail, notice('10:00'))
  await run(8)
  await run(15)
  await run(23)
  await run(60)
  await run(68)
  assert.deepEqual(
    saved.map((row) => row.time),
    [at(8), at(23), at(68)]
  )
  assert.equal(calls.filter((url) => url === detail).length, 1)
})

test('DB 응답을 기다리다가 다음 점검 시작 시각이 되면 첫 페이지도 요청하지 않는다', async () => {
  const { state, run, calls } = setup()
  state.windows = []
  state.lastSeenAt = null
  state.nextStart = at(0)
  let time = -4
  await run(-1, () => at(++time))
  assert.deepEqual(calls, [])
})

test('최초 점검 공지 job이 끝나지 않으면 일부 공지가 이미 있어도 기준 목록을 읽지 않는다', async () => {
  const { state, calls, run } = setup()
  state.lastSeenAt = null
  state.initialized = false
  state.windows = []
  await run(0)
  assert.deepEqual(calls, [])
})

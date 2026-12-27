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

function setup(now?: () => Date) {
  let clock = at(-1)
  const endsAt = at(0)
  const checkedAt = at(-5)
  const lastSeenAt = at(-400)
  const noticeStartedAt = at(0)
  const window: NewsWindow = {
    noticeId: '123',
    noticeUrl: detail,
    title: '정기점검 안내',
    endsAt,
    checkedAt,
    confirmedAt: null
  }
  const state: Awaited<ReturnType<NewsRepository['state']>> = {
    noticeStartedAt,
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
  const readTime = now ?? (() => clock)
  const service = new NewsService(notices, new DnfNewsPages(request), repository, readTime)
  const job = createNewsJob(service)
  const run = async (minute: number) => {
    clock = at(minute)

    return job.run({}, context)
  }

  return { calls, state, html, saved, run, window, repository }
}

test('전체 서버 점검 연장을 저장한 뒤 종료 확인 직후, 15분 뒤와 60분 뒤에만 두 목록을 읽는다', async (t) => {
  const now = at(0)
  t.mock.timers.enable({ apis: ['Date'], now })
  const { calls, run, saved, window, state } = setup()
  state.noticeStartedAt = at(-10)
  await run(-1)
  assert.deepEqual(calls, [])
  state.noticeStartedAt = at(0)
  await run(0)
  state.noticeStartedAt = at(20)
  await run(29)
  assert.deepEqual(calls, [detail])
  assert.deepEqual(window.endsAt, at(30))
  t.mock.timers.setTime(at(30).getTime())
  for (const [noticeMinute, minutes] of [
    [30, [30, 31]],
    [40, [44, 45, 46]],
    [80, [89]],
    [90, [90, 91]]
  ] as const) {
    state.noticeStartedAt = at(noticeMinute)
    for (const minute of minutes) {
      await run(minute)
    }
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
  const { run, html, saved, calls, state } = setup()
  html.set(detail, notice('10:00'))
  await run(8)
  state.noticeStartedAt = at(10)
  await run(15)
  state.noticeStartedAt = at(20)
  await run(23)
  state.noticeStartedAt = at(60)
  await run(60)
  await run(68)
  assert.deepEqual(
    saved.map((row) => row.time),
    [at(8), at(23), at(68)]
  )
  assert.equal(calls.filter((url) => url === detail).length, 1)
})

test('DB 응답을 기다리다가 다음 점검 시작 시각이 되면 첫 페이지도 요청하지 않는다', async () => {
  let clock = at(1)
  const { state, run, calls, repository } = setup(() => clock)
  state.windows = []
  state.lastSeenAt = null
  state.nextStart = at(2)
  repository.state = async () => {
    clock = at(2)

    return state
  }
  await run(1)
  assert.deepEqual(calls, [])
})

test('최초 점검 공지 job이 끝나지 않으면 일부 공지가 이미 있어도 기준 목록을 읽지 않는다', async () => {
  const { state, calls, run } = setup()
  state.lastSeenAt = null
  state.noticeStartedAt = null
  state.windows = []
  await run(0)
  assert.deepEqual(calls, [])
})

test('여러 페이지 중 반복 추천 상품만 남은 페이지가 있으면 기준 목록 전체를 보류한다', async () => {
  const { state, html, run, saved, calls } = setup()
  state.lastSeenAt = null
  state.windows = []
  const second = `${shop}&page=2`
  const recommendation = '<ul class="thismonth" data-id="656"><li><b>추천 상품</b></li></ul>'
  const missingProducts = /일반 상품/
  html.set(shop, recommendation + shopPage(657))
  html.set(
    second,
    `${recommendation}<article class="paging"><span>2</span><a class="end" data-page="2"></a></article>`
  )
  await assert.rejects(run(0), missingProducts)
  assert.equal(saved.length, 0)
  assert.deepEqual(calls, [shop, second])

  html.set(second, recommendation + shopPage(658, 2))
  await run(1)
  assert.equal(saved.length, 1)
  assert.equal(saved[0].noticeId, null)
  const products = saved[0].links.filter((link) => link.source === 'seriashop')
  assert.deepEqual(
    products.map((link) => link.normalizedUrl),
    [`${root}/seriashop/656`, `${root}/seriashop/657`, `${root}/seriashop/658`]
  )
})

test('재시작 직후 지난 점검의 재조회가 남아도 놓친 공지 갱신이 성공하고 새 점검이 끝나야 목록을 읽는다', async () => {
  const { state, window, calls, run, saved } = setup()
  window.confirmedAt = at(0)
  window.checkedAt = at(0)
  state.lastSeenAt = at(0)
  state.noticeStartedAt = at(9)
  await run(15)
  state.noticeStartedAt = null
  await run(16)

  const endsAt = at(25)
  const checkedAt = at(17)
  state.windows.unshift({ ...window, noticeId: '456', endsAt, checkedAt, confirmedAt: null })
  state.noticeStartedAt = checkedAt
  await run(17)
  assert.deepEqual(calls, [])
  assert.equal(saved.length, 0)

  state.windows[0].checkedAt = at(25)
  state.windows[0].confirmedAt = at(25)
  state.noticeStartedAt = at(20)
  await run(25)
  assert.deepEqual(calls, [shop, `${shop}&page=2`, events])
  assert.equal(saved[0].noticeId, '456')
})

test('재시작한 주기에 이미 공지 갱신이 성공했으면 남은 링크 재조회를 바로 실행한다', async () => {
  const { state, window, run, saved } = setup()
  window.confirmedAt = at(0)
  window.checkedAt = at(0)
  state.lastSeenAt = at(0)
  state.noticeStartedAt = at(10)
  await run(15)
  assert.equal(saved[0].noticeId, '123')
})

test('같은 worker에서 다음 공지 주기의 갱신이 성공할 때까지 이전 점검의 재조회를 보류한다', async () => {
  const { state, window, run, calls, saved } = setup()
  window.checkedAt = at(5)
  window.confirmedAt = at(5)
  state.lastSeenAt = at(5)
  state.noticeStartedAt = at(10)

  await run(19)
  await run(20)
  assert.deepEqual(calls, [])
  assert.equal(saved.length, 0)

  state.noticeStartedAt = at(20)
  await run(21)
  assert.deepEqual(calls, [shop, `${shop}&page=2`, events])
  assert.deepEqual(
    saved.map((row) => row.time),
    [at(21)]
  )
})

test('다음 페이지의 DB 응답을 기다리다 공지 주기가 바뀌면 요청을 멈추고 갱신 뒤 처음부터 읽는다', async () => {
  let clock = at(19)
  const { state, repository, run, calls, saved } = setup(() => clock)
  state.windows = []
  state.lastSeenAt = null
  state.noticeStartedAt = at(10)
  repository.state = async () => {
    if (calls.length === 1) {
      clock = at(20)
    }

    return state
  }

  await run(19)
  assert.deepEqual(calls, [shop])
  assert.equal(saved.length, 0)

  state.noticeStartedAt = at(20)
  await run(20)
  assert.deepEqual(calls, [shop, shop, `${shop}&page=2`, events])
  assert.equal(saved.length, 1)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import type { MaintenanceWindow } from '@dfragon/database'
import { createMaintenanceJob, MaintenanceService } from '../src/application/maintenance/index.js'
import { DnfMaintenanceNotices } from '../src/infrastructure/notices/index.js'

const root = 'https://df.nexon.com/community/news/notice'
const listUrl = `${root}/list?categoryType=1`
const detailUrl = `${root}/123?categoryType=1`
const context = { reportProgress: () => undefined }
const noticeError = /점검 공지/

function row(id: number, title: string, category = '점검') {
  return `<ul>
    <li class="category"><b>${category}</b></li>
    <li class="title" data-no="${id}"><a href="    /community/news/notice/${id}?categoryType=1
">${title}</a></li>
    <li class="date">2026.12.22</li>
  </ul>`
}

function list(...rows: string[]) {
  return `<article class="board_list news_list">${rows.join('')}</article>`
}

function detail(time: string, date = '2026년 12월 24일', target = '전체 서버') {
  return `<div class="board_view">
    <p class="sinfo"><span class="date">2026.12.22 16:30</span><span class="hits">100</span></p>
    <div class="notice_guide">
      <table><tbody>
        <tr><th scope="col">날짜</th><td>${date}</td></tr>
        <tr><th scope="col">시간</th><td>${time}</td></tr>
        <tr><th scope="col">대상</th><td>${target}</td></tr>
        <tr><th scope="col">내용</th><td>다른 일정 10:00 ~ 12:00</td></tr>
      </tbody></table>
    </div>
  </div>`
}

async function read(html: string, title = '정기점검 안내') {
  const notices = new DnfMaintenanceNotices(async () => new Response(html))

  return notices.read({ noticeId: '123', noticeUrl: detailUrl, title })
}

test('취소된 대상을 제외하고 공백을 정리한 채널 이름을 보존한다', async () => {
  const first = await read(detail('04:30 ~ 10:00', undefined, ' A  채널 '))
  const next = await read(detail('04:30 ~ 10:00', undefined, '<del>A 채널</del> B&nbsp; 채널'))
  assert.equal(first.scope, 'partial')
  assert.equal(next.scope, 'partial')
  assert.equal(first.targetText, 'A 채널')
  assert.equal(next.targetText, 'B 채널')
})

for (const [name, html, start, end] of [
  ['일반', detail('04:30 ~ 10:00'), '2026-12-24T04:30', '2026-12-24T10:00'],
  [
    '시작 시각 변경',
    detail('<span style="text-decoration-line: line-through;">05:30</span> 04:30 ~ 10:00'),
    '2026-12-24T04:30',
    '2026-12-24T10:00'
  ],
  [
    '연장',
    detail('05:00 ~ <del>10:00</del> <s>10:30</s> 11:00'),
    '2026-12-24T05:00',
    '2026-12-24T11:00'
  ],
  [
    '조기 종료',
    detail(
      '05:00 ~ <strike>10:00</strike><span style="text-decoration: line-through">09:50</span>09:40'
    ),
    '2026-12-24T05:00',
    '2026-12-24T09:40'
  ],
  [
    '수요일',
    detail(
      '05:00 ~ 10:00',
      '2026년 9월 23일 <span style="text-decoration-line: underline">수요일</span>'
    ),
    '2026-09-23T05:00',
    '2026-09-23T10:00'
  ],
  [
    '스타일시트 취소선',
    '<style>.old { text-decoration: line-through }</style>' +
      detail('<span class="old">04:30 ~ 10:00</span>06:00 ~ 11:00'),
    '2026-12-24T06:00',
    '2026-12-24T11:00'
  ],
  [
    '첫 요소 취소선',
    '<style>td > span:first-child { text-decoration: line-through }</style>' +
      detail('<span>04:30</span><span>06:00</span> ~ 11:00'),
    '2026-12-24T06:00',
    '2026-12-24T11:00'
  ],
  [
    '인접 요소 취소선',
    '<style>del + span { text-decoration: line-through }</style>' +
      detail('06:00 ~ <del>10:00</del><span>10:30</span>11:00'),
    '2026-12-24T06:00',
    '2026-12-24T11:00'
  ]
]) {
  test(`${name} 정기점검 표의 유효한 시간을 한국 시각으로 읽는다`, async () => {
    const window = await read(html)

    assert.equal(window.parseStatus, 'parsed')
    assert.equal(window.kind, 'regular')
    assert.equal(window.scope, 'all')
    assert.deepEqual(window.startsAt, new Date(`${start}:00+09:00`))
    assert.deepEqual(window.endsAt, new Date(`${end}:00+09:00`))
  })
}

test('일부 채널 임시점검은 부가 설명에 적힌 이용 제한 시각을 점검 시간에 넣지 않는다', async () => {
  const window = await read(
    detail(
      '16:00 ~ <s>17:00</s> 16:09<br>(15:30부터 잔광의 항전 콘텐츠 이용이 제한됩니다.)',
      '2026년 8월 6일',
      '잔광의 항전 채널 전체'
    ),
    '일부 채널 임시점검 안내'
  )

  assert.equal(window.kind, 'temporary')
  assert.equal(window.scope, 'partial')
  assert.deepEqual(window.startsAt, new Date('2026-08-06T16:00:00+09:00'))
  assert.deepEqual(window.endsAt, new Date('2026-08-06T16:09:00+09:00'))
})

test('대상, 날짜, 시간, 점검 종류가 불명확하면 차단 가능한 일정을 만들지 않는다', async () => {
  for (const [html, title] of [
    ['<table></table>'],
    [`<del>${detail('04:30 ~ 10:00')}</del>`],
    [
      detail('04:30 ~ 10:00').replace(
        'class="notice_guide"',
        'class="notice_guide" style="text-decoration: line-through"'
      )
    ],
    [detail('04:30 ~ 10:00', '2026년 12월 24일 수요일')],
    [detail('04:30 ~ 10:00', undefined, '채널 미정')],
    [detail('04:30 ~ 10:00', undefined, '전체 서버 또는 일부 채널')],
    [detail('04:30 ~ 10:00', undefined, '일부 서버'), '전체 서버 임시점검 안내'],
    [detail('04:30 ~ 10:00'), '잔광의 항전 채널 임시점검 안내'],
    [detail('04:30 ~ 10:00', '2026년 2월 30일')],
    [detail('04:30 ~ 10:00', undefined, '협의 중')],
    [detail('05:30 04:30 ~ 10:00')],
    [detail('04:30 ~ 25:00')],
    [detail('10:00 ~ 04:30')],
    [detail('04:30 ~ 10:00') + detail('11:00 ~ 13:00')],
    [detail('04:30 ~ 10:00'), '점검 안내'],
    [detail('04:30 ~ 10:00'), '일부 채널 임시점검 안내']
  ]) {
    const window = await read(html, title)

    assert.equal(window.parseStatus, 'unparsed', html)
    assert.equal(window.scope, 'unknown')
    assert.equal(window.startsAt, null)
    assert.equal(window.endsAt, null)
  }
})

function tracker(request: typeof fetch) {
  const saved: MaintenanceWindow[] = []
  const withdrawn: string[] = []
  const service = new MaintenanceService(new DnfMaintenanceNotices(request), {
    async withdraw(noticeId) {
      withdrawn.push(noticeId)
    },
    async save(window) {
      saved.push(window)
    }
  })

  const job = createMaintenanceJob(service)

  return { job, saved, withdrawn }
}

test('10분마다 점검 목록에서 무점검 패치와 일반 공지를 건너뛰고 같은 공지의 변경을 다시 확인한다', async () => {
  const page = list(
    row(123, '임시점검 안내'),
    row(456, '무점검 패치 안내'),
    row(789, '공지', '일반')
  )

  let html = detail('04:00 ~ 05:00')
  const { job, saved } = tracker(async (url) => {
    if (url === listUrl) {
      return new Response(page)
    }

    assert.equal(url, detailUrl)

    return new Response(html)
  })

  assert.equal(job.schedule, '*/10 * * * *')
  assert.equal(job.neopleApi, null)
  assert.deepEqual(await job.run({}, context), { checked: 1, unparsed: 0 })

  html = html.replace('>100<', '>200<')
  await job.run({}, context)

  html = detail('04:00 ~ <del>05:00</del> 06:00')
  await job.run({}, context)

  html = detail('미정')
  assert.deepEqual(await job.run({}, context), { checked: 1, unparsed: 1 })

  const [first, unchanged, revised, unknown] = saved

  assert.equal(first.kind, 'temporary')
  assert.equal(first.scope, 'all')
  assert.deepEqual(first.publishedAt, new Date('2026-12-22T16:30:00+09:00'))
  assert.equal(first.sourceHash, unchanged.sourceHash)
  assert.equal(first.noticeId, '123')
  assert.equal(revised.noticeId, first.noticeId)
  assert.deepEqual(revised.endsAt, new Date('2026-12-24T06:00:00+09:00'))
  assert.notEqual(revised.sourceHash, first.sourceHash)
  assert.equal(unknown.parseStatus, 'unparsed')
})

test('이전에 확인한 공지가 무점검 패치나 점검 취소로 바뀌면 해당 공지만 제외한다', async () => {
  let page = list(row(123, '임시점검 안내'))
  const { job, saved, withdrawn } = tracker(async (url) => {
    if (url === listUrl) {
      return new Response(page)
    }

    return new Response(detail('04:00 ~ 05:00'))
  })

  await job.run({}, context)
  page = list(
    row(123, '9/23(수) 무점검 패치 안내'),
    row(456, '임시점검 취소 안내 (수정)'),
    row(789, '[취소] 임시점검 안내'),
    row(987, '[취소] 12/24(목) 정기점검 안내'),
    row(654, '[취소] 전체 서버 임시점검 안내'),
    row(765, '12/24(목) 일부 채널 임시점검 취소 안내'),
    row(321, '정기점검 및 무점검 패치 안내')
  )
  await job.run({}, context)

  assert.deepEqual(withdrawn.toSorted(), ['123', '456', '654', '765', '789', '987'])
  assert.deepEqual(
    saved.map((window) => [window.noticeId, window.parseStatus]),
    [
      ['123', 'parsed'],
      ['321', 'unparsed']
    ]
  )
})

test('같은 공지 ID의 전체 서버 점검이 전체 서버 무점검 패치로 바뀌면 기존 일정을 철회한다', async () => {
  let page = list(row(123, '12/24(목) 전체 서버 정기점검 안내'))
  const html = detail('04:30 ~ 10:00')
  const { job, saved, withdrawn } = tracker(async (url) => {
    const body = url === listUrl ? page : html

    return new Response(body)
  })

  await job.run({}, context)
  assert.equal(saved[0].noticeId, '123')
  assert.equal(saved[0].scope, 'all')
  assert.deepEqual(withdrawn, [])

  page = list(row(123, '12/24(목) 전체 서버 무점검 패치 안내'))
  await job.run({}, context)

  assert.deepEqual(withdrawn, ['123'])
  assert.equal(saved.length, 1)
})

test('점검 연장이나 시각 변경의 취소는 같은 공지의 기존 점검 일정을 철회하지 않는다', async () => {
  let title = '임시점검 안내'
  const { job, saved, withdrawn } = tracker(async (url) => {
    if (url === listUrl) {
      const page = list(row(123, title))

      return new Response(page)
    }

    return new Response(detail('04:00 ~ 05:00'))
  })

  await job.run({}, context)

  for (const revised of [
    '[취소] 임시점검 연장 안내',
    '(취소) 전체 서버 임시점검 시작 시각 변경 안내',
    '임시점검 연장 취소 안내'
  ]) {
    title = revised
    await job.run({}, context)
  }

  assert.deepEqual(withdrawn, [])
  assert.deepEqual(
    saved.map((window) => [window.noticeId, window.parseStatus]),
    [
      ['123', 'parsed'],
      ['123', 'unparsed'],
      ['123', 'unparsed'],
      ['123', 'unparsed']
    ]
  )
})

test('목록 오류나 빈 목록에는 저장하지 않고 상세 요청 오류는 다른 공지의 저장을 막지 않는다', async () => {
  for (const page of [
    new Response(null, { status: 503 }),
    new Response(list()),
    new Response(list(row(123, '무점검 패치 안내'), row(123, '임시점검 안내')))
  ]) {
    const { job, saved, withdrawn } = tracker(async () => page)

    await assert.rejects(job.run({}, context), noticeError)
    assert.deepEqual(saved, [])
    assert.deepEqual(withdrawn, [])
  }

  const { job, saved } = tracker(async (url) => {
    if (url === listUrl) {
      const page = list(row(456, '임시점검 안내'), row(123, '정기점검 안내'))

      return new Response(page)
    }

    if (url === detailUrl) {
      return new Response(detail('04:30 ~ 10:00'))
    }

    return new Response(null, { status: 503 })
  })

  await assert.rejects(job.run({}, context), AggregateError)
  assert.deepEqual(
    saved.map((window) => window.noticeId),
    ['123']
  )
})

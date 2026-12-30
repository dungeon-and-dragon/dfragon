import assert from 'node:assert/strict'
import { once } from 'node:events'
import { get } from 'node:http'
import test from 'node:test'
import { DEFAULT_STATS_SETTINGS } from '@dfragon/lib/stats-settings'
import type { StatsSetting } from '@dfragon/database'
import type { LabCurrencyRepository } from '../src/application/lab-currencies/repository.js'
import type { LabCandidateRepository } from '../src/application/lab-candidates/repository.js'
import type { LabItemDetailRepository } from '../src/application/lab-item-details/repository.js'
import type { LabItemRepository } from '../src/application/lab-items/repository.js'
import type { JobRepository } from '../src/application/jobs/repository.js'
import { type OpsHttpAppOptions, createOpsHttpApp } from '../src/runtime/ops-app.js'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

// 로그에 나오면 안 되는 요청 값이다. 모두 합성 값이며 실제 credential이 아니다.
const secrets = {
  token: 'fake-bearer-token-7f3a',
  cookie: 'fake-cookie-value-91bd',
  query: 'fake-query-secret-4c2e',
  pathValue: 'fake-path-job-8d1f',
  bodyValue: 'fake-body-argument-2a6e',
  errorDetail: 'fake-internal-detail-0b6c',
  clientCorrelationId: 'client-chosen-id-5e9a'
}
const sensitiveHeaders = {
  Authorization: `Bearer ${secrets.token}`,
  Cookie: `session=${secrets.cookie}`,
  'X-Correlation-Id': secrets.clientCorrelationId
}

function gate() {
  let release!: () => void
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })

  return { promise, release }
}

function collectAccessLogs() {
  const lines: string[] = []
  let notify: (() => void) | undefined
  const sink = (line: string): void => {
    lines.push(line)
    notify?.()
  }
  // 응답을 받은 뒤 서버의 close event가 늦게 올 수 있어 줄 수로 완료를 기다린다.
  const waitFor = async (count: number): Promise<void> => {
    while (lines.length < count) {
      await new Promise<void>((resolve) => {
        notify = resolve
      })
    }
  }

  return { lines, sink, waitFor }
}

function readEntry(line: string) {
  const { time, durationMs, correlationId, ...fields } = JSON.parse(line) as Record<string, unknown>
  assert.equal(typeof time, 'string')
  assert(Number.isInteger(durationMs))
  assert.match(correlationId as string, UUID_PATTERN)

  return { correlationId: correlationId as string, fields }
}

// 이름이 stats인 job 하나만 있는 것처럼 답하며 DB를 쓰지 않는다.
const statsOnlyJobs: JobRepository = {
  readOverviews: async () => [],
  readRuns: async () => [],
  requestRun: async () => ({ status: 'requested', id: 1 }),
  setPaused: async (name) => (name === 'stats' ? 'updated' : 'not-found')
}

const unusedCollection = async () => assert.fail('이 테스트는 수집 대기열을 읽으면 안 된다')

const unusedLabItems = async () => assert.fail('이 테스트는 실험실 아이템을 다루면 안 된다')
const unusedLabItemStore: LabItemRepository = {
  readGroups: unusedLabItems,
  replaceGroup: unusedLabItems
}
const unusedLabItemDetailStore: LabItemDetailRepository = {
  readDetails: unusedLabItems,
  readIcon: unusedLabItems,
  save: unusedLabItems
}
const unusedLabCandidateStore: LabCandidateRepository = {
  upsert: unusedLabItems,
  saveIcon: unusedLabItems,
  deleteOtherVersions: unusedLabItems,
  readCandidates: unusedLabItems,
  readIcon: unusedLabItems,
  readPriceHistory: unusedLabItems,
  exclude: unusedLabItems,
  include: unusedLabItems,
  readExclusions: unusedLabItems
}
const unusedLabCurrencyStore: LabCurrencyRepository = {
  readCurrencies: unusedLabItems,
  readIcon: unusedLabItems,
  add: unusedLabItems,
  update: unusedLabItems
}

function opsApp(options: Partial<OpsHttpAppOptions>) {
  return createOpsHttpApp({
    jobs: statsOnlyJobs,
    readQueueCounts: async () => [],
    collection: { readSummary: unusedCollection, requeue: unusedCollection },
    searchFilters: { read: unusedLabItems, change: unusedLabItems },
    professionRecipes: { read: unusedLabItems, save: unusedLabItems },
    contentClearSettings: {
      readSettings: () => assert.fail('컨텐츠 설정을 읽으면 안 된다'),
      change: () => assert.fail('컨텐츠 설정을 바꾸면 안 된다')
    },
    labItems: unusedLabItemStore,
    labCurrencies: unusedLabCurrencyStore,
    labItemDetails: unusedLabItemDetailStore,
    labCandidates: unusedLabCandidateStore,
    auctionOrbs: {
      read: () => assert.fail('경매 보주 목록을 읽으면 안 된다'),
      save: () => assert.fail('경매 보주를 저장하면 안 된다')
    },
    patchSkills: {
      readAdoption: () => assert.fail('패치 스킬 채택률을 읽으면 안 된다'),
      readVisibility: () => assert.fail('패치 스킬 노출 설정을 읽으면 안 된다'),
      setVisibility: () => assert.fail('패치 스킬 노출 설정을 바꾸면 안 된다'),
      resetVisibility: () => assert.fail('패치 스킬 노출 설정을 바꾸면 안 된다'),
      readLevelCaps: () => assert.fail('스킬 차트 끝 레벨을 읽으면 안 된다'),
      setLevelCap: () => assert.fail('스킬 차트 끝 레벨을 바꾸면 안 된다'),
      resetLevelCap: () => assert.fail('스킬 차트 끝 레벨을 바꾸면 안 된다')
    },
    writeAccessLog: () => undefined,
    ...options
  })
}

async function startOpsApp(t: test.TestContext, options: Partial<OpsHttpAppOptions>) {
  const app = opsApp(options)
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()

  return (path: string, init: RequestInit = {}) => fetch(`${origin}${path}`, init)
}

const json = { 'Content-Type': 'application/json' }

test('운영 app은 배치 Neople 키 관리 경로에 404를 반환한다', async (t) => {
  const request = await startOpsApp(t, {})
  const path = '/api/batch-neople-keys'
  const removedRoutes = [
    ['GET', path],
    ['POST', path],
    ['POST', `${path}/1/enable`],
    ['POST', `${path}/1/disable`],
    ['DELETE', `${path}/1`]
  ] as const

  for (const [method, url] of removedRoutes) {
    const response = await request(url, { method, headers: json })
    assert.equal(response.status, 404, `${method} ${url}`)
    assert.deepEqual(await response.json(), { statusCode: 404, message: 'Not Found' })
  }
})

test('가입 회원 경로는 가입된 계정의 표시 항목과 총원만 주고 페이지 크기를 50으로 고정한다', async (t) => {
  const member = {
    id: 9007199254740993n,
    displayName: '회원1',
    username: 'member_1',
    adventureNames: ['모험단1', '모험단2'],
    joinedAt: new Date('2026-12-24T15:00:00.000Z'),
    discordUserId: 'fake-discord-id',
    avatarUrl: 'https://example.test/avatar',
    sessions: ['fake-session']
  }
  const memberWithoutAdventures = {
    id: 9007199254740992n,
    displayName: '회원2',
    username: 'member_2',
    adventureNames: [],
    joinedAt: new Date('2026-12-23T15:00:00.000Z')
  }
  const read = t.mock.fn<NonNullable<OpsHttpAppOptions['members']>['read']>(
    async (page, _pageSize) => {
      const members = page === 1 ? [member, memberWithoutAdventures] : []

      return { members, total: 2 }
    }
  )
  const request = await startOpsApp(t, { members: { read } })

  const first = await request('/api/members')
  assert.equal(first.status, 200)
  assert.deepEqual(await first.json(), {
    members: [
      {
        id: '9007199254740993',
        displayName: '회원1',
        username: 'member_1',
        adventureCount: 2,
        adventureNames: ['모험단1', '모험단2'],
        joinedAt: '2026-12-24T15:00:00.000Z'
      },
      {
        id: '9007199254740992',
        displayName: '회원2',
        username: 'member_2',
        adventureCount: 0,
        adventureNames: [],
        joinedAt: '2026-12-23T15:00:00.000Z'
      }
    ],
    total: 2
  })
  const second = await request('/api/members?page=2')
  assert.equal(second.status, 200)
  assert.deepEqual(await second.json(), { members: [], total: 2 })
  assert.deepEqual(
    read.mock.calls.map(({ arguments: args }) => args),
    [
      [1, 50],
      [2, 50]
    ]
  )
})

test('가입 회원 경로는 잘못된 페이지를 400으로 거절하고 계정을 읽지 않는다', async (t) => {
  const request = await startOpsApp(t, {
    members: { read: () => assert.fail('검증에 실패하면 계정을 읽으면 안 된다') }
  })

  for (const query of [
    'page=',
    'page=0',
    'page=-1',
    'page=1.5',
    'page=1e2',
    'page=%201',
    'page=9007199254740992',
    'page=1&page=2'
  ]) {
    const response = await request(`/api/members?${query}`)
    assert.equal(response.status, 400, query)
    assert.equal((await response.json()).error.code, 'INVALID_OPS_REQUEST', query)
  }
})

test('운영 app 접근 로그는 요청마다 route template과 allowlist field만 남기고 경로 값, query, body, header는 남기지 않는다', {
  timeout: 5000
}, async (t) => {
  const logs = collectAccessLogs()
  const request = await startOpsApp(t, { writeAccessLog: logs.sink })
  const jobPath = `/api/jobs/${secrets.pathValue}`
  const cases: { path: string; init: RequestInit; expected: Record<string, unknown> }[] = [
    {
      path: `/api/jobs/runs?limit=${secrets.query}`,
      init: {},
      expected: {
        method: 'GET',
        route: '/api/jobs/runs',
        status: 400,
        code: 'INVALID_OPS_REQUEST'
      }
    },
    {
      path: `${jobPath}/runs`,
      init: {
        method: 'POST',
        headers: json,
        body: JSON.stringify({ args: { token: secrets.bodyValue } })
      },
      expected: { method: 'POST', route: '/api/jobs/:name/runs', status: 202 }
    },
    {
      path: `${jobPath}/pause`,
      init: { method: 'POST', headers: json },
      expected: {
        method: 'POST',
        route: '/api/jobs/:name/pause',
        status: 404,
        code: 'JOB_NOT_FOUND'
      }
    },
    {
      path: '/api/jobs/',
      init: { method: 'HEAD' },
      expected: { method: 'HEAD', route: '/api/jobs', status: 200 }
    },
    {
      path: '/api/queues',
      init: {},
      expected: { method: 'GET', route: '/api/queues', status: 200 }
    },
    {
      path: `/accounts/${secrets.pathValue}?access_token=${secrets.query}`,
      init: {},
      expected: { method: 'GET', route: '<unmatched>', status: 404 }
    },
    {
      path: `${jobPath}/runs`,
      init: { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: secrets.bodyValue },
      expected: {
        method: 'POST',
        route: '<unmatched>',
        status: 415,
        code: 'UNSUPPORTED_MEDIA_TYPE'
      }
    }
  ]

  const correlationIds: string[] = []
  for (const { path, init } of cases) {
    const response = await request(path, {
      ...init,
      headers: { ...sensitiveHeaders, ...init.headers }
    })
    await response.arrayBuffer()
    assert.equal(response.headers.get('cache-control'), 'no-store', path)
    correlationIds.push(response.headers.get('x-correlation-id') ?? '')
  }
  await logs.waitFor(cases.length)

  assert.equal(logs.lines.length, cases.length)
  const output = logs.lines.join('\n')
  for (const value of Object.values(secrets)) {
    assert.equal(output.includes(value), false, value)
  }
  const entries = new Map(
    logs.lines.map((line) => {
      const entry = readEntry(line)

      return [entry.correlationId, entry.fields]
    })
  )
  for (const [index, { path, expected }] of cases.entries()) {
    assert.deepEqual(entries.get(correlationIds[index]!), { service: 'api-ops', ...expected }, path)
  }
  assert.equal(new Set(correlationIds).size, cases.length)
})

test('운영 app은 5xx 응답에만 오류 이름과 code를 담은 오류 chain을 남기고, Error가 아닌 값이 던져져도 500으로 답한다', {
  timeout: 5000
}, async (t) => {
  const databaseFailure = Object.assign(new Error(secrets.errorDetail), { code: '57P01' })
  const logs = collectAccessLogs()
  const request = await startOpsApp(t, {
    jobs: {
      ...statsOnlyJobs,
      readOverviews: async () => {
        throw databaseFailure
      },
      requestRun: async () => {
        throw secrets.errorDetail
      }
    },
    writeAccessLog: logs.sink
  })

  const responses = [
    await request('/api/jobs'),
    await request('/api/jobs/stats/runs', { method: 'POST', headers: json, body: '{}' }),
    await request('/api/jobs/missing/pause', { method: 'POST', headers: json })
  ]
  const bodies = await Promise.all(responses.map((response) => response.json()))
  await logs.waitFor(3)

  assert.deepEqual(
    responses.map(({ status }) => status),
    [500, 500, 404]
  )
  assert.deepEqual(bodies, [
    { error: { code: 'INTERNAL_SERVER_ERROR' } },
    { error: { code: 'INTERNAL_SERVER_ERROR' } },
    { error: { code: 'JOB_NOT_FOUND' } }
  ])
  assert.equal(logs.lines.join('\n').includes(secrets.errorDetail), false)
  const [thrownError, thrownValue, notFound] = logs.lines.map((line) => {
    const { code, errorChain } = readEntry(line).fields
    const chain = errorChain as { name: string; code?: string; frames?: string[] }[] | undefined

    return { code, chain }
  })
  assert.equal(thrownError!.code, 'INTERNAL_SERVER_ERROR')
  assert.deepEqual(
    thrownError!.chain!.map(({ name, code }) => ({ name, code })),
    [{ name: 'Error', code: '57P01' }]
  )
  assert.match(thrownError!.chain![0]!.frames![0]!, /ops-app\.test\.js:\d+:\d+\)?$/)
  assert.deepEqual(thrownValue, { code: 'INTERNAL_SERVER_ERROR', chain: [{ name: '<non-error>' }] })
  assert.deepEqual(notFound, { code: 'JOB_NOT_FOUND', chain: undefined })
})

test('운영 app은 응답 header를 보내기 전에 연결이 끊긴 요청을 status 없이 aborted로 남긴다', {
  timeout: 5000
}, async (t) => {
  const entered = gate()
  const blocked = gate()
  const logs = collectAccessLogs()
  const request = await startOpsApp(t, {
    jobs: {
      ...statsOnlyJobs,
      readOverviews: async () => {
        entered.release()
        await blocked.promise

        return []
      }
    },
    writeAccessLog: logs.sink
  })
  t.after(() => blocked.release())
  const disconnect = new AbortController()

  const pending = request('/api/jobs', { signal: disconnect.signal }).catch(() => undefined)
  await entered.promise
  disconnect.abort()
  await pending
  await logs.waitFor(1)

  assert.deepEqual(readEntry(logs.lines[0]!).fields, {
    service: 'api-ops',
    method: 'GET',
    route: '/api/jobs',
    aborted: true
  })
})

test('운영 app을 닫으면 진행 중인 요청을 마친 뒤에 DB 연결을 닫는다', {
  timeout: 5000
}, async () => {
  const events: string[] = []
  const entered = gate()
  const blocked = gate()
  const app = opsApp({
    jobs: {
      ...statsOnlyJobs,
      readOverviews: async () => {
        entered.release()
        await blocked.promise
        events.push('요청 처리 끝')

        return []
      }
    },
    close: async () => {
      events.push('DB 연결 닫음')
    }
  })
  await app.listen(0, '127.0.0.1')
  // 응답 뒤에 남은 keep-alive 연결이 닫히기를 기다리지 않도록 요청마다 새 연결을 쓴다.
  const request = get(`${await app.getUrl()}/api/jobs`, { agent: false })
  const responded = once(request, 'response')
  await entered.promise

  const closing = app.close()
  blocked.release()
  const [response] = await responded
  response.resume()
  await closing

  assert.equal(response.statusCode, 200)
  assert.deepEqual(events, ['요청 처리 끝', 'DB 연결 닫음'])
  assert.equal(app.getHttpServer().listening, false)
})

test('listen하지 않은 운영 app도 닫으면 DB 연결을 닫는다', async () => {
  let closeCount = 0
  const app = opsApp({
    close: async () => {
      closeCount += 1
    }
  })

  await app.close()

  assert.equal(closeCount, 1)
})

test('운영 app에는 공개 경로가 없다', async (t) => {
  const request = await startOpsApp(t, {})

  for (const path of ['/health', '/version', '/characters?characterName=fixture', '/today-grade']) {
    const response = await request(path)
    assert.equal(response.status, 404, path)
    assert.deepEqual(await response.json(), { statusCode: 404, message: 'Not Found' })
  }
})

test('잘못된 percent-encoding은 400으로 거절하지 않고, 디코딩하지 않은 값으로 route를 찾아 없는 job이나 없는 경로로 답한다', async (t) => {
  const readNames: string[] = []
  const request = await startOpsApp(t, {
    jobs: {
      ...statsOnlyJobs,
      setPaused: async (name) => {
        readNames.push(name)

        return 'not-found'
      }
    }
  })

  const job = await request('/api/jobs/%E0%A4%A/pause', { method: 'POST', headers: json })
  const unmatched = await request('/api/%E0%A4%A')

  assert.deepEqual([job.status, await job.json()], [404, { error: { code: 'JOB_NOT_FOUND' } }])
  assert.deepEqual(readNames, ['%E0%A4%A'])
  assert.deepEqual(
    [unmatched.status, await unmatched.json()],
    [404, { statusCode: 404, message: 'Not Found' }]
  )
})

const searchFilterPath = '/api/search-filters'
const searchFilterKey = { kind: 'oathOption', id: '16204', option: '용투 : 용제 강림' } as const

function patchSearchFilter(request: Awaited<ReturnType<typeof startOpsApp>>, body: unknown) {
  return request(searchFilterPath, { method: 'PATCH', headers: json, body: JSON.stringify(body) })
}

test('조건 검색 선택지 경로에서 숨겨진 후보와 공개 변경을 주고받는다', async (t) => {
  const choice = {
    ...searchFilterKey,
    name: '야망의 용투 서약',
    slotId: null,
    typeDetail: null,
    rarity: null,
    level: null,
    count: 5,
    shown: false
  }
  const request = await startOpsApp(t, {
    searchFilters: {
      read: async () => [choice],
      change: async (change) => {
        if (
          change.id !== searchFilterKey.id ||
          change.kind !== searchFilterKey.kind ||
          change.option !== searchFilterKey.option
        ) {
          return null
        }

        choice.shown = change.shown

        return change
      }
    }
  })
  const read = async () => (await request(searchFilterPath)).json()

  assert.deepEqual(await read(), { choices: [{ ...choice, shown: false }] })
  const shown = { ...searchFilterKey, shown: true }
  const response = await patchSearchFilter(request, shown)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), shown)
  assert.deepEqual(await read(), { choices: [{ ...choice, shown: true }] })

  const hidden = { ...searchFilterKey, shown: false }
  const hiddenResponse = await patchSearchFilter(request, hidden)
  assert.equal(hiddenResponse.status, 200)
  assert.deepEqual(await hiddenResponse.json(), hidden)
  assert.deepEqual(await read(), { choices: [{ ...choice, shown: false }] })
})

test('조건 검색 선택지 변경은 잘못된 본문을 저장소 호출 전에 거절한다', async (t) => {
  const unused = async () => assert.fail('저장소를 호출하면 안 된다')
  const request = await startOpsApp(t, {
    searchFilters: { read: unused, change: unused }
  })
  const valid = { ...searchFilterKey, shown: false }

  for (const invalid of [
    { ...valid, kind: 'unknown' },
    { ...valid, kind: 'oathSet' },
    { ...valid, kind: 'weapon' },
    { ...valid, option: null },
    { ...valid, option: ' ' },
    { ...valid, id: 16204 },
    { ...valid, id: '016204' },
    { ...valid, shown: 'true' },
    { ...valid, extra: true }
  ]) {
    const response = await patchSearchFilter(request, invalid)
    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), { error: { code: 'INVALID_OPS_REQUEST' } })
  }
})

test('조건 검색 선택지 변경은 저장소에 없는 키를 거절한다', async (t) => {
  const absent = { ...searchFilterKey, option: '용투 : 용제 강림 ', shown: true }
  const changes: unknown[] = []
  const request = await startOpsApp(t, {
    searchFilters: {
      read: async () => assert.fail('공개 설정을 조회하면 안 된다'),
      change: async (change) => {
        changes.push(change)

        return null
      }
    }
  })

  const response = await patchSearchFilter(request, absent)
  assert.equal(response.status, 400)
  assert.deepEqual(await response.json(), { error: { code: 'INVALID_OPS_REQUEST' } })
  assert.deepEqual(changes, [absent])
})

const sitePost = {
  kind: 'blog',
  slug: 'forest-band',
  title: '제목',
  summary: '설명',
  publishedAt: '2026-12-25T10:00:00.000Z',
  sortOrder: 0,
  analysisKey: 'forest-band',
  baselineDate: null,
  category: null,
  toolPath: null,
  bodyMarkdown: '## 분석'
} as const

test('본문은 공개 설정 없이 저장하고 같은 버전의 두 번째 변경과 삭제는 거절한다', async (t) => {
  const row = { ...sitePost, id: 7, shown: false, version: 1 }
  const update = t.mock.fn(async (revision: { id: number; version: number }, change: object) => {
    if (revision.version !== row.version || revision.id !== row.id) {
      return 'conflict' as const
    }

    Object.assign(row, change)
    row.version++

    return row
  })

  const request = await startOpsApp(t, {
    sitePosts: {
      list: async () => [row],
      read: async (id) => (id === 7 ? row : null),
      create: async (post) => ({ ...post, id: 7, version: 1, shown: false }),
      update,
      remove: async ({ version }) => version === row.version
    }
  })

  const base = '/api/site-posts'
  const write = (path: string, method: string, payload: unknown) => {
    const body = JSON.stringify(payload)

    return request(base + path, { method, headers: json, body })
  }

  const bodyMarkdown = '문'.repeat(18 * 1024)
  const large = { ...sitePost, bodyMarkdown }
  const created = await write('', 'POST', large)
  assert.equal(created.status, 201)
  assert.deepEqual(await created.json(), { ...large, id: 7, version: 1, shown: false })
  assert.equal((await request(base + '/8')).status, 404)
  const detail = await request(base + '/7')
  assert.deepEqual(await detail.json(), row)
  assert.equal((await write('/7', 'PUT', { ...large, version: 1 })).status, 200)
  assert.deepEqual(update.mock.calls[0].arguments, [{ id: 7, version: 1 }, large])
  assert.equal((await write('/7/visibility', 'PATCH', { shown: true, version: 1 })).status, 409)
  assert.equal(row.shown, false)
  assert.equal((await write('/7/visibility', 'PATCH', { shown: true, version: 2 })).status, 200)
  assert.deepEqual(update.mock.calls[2].arguments, [{ id: 7, version: 2 }, { shown: true }])
  assert.equal((await write('/7', 'PUT', { ...sitePost, version: 2 })).status, 409)
  assert.equal((await write('/7', 'DELETE', { version: 2 })).status, 409)
  assert.equal(row.shown, true)
  assert.equal((await write('/7', 'DELETE', { version: 3 })).status, 204)
})

test('허용하지 않은 글 필드와 주소, 96KiB를 넘는 요청을 저장 전에 거절한다', async (t) => {
  const unused = async () => assert.fail('유효하지 않은 글을 저장했습니다.')

  const request = await startOpsApp(t, {
    sitePosts: { read: unused, list: unused, update: unused, create: unused, remove: unused }
  })

  const send = (path: string, method: string, payload: unknown) => {
    const body = JSON.stringify(payload)

    return request('/api/site-posts' + path, { method, headers: json, body })
  }

  const longSummary = '가'.repeat(501)
  const oversizedBody = '가'.repeat(33 * 1024)
  const nearLimit = '가'.repeat(32 * 1024 - 1)
  const oversizedJson = JSON.stringify({ ...sitePost, bodyMarkdown: nearLimit })
  assert.ok(Buffer.byteLength(nearLimit) < 96 * 1024)
  assert.ok(Buffer.byteLength(oversizedJson) > 96 * 1024)
  const invalid = [
    { slug: '../other' },
    { title: ' ' },
    { summary: longSummary },
    { analysisKey: 'unregistered' },
    { shown: true },
    { bodyMarkdown: '[링크](JaVaScRiPt:alert(1))' },
    { bodyMarkdown: '[링크][x]\n\n[x]: data:text/html,bad' },
    { bodyMarkdown: '[링크](//other.test)' },
    { bodyMarkdown: oversizedBody },
    { bodyMarkdown: nearLimit },
    { kind: 'notice', category: 'tool', analysisKey: null, toolPath: 'https://other.test' },
    { kind: 'notice', category: 'stats', analysisKey: null, baselineDate: '2026-02-30' }
  ]

  for (const patch of invalid) {
    const body = { ...sitePost, ...patch }
    assert.equal((await send('', 'POST', body)).status, 400, Object.keys(patch).join(','))
    assert.equal((await send('/1', 'PUT', { ...body, version: 1 })).status, 400)
  }

  assert.equal(
    (await send('/1/visibility', 'PATCH', { shown: true, version: 1, title: '바뀐 제목' })).status,
    400
  )
  assert.equal((await send('/1/visibility', 'PATCH', { shown: true })).status, 400)
})

const statsPath = '/api/stats-settings'
const statsChange = {
  skillTopCount: 1000,
  setTopCount: 1,
  minFame: 0,
  minSample: 1000,
  skillChainTopCount: 20,
  lastPatchStartedAt: '2025-12-02T20:00:00.000Z',
  nightmareMergedRankingSize: 1,
  updatedAt: null
}

function patchStats(body: unknown): RequestInit {
  return { method: 'PATCH', headers: json, body: JSON.stringify(body) }
}

test('통계 설정은 처음에 기본값을 반환하고 저장한 설정과 수정 시각을 다시 읽는다', async (t) => {
  let stored: StatsSetting = { ...DEFAULT_STATS_SETTINGS, updatedAt: null }
  const updatedAt = new Date('2026-12-21T09:00:00.123Z')
  const request = await startOpsApp(t, {
    statsSettings: {
      read: async () => stored,
      update: async (setting) => {
        stored = { ...setting, updatedAt }

        return stored
      }
    }
  })

  const initial = await request(statsPath)
  assert.equal(initial.status, 200)
  assert.deepEqual(await initial.json(), {
    ...DEFAULT_STATS_SETTINGS,
    lastPatchStartedAt: '2026-12-02T20:00:00.000Z',
    updatedAt: null
  })

  const saved = await request(statsPath, patchStats(statsChange))
  const expected = { ...statsChange, updatedAt: updatedAt.toISOString() }
  assert.equal(saved.status, 200)
  assert.deepEqual(await saved.json(), expected)
  assert.deepEqual(stored.lastPatchStartedAt, new Date(statsChange.lastPatchStartedAt))
  assert.deepEqual(await (await request(statsPath)).json(), expected)
})

test('통계 설정은 범위와 항목 간 조건을 어기거나 시각이 잘못되면 저장 전에 400으로 거절한다', async (t) => {
  const update = t.mock.fn(async () => null)
  const request = await startOpsApp(t, {
    statsSettings: { read: async () => assert.fail(), update }
  })

  for (const invalid of [
    { skillTopCount: 0 },
    { skillTopCount: 1001 },
    { setTopCount: 0 },
    { setTopCount: 1001 },
    { minFame: -1 },
    { minFame: 0.1 },
    { minSample: 0 },
    { minSample: 1001 },
    { skillChainTopCount: 0 },
    { skillChainTopCount: 21 },
    { skillTopCount: 19, minSample: 19, skillChainTopCount: 20 },
    { nightmareMergedRankingSize: 0 },
    { nightmareMergedRankingSize: 101 },
    { lastPatchStartedAt: '2999-01-01T00:00:00Z' },
    { lastPatchStartedAt: '2026-02-30T00:00:00Z' },
    { lastPatchStartedAt: null },
    { updatedAt: 'invalid' },
    { updatedAt: undefined },
    { extra: 1 }
  ]) {
    const response = await request(statsPath, patchStats({ ...statsChange, ...invalid }))
    assert.equal(response.status, 400, JSON.stringify(invalid))
    assert.equal((await response.json()).error.code, 'INVALID_OPS_REQUEST')
  }
  assert.equal(update.mock.callCount(), 0)
})

test('통계 설정은 최초 저장 경쟁과 이전 수정 시각으로 저장할 때의 충돌을 409로 알린다', async (t) => {
  const versions: (Date | null)[] = []
  const request = await startOpsApp(t, {
    statsSettings: {
      read: async () => assert.fail(),
      update: async ({ updatedAt }) => {
        versions.push(updatedAt)

        return null
      }
    }
  })
  const stale = '2026-12-20T01:00:00.123Z'

  for (const updatedAt of [null, stale]) {
    const response = await request(statsPath, patchStats({ ...statsChange, updatedAt }))
    assert.equal(response.status, 409)
    assert.equal((await response.json()).error.code, 'STATS_SETTING_CONFLICT')
  }
  assert.deepEqual(versions, [null, new Date(stale)])
})

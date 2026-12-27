import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import {
  applyMigrations,
  createDatabaseClient,
  type Notification,
  type NotificationResult,
  recordNewsLinks,
  saveMaintenanceWindow
} from '@dfragon/database'
import { createNotificationJob, NotificationService } from '../src/application/maintenance/index.js'
import type { NotificationRepository } from '../src/application/maintenance/repository.js'
import { DatabaseNotificationRepository } from '../src/infrastructure/database/index.js'
import { createDiscordSender } from '../src/infrastructure/notices/index.js'

const now = new Date('2026-12-24T10:00:00+09:00')
const item: Notification = {
  kind: 'maintenance',
  targetKey: '1:a',
  content: '점검 @everyone',
  attemptCount: 0
}

async function mockSender(t: test.TestContext, request: typeof fetch) {
  const directory = await mkdtemp(join(tmpdir(), 'notifications-'))
  t.after(() => rm(directory, { recursive: true }))
  const file = join(directory, 'webhook')
  await writeFile(file, 'https://discord.com/api/webhooks/123/synthetic?wait=false\n')
  const sender = createDiscordSender(file, request)
  assert.ok(sender)

  return sender
}

function store(ready = [item]) {
  const claims: Notification[][] = []
  const results: NotificationResult[] = []
  const repository: NotificationRepository = {
    read: async () => ({ ready, pending: ready.length, ambiguous: 0, failed: 0, limited: false }),
    claim: async (items) => {
      claims.push(items)
    },
    finish: async (_, result) => {
      results.push(result)
    }
  }

  return { claims, results, repository }
}

test('Secret이 없거나 수동으로 실행하면 알림을 보내거나 발송 이력을 변경하지 않는다', async (t) => {
  const { repository, claims, results } = store()
  const request = t.mock.fn(async () => Response.json({ id: '123' }))
  for (const path of [undefined, '', '  ']) {
    const disabled = new NotificationService(repository, createDiscordSender(path, request))
    assert.equal((await disabled.deliver(false)).enabled, false)
    assert.partialDeepStrictEqual(await disabled.deliver(true), {
      preview: item.content,
      dryRun: true
    })
  }

  const send = await mockSender(t, request)
  const job = createNotificationJob(new NotificationService(repository, send))
  const summary = await job.run({ dryRun: false }, { trigger: 'manual', reportProgress: () => {} })
  assert.equal(summary?.preview, item.content)
  assert.equal(job.neopleApi, null)
  assert.equal(request.mock.callCount(), 0)
  assert.deepEqual(claims, [])
  assert.deepEqual(results, [])
})

test('긴 미리보기의 끝에 이모지가 걸려도 DB에 저장할 수 있는 문자열을 남긴다', async () => {
  const { repository } = store([{ ...item, content: '가'.repeat(1999) + '🎁본문' }])
  const service = new NotificationService(repository, undefined)
  const summary = await service.deliver(true)

  assert.ok('preview' in summary && typeof summary.preview === 'string')
  assert.equal(summary.preview, '가'.repeat(1999) + '🎁')
})

test('Discord가 확인한 메시지 ID를 저장하고 wait와 멘션 차단을 요청한다', async (t) => {
  const { repository, claims, results } = store()
  const calls: Request[] = []
  const send = await mockSender(t, async (url, init) => {
    calls.push(new Request(url, init))

    return Response.json({ id: '123' })
  })
  const service = new NotificationService(repository, send, () => now)
  const job = createNotificationJob(service)
  const summary = await job.run({}, { trigger: 'schedule', reportProgress: () => {} })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].method, 'POST')
  assert.equal(calls[0].redirect, 'error')
  assert.equal(new URL(calls[0].url).searchParams.get('wait'), 'true')
  assert.deepEqual(await calls[0].json(), {
    content: item.content,
    allowed_mentions: { parse: [] }
  })
  assert.deepEqual(claims, [[item]])
  assert.equal(summary?.sent, 1)
  assert.deepEqual(results, [{ status: 'sent', messageId: '123', sentAt: now }])
})

for (const status of [401, 403, 404, 429, 503]) {
  test(`Discord HTTP ${status} 응답에 맞게 중단하거나 재시도 시각을 기록한다`, async (t) => {
    const next = { ...item, targetKey: '2:b', attemptCount: 3 }
    const { repository, results } = store([item, next])
    let calls = 0
    const send = await mockSender(t, async () => {
      calls++

      return new Response(null, { status, headers: { 'Retry-After': '91.5' } })
    })
    const service = new NotificationService(repository, send, () => now)
    const summary = await service.deliver(false)
    if (status === 503) {
      assert.deepEqual(results, [
        { status: 'retry', nextRetryAt: new Date(now.getTime() + 60_000) },
        { status: 'failed' }
      ])
    } else if (status === 429) {
      assert.equal(summary.limited, true)
      assert.deepEqual(results, [
        { status: 'rate_limited', nextRetryAt: new Date(now.getTime() + 91_500) }
      ])
    } else {
      assert.equal(summary.unauthorized, true)
      await service.deliver(false)
      assert.equal(calls, 1)
      assert.deepEqual(results, [{ status: 'failed' }])
    }
  })
}

test('timeout과 ID 없는 성공 응답은 결과 불명으로 기록한다', async (t) => {
  for (const request of [
    async () => {
      throw new DOMException('timeout', 'TimeoutError')
    },
    async () => Response.json({})
  ]) {
    const { repository, results } = store()
    const send = await mockSender(t, request)
    const service = new NotificationService(repository, send)
    await service.deliver(false)
    assert.deepEqual(results, [{ status: 'ambiguous' }])
  }
})

const port = process.env.DFRAGON_TEST_MAINTENANCE_PORT

test('점검 변경별로 한 번씩 보내고 링크는 함께 보내며 재시작 뒤에도 제한 시각과 발송 중단을 보존한다', {
  skip: port === undefined
}, async (t) => {
  const database = `notifications_${process.pid}`
  const configuration = {
    host: '127.0.0.1',
    port: Number(port),
    username: 'maintenance_test',
    password: 'synthetic'
  }
  const admin = createDatabaseClient({ ...configuration, database: 'maintenance_test' })
  const client = createDatabaseClient({ ...configuration, database })
  await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`)
  t.after(async () => {
    await client.$disconnect()
    await admin.$executeRawUnsafe(`DROP DATABASE "${database}"`)
    await admin.$disconnect()
  })
  const environment = { ...process.env }
  try {
    Object.assign(process.env, {
      DB_HOST: configuration.host,
      DB_PORT: port,
      DB_NAME: database,
      DB_USERNAME: configuration.username,
      DB_PASSWORD: configuration.password
    })
    await applyMigrations()
  } finally {
    process.env = environment
  }

  const repository = new DatabaseNotificationRepository(client)
  const messages: string[] = []
  const send = await mockSender(t, async (url, init) => {
    const { content } = await new Request(url, init).json()
    messages.push(content)

    return Response.json({ id: String(messages.length) })
  })
  const service = new NotificationService(repository, send, () => now)
  for (const [hash, start, end] of [
    ['new', 4, 11],
    ['extended', 4, 12],
    ['moved', 5, 12],
    ['early', 5, 10]
  ] as const) {
    const notice = {
      noticeId: '31',
      noticeUrl: 'https://df.nexon.com/community/news/notice/31',
      title: '정기점검',
      kind: 'regular',
      scope: 'all',
      parseStatus: 'parsed',
      sourceHash: hash,
      checkedAt: now,
      publishedAt: null,
      startsAt: new Date(`2026-12-24T0${start}:00:00+09:00`),
      endsAt: new Date(`2026-12-24T${end}:00:00+09:00`)
    } as const
    await saveMaintenanceWindow(client, notice)
    assert.equal((await service.deliver(false)).sent, 1)
    await saveMaintenanceWindow(client, notice)
    assert.equal((await service.deliver(false)).sent, 0)
  }
  assert.equal(messages.length, 4)
  const shop = {
    source: 'seriashop',
    normalizedUrl: 'https://df.nexon.com/community/news/seriashop/2',
    title: '상품'
  } as const
  const event = {
    source: 'event',
    normalizedUrl: 'https://df.nexon.com/pg/new',
    title: '행사'
  } as const
  await recordNewsLinks(
    client,
    [{ ...shop, normalizedUrl: 'https://df.nexon.com/community/news/seriashop/1' }],
    now,
    null
  )
  assert.equal((await service.deliver(false)).pending, 0)
  await recordNewsLinks(client, [shop, event], now, '31')
  const limited = await mockSender(
    t,
    async () => new Response(null, { status: 429, headers: { 'Retry-After': '90' } })
  )
  await new NotificationService(repository, limited, () => now).deliver(false)
  assert.equal((await service.deliver(false)).limited, true)
  const due = new Date(now.getTime() + 90_000)
  const restarted = new NotificationService(repository, send, () => due)
  assert.equal((await restarted.deliver(false)).sent, 2)
  await recordNewsLinks(client, [shop, event], due, '31')
  assert.equal((await restarted.deliver(false)).sent, 0)
  assert.equal(messages.length, 5)
  assert.ok(messages[4].includes(shop.normalizedUrl))
  assert.ok(messages[4].includes(event.normalizedUrl))
  assert.deepEqual(
    await client.$queryRaw`
    SELECT DISTINCT status, attempt_count, discord_message_id FROM dnf_notifications WHERE kind = 'news_link'`,
    [{ status: 'sent', attempt_count: 2, discord_message_id: '5' }]
  )

  await recordNewsLinks(
    client,
    [{ ...event, normalizedUrl: 'https://df.nexon.com/pg/next' }],
    due,
    '31'
  )
  const interrupted = new NotificationService(
    {
      read: (at) => repository.read(at),
      claim: (items, at) => repository.claim(items, at),
      finish: async () => {
        throw new Error('DB unavailable')
      }
    },
    send,
    () => due
  )
  await assert.rejects(interrupted.deliver(false), { message: 'DB unavailable' })
  assert.equal((await restarted.deliver(false)).ambiguous, 1)
  assert.equal(messages.length, 6)
})

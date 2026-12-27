import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createDatabaseClient,
  applyMigrations,
  saveMaintenanceWindow,
  readNewsState,
  recordNewsLinks,
  confirmNewsWindow
} from '../dist/index.js'

const port = process.env.DFRAGON_TEST_MAINTENANCE_PORT

test('최초 목록은 기준으로만 남기고 다시 등장한 URL은 갱신하며 처음 본 URL에만 공지를 연결한다', {
  skip: port === undefined
}, async (t) => {
  const databasePort = Number(port)
  const configuration = {
    host: '127.0.0.1',
    port: databasePort,
    username: 'maintenance_test',
    password: 'synthetic'
  }
  const database = `news_${process.pid}`
  const admin = createDatabaseClient({ ...configuration, database: 'maintenance_test' })
  const client = createDatabaseClient({ ...configuration, database })

  await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`)
  t.after(async () => {
    await client.$disconnect()
    await admin.$executeRawUnsafe(`DROP DATABASE "${database}"`)
    await admin.$disconnect()
  })

  const environment = { ...process.env }
  Object.assign(process.env, {
    DB_HOST: configuration.host,
    DB_PORT: port,
    DB_NAME: database,
    DB_USERNAME: configuration.username,
    DB_PASSWORD: configuration.password
  })

  try {
    await applyMigrations()
  } finally {
    process.env = environment
  }

  const first = new Date('2026-12-23T10:00:00+09:00')
  const startsAt = new Date('2026-12-24T04:30:00+09:00')
  const endsAt = new Date('2026-12-24T10:00:00+09:00')
  const seenAt = new Date('2026-12-24T10:15:00+09:00')
  const shop = {
    normalizedUrl: 'https://df.nexon.com/community/news/seriashop/1',
    source: 'seriashop',
    title: '상품'
  }
  const event = { normalizedUrl: 'https://df.nexon.com/pg/a', source: 'event', title: '행사' }
  const added = { ...event, normalizedUrl: 'https://df.nexon.com/pg/b' }
  const notice = {
    noticeId: '123',
    noticeUrl: 'https://df.nexon.com/community/news/notice/123',
    title: '정기점검 안내',
    kind: 'regular',
    scope: 'all',
    startsAt,
    endsAt,
    parseStatus: 'parsed',
    sourceHash: 'original',
    publishedAt: first,
    checkedAt: first
  }
  await saveMaintenanceWindow(client, notice)
  await saveMaintenanceWindow(client, { ...notice, scope: 'partial', noticeId: '456' })
  await client.$executeRaw`
    INSERT INTO job_runs (job_name, trigger, status, args, started_at)
    VALUES ('dnf-maintenance-notices', 'schedule', 'running', '{}', ${first})`
  const loading = await readNewsState(client, first, 60)
  assert.equal(loading.noticeStartedAt, null)
  await client.$executeRaw`
    UPDATE job_runs SET status = 'succeeded', finished_at = now() WHERE job_name = 'dnf-maintenance-notices'`
  const ready = await readNewsState(client, first, 60)
  assert.deepEqual(ready.noticeStartedAt, first)
  assert.deepEqual(ready.nextStart, startsAt)
  assert.deepEqual(await recordNewsLinks(client, [shop, event], first, '123'), [])
  assert.deepEqual((await readNewsState(client, first, 60)).windows, [])
  await confirmNewsWindow(client, '123', endsAt, endsAt)
  await client.$executeRaw`
    INSERT INTO job_runs (job_name, trigger, status, args, started_at)
    VALUES ('dnf-maintenance-notices', 'catchup', 'running', '{}', ${endsAt})`
  const catchingUp = await readNewsState(client, endsAt, 60)
  assert.equal(catchingUp.noticeStartedAt, null)
  await client.$executeRaw`
    UPDATE job_runs SET status = 'failed', finished_at = now() WHERE trigger = 'catchup'`
  const failed = await readNewsState(client, endsAt, 60)
  assert.equal(failed.noticeStartedAt, null)
  await client.$executeRaw`
    INSERT INTO job_runs (job_name, trigger, status, args, started_at, finished_at)
    VALUES ('dnf-maintenance-notices', 'schedule', 'succeeded', '{}', ${endsAt}, ${endsAt})`
  const pending = await readNewsState(client, endsAt, 60)
  assert.deepEqual(pending.noticeStartedAt, endsAt)
  assert.deepEqual(
    pending.windows.map((row) => [row.noticeId, row.confirmedAt]),
    [['123', null]]
  )
  await saveMaintenanceWindow(client, { ...notice, checkedAt: endsAt })
  await confirmNewsWindow(client, '123', endsAt, endsAt)
  await confirmNewsWindow(client, '123', endsAt, seenAt)
  assert.deepEqual(await recordNewsLinks(client, [shop, added], endsAt, '123'), [
    added.normalizedUrl
  ])
  assert.deepEqual(
    await recordNewsLinks(client, [shop, { ...event, title: '행사 수정' }, added], seenAt, '123'),
    []
  )
  assert.deepEqual(
    await client.$queryRaw`SELECT target_key, content FROM dnf_notifications WHERE kind = 'news_link'`,
    [{ target_key: added.normalizedUrl, content: `[이벤트] 행사\n${added.normalizedUrl}` }]
  )
  const incomplete = /저장할 링크/
  await assert.rejects(recordNewsLinks(client, [], seenAt, '123'), incomplete)
  const state = await readNewsState(client, seenAt, 60)
  const completed = await readNewsState(client, seenAt, 15)
  assert.deepEqual(completed.windows, [])
  assert.deepEqual(state.lastSeenAt, seenAt)
  assert.deepEqual(
    state.windows.map((row) => row.confirmedAt),
    [endsAt]
  )
  assert.deepEqual(
    await client.$queryRaw`
    SELECT normalized_url, title, first_seen_at, last_seen_at, first_notice_id
    FROM dnf_news_links ORDER BY normalized_url`,
    [
      {
        normalized_url: shop.normalizedUrl,
        title: shop.title,
        first_seen_at: first,
        last_seen_at: seenAt,
        first_notice_id: null
      },
      {
        normalized_url: event.normalizedUrl,
        title: '행사 수정',
        first_seen_at: first,
        last_seen_at: seenAt,
        first_notice_id: null
      },
      {
        normalized_url: added.normalizedUrl,
        title: added.title,
        first_seen_at: endsAt,
        last_seen_at: seenAt,
        first_notice_id: '123'
      }
    ]
  )
})

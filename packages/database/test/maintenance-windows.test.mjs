import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import {
  applyMigrations,
  createDatabaseClient,
  readNeopleMaintenance,
  saveMaintenanceWindow,
  withdrawMaintenanceWindow
} from '../dist/index.js'

const port = process.env.DFRAGON_TEST_MAINTENANCE_PORT
const scheduleConstraint = /23514/

test('점검 일정 migration 뒤 같은 공지의 정상 수정만 반영하고 파싱 실패와 늦게 도착한 과거 일정을 무시한다', {
  skip: port === undefined
}, async (t) => {
  const database = `maintenance_${process.pid}`
  const databasePort = Number(port)
  const configuration = {
    host: '127.0.0.1',
    port: databasePort,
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

  const publishedAt = new Date('2026-12-22T16:30:00+09:00')
  const notice = {
    noticeId: '123',
    noticeUrl: 'https://df.nexon.com/community/news/notice/123',
    title: '정기점검 안내',
    kind: 'regular',
    publishedAt
  }

  const firstCheck = new Date('2026-12-22T17:00:00+09:00')
  const unknown = {
    ...notice,
    scope: 'unknown',
    startsAt: null,
    endsAt: null,
    parseStatus: 'unparsed',
    sourceHash: 'unknown',
    checkedAt: firstCheck
  }

  const startsAt = new Date('2026-12-24T04:30:00+09:00')
  const endsAt = new Date('2026-12-24T10:00:00+09:00')
  const originalCheck = new Date('2026-12-22T17:10:00+09:00')
  const original = {
    ...notice,
    scope: 'all',
    startsAt,
    endsAt,
    parseStatus: 'parsed',
    sourceHash: 'original',
    checkedAt: originalCheck
  }

  const extendedEnd = new Date('2026-12-24T11:00:00+09:00')
  const extendedCheck = new Date('2026-12-24T09:50:00+09:00')
  const extended = {
    ...original,
    endsAt: extendedEnd,
    sourceHash: 'extended',
    checkedAt: extendedCheck
  }

  const windows = client.dnfMaintenanceWindow

  for (const value of [unknown, original, extended]) {
    await saveMaintenanceWindow(client, value)
    assert.deepEqual(await windows.findMany(), [
      { ...value, updatedAt: value.checkedAt, newsConfirmedAt: null, targetText: null }
    ])
  }

  const checkedAt = new Date('2026-12-24T10:00:00+09:00')

  await saveMaintenanceWindow(client, { ...extended, checkedAt })
  await saveMaintenanceWindow(client, original)

  const failedCheck = new Date('2026-12-24T10:10:00+09:00')
  await saveMaintenanceWindow(client, { ...unknown, checkedAt: failedCheck })

  assert.deepEqual(await windows.findMany(), [
    {
      ...extended,
      checkedAt,
      updatedAt: extended.checkedAt,
      newsConfirmedAt: null,
      targetText: null
    }
  ])
  await withdrawMaintenanceWindow(client, '123', originalCheck)
  await withdrawMaintenanceWindow(client, '456', failedCheck)
  assert.deepEqual(await windows.findMany(), [
    {
      ...extended,
      checkedAt,
      updatedAt: extended.checkedAt,
      newsConfirmedAt: null,
      targetText: null
    }
  ])
  await assert.rejects(
    windows.update({ where: { noticeId: '123' }, data: { endsAt: null } }),
    scheduleConstraint
  )

  const moved = {
    ...extended,
    sourceHash: 'moved',
    checkedAt: failedCheck,
    startsAt: new Date('2026-12-24T05:00:00+09:00')
  }
  const early = { ...moved, sourceHash: 'early', endsAt: failedCheck }
  for (const change of [
    moved,
    early,
    early,
    { ...early, title: '제목 수정', sourceHash: 'title' }
  ]) {
    await saveMaintenanceWindow(client, change)
  }
  await saveMaintenanceWindow(client, { ...early, noticeId: 'past' })
  await withdrawMaintenanceWindow(client, 'past', failedCheck)
  const notifications = await client.$queryRaw`
    SELECT target_key, content FROM dnf_notifications WHERE kind = 'maintenance' ORDER BY revision`
  assert.deepEqual(
    notifications.map((row) => row.target_key),
    ['123:original:1', '123:extended:2', '123:moved:3', '123:early:4']
  )
  assert.ok(notifications[3].content.includes('2026-12-24 05:00 ~ 2026-12-24 10:10 KST'))
  assert.ok(notifications[0].content.includes(notice.noticeUrl))
  assert.ok(notifications[0].content.startsWith('[새 점검]'))

  await withdrawMaintenanceWindow(client, '123', failedCheck)
  assert.deepEqual(await windows.findMany(), [])
})

for (const failed of ['일정', '긴급점검']) {
  test(`${failed} 조회가 실패해도 나머지 점검 상태 조회가 끝난 뒤 오류를 전달한다`, async () => {
    const pending = Promise.withResolvers()
    const error = new Error('DB unavailable')
    const read = async (name) => {
      if (name === failed) {
        throw error
      }

      await pending.promise
    }

    const client = {
      $queryRaw: () => read('일정'),
      workerEvent: { findFirst: () => read('긴급점검') }
    }

    let finished = false
    const reading = readNeopleMaintenance(client, new Date()).finally(() => {
      finished = true
    })

    const rejected = assert.rejects(reading, error)
    await setImmediate()
    assert.equal(finished, false)

    pending.resolve()
    await rejected
  })
}

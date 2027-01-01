import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  createDatabaseClient,
  readGoldExchangeRate,
  reserveGoldExchangeRate,
  saveGoldExchangeRate
} from '../dist/index.js'

const port = process.env.DFRAGON_TEST_TIMELINE_PORT
const migration = new URL(
  '../prisma/migrations/20270101133000_add_gold_exchange_rates/migration.sql',
  import.meta.url
)

function connect(database) {
  return createDatabaseClient({
    host: '127.0.0.1',
    port: Number(port),
    database,
    username: 'timeline_test',
    password: 'synthetic'
  })
}

async function createRateTable(t) {
  const database = 'gold_rates_' + randomBytes(4).toString('hex')
  const admin = connect('timeline_test')
  await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`)
  const client = connect(database)
  t.after(async () => {
    await client.$disconnect()
    await admin.$executeRawUnsafe(`DROP DATABASE "${database}"`)
    await admin.$disconnect()
  })

  await client.$executeRawUnsafe(await readFile(migration, 'utf8'))

  return client
}

test('골드 환산 시세는 같은 시각에 한 번만 등록하고 집계 결과를 함께 기록한다', {
  skip: port === undefined
}, async (t) => {
  const client = await createRateTable(t)
  const scheduledAt = new Date('2027-01-01T03:00:00Z')
  const reservation = { slug: 'example', scheduledAt }
  const reserve = () => client.goldExchangeRate.create({ data: reservation })
  await reserve()
  await assert.rejects(reserve, { code: 'P2002' })

  const complete = { wonPerMillionGold: 600, sampleCount: 5, checkedAt: scheduledAt }
  const save = (data) => client.goldExchangeRate.updateMany({ where: reservation, data })
  const constraint = /gold_exchange_rates_result_check/
  await assert.rejects(save({ ...complete, checkedAt: null }), constraint)
  await assert.rejects(save({ ...complete, sampleCount: 4 }), constraint)
  await assert.rejects(save({ ...complete, wonPerMillionGold: 0 }), constraint)
  assert.equal((await save(complete)).count, 1)
})

test('같은 회차를 한 번만 선점하고 판매 기간의 마지막 성공 시세를 보존한다', {
  skip: port === undefined
}, async (t) => {
  const client = await createRateTable(t)
  const slug = '2027-awakening'
  const startsAt = new Date('2026-12-31T15:00:00Z')
  const endsAt = new Date('2027-01-27T21:00:00Z')
  const first = startsAt
  const later = new Date('2027-01-24T21:00:00Z')
  const failed = new Date('2027-01-25T03:00:00Z')
  const reserve = (scheduledAt) => reserveGoldExchangeRate(client, slug, scheduledAt, 'schedule')
  const save = (scheduledAt, rate) => saveGoldExchangeRate(client, slug, scheduledAt, rate)
  const read = () => readGoldExchangeRate(client, slug, startsAt, endsAt)

  assert.equal(await read(), null)
  const reservations = await Promise.all([reserve(first), reserve(first)])
  assert.deepEqual(reservations.toSorted(), [false, true])
  assert.equal(await reserve(later), true)
  assert.equal(await reserve(failed), true)
  assert.equal(await read(), null)
  const earliest = { wonPerMillionGold: 580, sampleCount: 5, checkedAt: '2026-12-31T15:00:02.000Z' }
  assert.equal(await save(first, earliest), 1)
  assert.deepEqual(await read(), earliest)
  const latest = { wonPerMillionGold: 600, sampleCount: 7, checkedAt: '2027-01-24T21:00:04.000Z' }
  assert.equal(await save(later, latest), 1)
  assert.equal(await save(later, { ...latest, wonPerMillionGold: 650 }), 0)
  assert.equal(await reserve(endsAt), true)
  assert.equal(await save(endsAt, { ...latest, checkedAt: endsAt.toISOString() }), 1)
  assert.deepEqual(await read(), latest)
  assert.equal(await readGoldExchangeRate(client, 'other', startsAt, endsAt), null)
})

test('수동 조회는 최초 한 번만 허용하고 실패해도 다음 정기 조회까지 기다린다', {
  skip: port === undefined
}, async (t) => {
  const client = await createRateTable(t)
  const first = new Date('2027-01-01T03:00:00Z')
  const next = new Date('2027-01-01T09:00:00Z')
  const reserve = (at, trigger) => reserveGoldExchangeRate(client, 'example', at, trigger)
  const attempts = await Promise.all([reserve(first, 'manual'), reserve(first, 'manual')])
  assert.deepEqual(attempts.toSorted(), [false, true])
  assert.equal(await reserve(first, 'schedule'), false)
  assert.equal(await reserve(next, 'manual'), false)
  assert.equal(await reserve(next, 'schedule'), true)
})

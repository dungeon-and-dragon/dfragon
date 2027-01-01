import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabaseClient } from '../dist/index.js'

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

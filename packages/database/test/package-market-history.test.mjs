import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  createDatabaseClient,
  readPackageQuoteHistory,
  readPackageQuotes,
  savePackageQuotes,
  savePackageQuotesWithHistory
} from '../dist/index.js'

const port = process.env.DFRAGON_TEST_TIMELINE_PORT
const quotesMigration = new URL(
  '../prisma/migrations/20270101132000_package_market_quotes/migration.sql',
  import.meta.url
)
const historyMigration = new URL(
  '../prisma/migrations/20270102090000_package_market_quote_history/migration.sql',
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

async function applySql(client, fileUrl) {
  const sql = await readFile(fileUrl, 'utf8')

  for (const statement of sql
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part && part !== 'BEGIN' && part !== 'COMMIT')) {
    await client.$executeRawUnsafe(statement)
  }
}

test('정시 이력 저장은 최신 스냅샷과 이력을 함께 갱신하고 매물 없음과 결측을 구분한다', {
  skip: port === undefined
}, async (t) => {
  const database = `package_market_history_${randomBytes(4).toString('hex')}`
  const admin = connect('timeline_test')
  await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`)
  const client = connect(database)

  t.after(async () => {
    await client.$disconnect()
    await admin.$executeRawUnsafe(`DROP DATABASE "${database}"`)
    await admin.$disconnect()
  })

  await client.$executeRawUnsafe(`
    CREATE TYPE "SitePostKind" AS ENUM ('blog', 'notice');
    CREATE TABLE "site_posts" (
      "kind" "SitePostKind" NOT NULL,
      "slug" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "summary" TEXT NOT NULL,
      "published_at" TIMESTAMPTZ(3) NOT NULL,
      "analysis_key" TEXT,
      "body_markdown" TEXT NOT NULL,
      PRIMARY KEY ("kind", "slug")
    );
  `)
  await applySql(client, quotesMigration)
  await applySql(client, historyMigration)

  const slug = '2027-awakening'
  const revision = '2027-01-01.1'
  const slot1 = new Date('2027-01-01T00:00:00.000Z')
  const slot2 = new Date('2027-01-01T01:00:00.000Z')

  const firstRun = [
    {
      marketId: 'awakening-bundle',
      kind: 'listing',
      gold: 30_000_000,
      checkedAt: '2027-01-01T00:00:05.000Z'
    },
    {
      marketId: 'awakening-bundle',
      kind: 'sales',
      gold: null,
      checkedAt: '2027-01-01T00:00:05.000Z'
    }
  ]

  assert.equal(await savePackageQuotesWithHistory(client, slug, revision, slot1, firstRun), 2)

  // 같은 슬롯에서 더 이른 checkedAt 재시도는 무시하고 더 늦은 정상 응답만 반영한다.
  assert.equal(
    await savePackageQuotesWithHistory(client, slug, revision, slot1, [
      { ...firstRun[0], gold: 29_000_000, checkedAt: '2027-01-01T00:00:02.000Z' }
    ]),
    0
  )
  assert.equal(
    await savePackageQuotesWithHistory(client, slug, revision, slot1, [
      { ...firstRun[0], gold: 31_000_000, checkedAt: '2027-01-01T00:00:10.000Z' }
    ]),
    1
  )

  // 다음 슬롯에서는 listing만 성공하고 sales는 실패(미포함)한 경우 행 없음으로 구분된다.
  assert.equal(
    await savePackageQuotesWithHistory(client, slug, revision, slot2, [
      {
        marketId: 'awakening-bundle',
        kind: 'listing',
        gold: 32_000_000,
        checkedAt: '2027-01-01T01:00:04.000Z'
      }
    ]),
    1
  )

  // 수동 저장 경로는 최신 테이블만 갱신하고 이력 테이블을 건드리지 않는다.
  assert.equal(
    await savePackageQuotes(client, slug, revision, [
      {
        marketId: 'awakening-bundle',
        kind: 'listing',
        gold: 33_000_000,
        checkedAt: '2027-01-01T01:15:00.000Z'
      }
    ]),
    1
  )

  const latest = await readPackageQuotes(client, slug, revision)
  assert.deepEqual(
    latest.toSorted((a, b) => a.kind.localeCompare(b.kind)),
    [
      {
        marketId: 'awakening-bundle',
        kind: 'listing',
        gold: 33_000_000,
        checkedAt: '2027-01-01T01:15:00.000Z'
      },
      {
        marketId: 'awakening-bundle',
        kind: 'sales',
        gold: null,
        checkedAt: '2027-01-01T00:00:05.000Z'
      }
    ]
  )

  const allHistory = await readPackageQuoteHistory(client, slug, revision)
  assert.deepEqual(allHistory, [
    {
      marketId: 'awakening-bundle',
      kind: 'listing',
      gold: 31_000_000,
      scheduledAt: '2027-01-01T00:00:00.000Z',
      checkedAt: '2027-01-01T00:00:10.000Z'
    },
    {
      marketId: 'awakening-bundle',
      kind: 'sales',
      gold: null,
      scheduledAt: '2027-01-01T00:00:00.000Z',
      checkedAt: '2027-01-01T00:00:05.000Z'
    },
    {
      marketId: 'awakening-bundle',
      kind: 'listing',
      gold: 32_000_000,
      scheduledAt: '2027-01-01T01:00:00.000Z',
      checkedAt: '2027-01-01T01:00:04.000Z'
    }
  ])

  const windowHistory = await readPackageQuoteHistory(client, slug, revision, {
    from: slot1,
    to: slot2
  })
  assert.equal(windowHistory.length, 2)
  assert.ok(windowHistory.every((entry) => entry.scheduledAt === '2027-01-01T00:00:00.000Z'))
})

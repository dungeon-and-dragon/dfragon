import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabaseClient } from '../dist/index.js'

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

test('패키지 시세 이력 migration은 기존 시세 테이블을 보존하고 제약, 인덱스, 롤백을 보장한다', {
  skip: port === undefined
}, async (t) => {
  const database = `package_history_${randomBytes(4).toString('hex')}`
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

  const scheduledAt = new Date('2027-01-01T00:00:00.000Z')
  const checkedAt = new Date('2027-01-01T00:00:05.000Z')
  await client.packageMarketQuote.create({
    data: {
      slug: '2027-awakening',
      revision: '2027-01-01.1',
      marketId: 'awakening-bundle',
      kind: 'listing',
      gold: 30_000_000,
      checkedAt
    }
  })

  await applySql(client, historyMigration)

  const existing = await client.packageMarketQuote.findMany()
  assert.equal(existing.length, 1)
  assert.equal(existing[0].gold, 30_000_000)

  const base = {
    slug: '2027-awakening',
    revision: '2027-01-01.1',
    marketId: 'awakening-bundle',
    kind: 'listing',
    scheduledAt,
    gold: 30_000_000,
    checkedAt
  }

  await client.packageMarketQuoteHistory.create({ data: base })
  await assert.rejects(client.packageMarketQuoteHistory.create({ data: base }), { code: 'P2002' })

  await client.packageMarketQuoteHistory.create({
    data: { ...base, kind: 'sales', gold: null }
  })

  await assert.rejects(
    client.packageMarketQuoteHistory.create({
      data: { ...base, kind: 'unknown' }
    }),
    /package_market_quote_history_kind_check/
  )

  await assert.rejects(
    client.packageMarketQuoteHistory.create({
      data: { ...base, marketId: 'awakening-aura', gold: 0 }
    }),
    /package_market_quote_history_gold_check/
  )

  await assert.rejects(
    client.packageMarketQuoteHistory.create({
      data: {
        ...base,
        marketId: 'awakening-title',
        checkedAt: new Date('2026-12-31T23:59:59.000Z')
      }
    }),
    /package_market_quote_history_check/
  )

  const indexes = await client.$queryRaw`
    SELECT indexname FROM pg_indexes
    WHERE tablename = 'package_market_quote_history'
      AND indexname = 'package_market_quote_history_slug_revision_scheduled_at_idx'
  `
  assert.equal(indexes.length, 1)

  await client.$executeRawUnsafe('DROP TABLE "package_market_quote_history"')
  const afterRollback = await client.packageMarketQuote.findMany()
  assert.equal(afterRollback.length, 1)
  assert.equal(afterRollback[0].gold, 30_000_000)
})

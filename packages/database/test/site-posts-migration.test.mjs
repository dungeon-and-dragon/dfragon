import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabaseClient, readPackageQuotes, savePackageQuotes } from '../dist/index.js'

const port = process.env.DFRAGON_TEST_TIMELINE_PORT
const migrations = new URL('../prisma/migrations/', import.meta.url)
const migrationName = '20261227220000_add_site_posts'
const forestBandHeading = /## 실반 멜로디 카드/
const bodySizeConstraint = /site_posts_body_markdown_check/

function connect(database) {
  const databasePort = Number(port)

  return createDatabaseClient({
    host: '127.0.0.1',
    port: databasePort,
    database,
    username: 'timeline_test',
    password: 'synthetic'
  })
}

async function applyMigration(client, name) {
  const sql = await readFile(new URL(`${name}/migration.sql`, migrations), 'utf8')

  for (const statement of sql
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)) {
    await client.$executeRawUnsafe(statement)
  }
}

test('글 migration은 초기 글을 숨기고 종류별 주소를 구분하며 기존 테이블을 보존한다', {
  skip: port === undefined
}, async (t) => {
  const database = `site_posts_${randomBytes(4).toString('hex')}`
  const admin = connect('timeline_test')

  await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`)

  const client = connect(database)
  t.after(async () => {
    await client.$disconnect()
    await admin.$executeRawUnsafe(`DROP DATABASE "${database}"`)
    await admin.$disconnect()
  })

  const names = (await readdir(migrations, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && entry.name < migrationName)
    .map(({ name }) => name)
    .toSorted()

  for (const name of names) {
    await applyMigration(client, name)
  }

  const readChoices = () =>
    client.$queryRaw`SELECT * FROM search_filter_visibility ORDER BY kind, id, option_name`

  const before = await readChoices()

  await applyMigration(client, migrationName)
  assert.deepEqual(await readChoices(), before)

  const [seed] = await client.sitePost.findMany()

  assert.equal(seed.shown, false)
  assert.equal(seed.analysisKey, 'forest-band')
  assert.match(seed.bodyMarkdown, forestBandHeading)
  assert.equal(seed.version, 1)

  const publishedAt = new Date()
  const data = {
    slug: 'forest-band',
    title: '제목',
    summary: '요약',
    bodyMarkdown: '',
    publishedAt
  }

  await assert.rejects(client.sitePost.create({ data: { ...data, kind: 'blog' } }), {
    code: 'P2002'
  })

  const notice = await client.sitePost.create({ data: { ...data, kind: 'notice' } })
  assert.equal(notice.shown, false)
  await client.$executeRaw`UPDATE site_posts SET body_markdown = repeat('가', 32768)`

  await assert.rejects(
    client.$executeRaw`UPDATE site_posts SET body_markdown = repeat('가', 32769)`,
    bodySizeConstraint
  )

  await applyMigration(client, '20270101132000_package_market_quotes')
  const slug = '2027-awakening'
  const draft = await client.sitePost.findFirstOrThrow({ where: { slug } })
  assert.equal(draft.shown, false)
  assert.equal(draft.analysisKey, slug)
  assert.ok(draft.bodyMarkdown.trim())
  const listing = {
    marketId: 'awakening-bundle',
    kind: 'listing',
    gold: 100,
    checkedAt: '2027-01-01T00:00:01.000Z'
  }
  const sales = { ...listing, kind: 'sales', gold: 96.5 }
  const latest = { ...listing, gold: 97, checkedAt: '2027-01-01T00:10:03.000Z' }
  const save = (quotes) => savePackageQuotes(client, slug, 'test', quotes)
  assert.equal(await save([listing, sales]), 2)
  assert.equal(await save([latest]), 1)
  assert.equal(await save([listing]), 0)
  const stored = await readPackageQuotes(client, slug, 'test')
  assert.deepEqual(
    stored.toSorted((a, b) => a.kind.localeCompare(b.kind)),
    [latest, sales]
  )
  assert.deepEqual(await readPackageQuotes(client, slug, 'other'), [])

  await client.$executeRaw`DROP TABLE site_posts`
  await client.$executeRaw`DROP TYPE "SitePostKind"`
  assert.deepEqual(await readChoices(), before)
})

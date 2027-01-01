import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createApiHttpApp } from '../../apps/api/dist/runtime/api-app.js'
import { createApiRuntimeOptions } from '../../apps/api/dist/runtime/application.js'
import { readRuntimeConfiguration } from '../../apps/api/dist/runtime/configuration.js'
import { testNeopleBudget } from '../../apps/api/test/fixtures/neople-budget.ts'
import { createOpsRuntime } from '../../apps/ops/dist/runtime/application.js'
import { createDatabaseClient } from '../../packages/database/dist/index.js'

const host = '127.0.0.1'
const address = /http:\/\/127\.0\.0\.1:\d+/
const footer = /<nav[^>]*aria-label="사이트 하단 메뉴"[^>]*>[\s\S]*?<\/nav>/
const migration = new URL(
  '../../packages/database/prisma/migrations/20261227220000_add_site_posts/migration.sql',
  import.meta.url
)

async function startWeb(t, api) {
  const entry = fileURLToPath(new URL('../../apps/web/.output/server/worker.mjs', import.meta.url))
  const web = spawn(process.execPath, [entry], {
    env: { NITRO_HOST: host, NITRO_PORT: '0', DFRAGON_API_ORIGIN: api },
    stdio: ['ignore', 'pipe', 'inherit']
  })

  t.after(() => {
    web.kill()
  })

  for await (const line of createInterface({ input: web.stdout })) {
    const origin = line.match(address)?.[0]

    if (origin) {
      return origin
    }
  }

  throw new Error('웹 서버가 시작되지 않았습니다.')
}

async function prepareDatabase(t) {
  const port = Number(process.env.DFRAGON_TEST_TIMELINE_PORT)
  assert.ok(Number.isInteger(port) && port > 0)
  const config = {
    host,
    port,
    username: 'timeline_test',
    password: 'synthetic',
    database: 'timeline_test'
  }

  const admin = createDatabaseClient(config)
  const database = 'posts_' + randomUUID().replaceAll('-', '')
  await admin.$executeRawUnsafe('CREATE DATABASE "' + database + '"')
  const options = { ...config, database }
  const client = createDatabaseClient(options)
  t.after(async () => {
    await client.$disconnect()
    await admin.$executeRawUnsafe('DROP DATABASE "' + database + '" WITH (FORCE)')
    await admin.$disconnect()
  })
  const sql = await readFile(migration, 'utf8')

  for (const statement of sql
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)) {
    await client.$executeRawUnsafe(statement)
  }

  const scheduled = new Date('2100-01-01T00:00:00Z')
  const publishedAt = new Date(0)
  await client.sitePost.updateMany({ data: { publishedAt: scheduled } })
  await client.sitePost.create({
    data: {
      kind: 'notice',
      slug: 'patch',
      title: '점검 공지',
      summary: '점검 시간',
      category: 'update',
      bodyMarkdown: '점검 내용',
      publishedAt
    }
  })

  return { database: options, client }
}

test('운영에서 글을 숨기면 같은 서버의 본문, 메뉴, 검색용 주소와 캐시한 시세를 다음 요청부터 차단한다', {
  timeout: 30000
}, async (t) => {
  const { database, client } = await prepareDatabase(t)
  const ops = createOpsRuntime(database)
  const config = await readRuntimeConfiguration({ PORT: '3000', NEOPLE_API_KEY: 'synthetic' })
  const options = createApiRuntimeOptions({ ...config, database }, testNeopleBudget())
  const fetchPrices = t.mock.fn(async () => ({
    listing: { status: 'no_listing' },
    sales: { status: 'no_sales' }
  }))

  const { app } = await createApiHttpApp({
    ...options,
    writeAccessLog: () => undefined,
    packagePrices: {
      ...options.packagePrices,
      now: () => Date.parse('2026-12-28T00:00:00Z'),
      fetchPrices
    }
  })

  t.after(async () => {
    await Promise.all([ops.close(), app.close()])
  })
  await ops.listen(0, host)
  await app.listen(0, host)
  const api = await app.getUrl()
  const web = await startWeb(t, api)
  const store = (await ops.getUrl()) + '/api/site-posts'
  const prices = api + '/blog/packages/forest-band/prices?revision=2026-12-27.1'

  async function toggle(shown) {
    const { posts } = await (await fetch(store)).json()
    assert.equal(posts.length, 2)

    for (const { id, version } of posts) {
      const body = JSON.stringify({ shown, version })
      const response = await fetch(store + '/' + id + '/visibility', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body
      })

      assert.equal(response.status, 200)
    }
  }

  async function page(path, status = 200) {
    const response = await fetch(web + path)
    assert.equal(response.status, status, path)
    assert.equal(response.headers.get('cache-control'), 'no-store', path)

    return response.text()
  }

  await toggle(true)
  await page('/blog/forest-band', 404)
  assert.equal((await fetch(prices)).status, 404)
  assert.equal(fetchPrices.mock.callCount(), 0)
  const publishedAt = new Date(0)
  const where = { kind: 'blog' }
  await client.sitePost.updateMany({ where, data: { publishedAt, slug: 'renamed' } })
  assert.equal((await fetch(prices)).status, 200)
  await client.sitePost.updateMany({ where, data: { analysisKey: null } })
  assert.equal((await fetch(prices)).status, 404)
  await client.sitePost.updateMany({
    where,
    data: { slug: 'forest-band', analysisKey: 'forest-band' }
  })
  const index = await page('/blog')
  assert.ok(index.match(footer)?.[0].includes('href="/blog"'))
  assert.ok(index.includes('href="/blog/forest-band"'))
  assert.ok((await page('/blog/forest-band')).includes('class="pkg27-kpi-grid"'))
  assert.ok((await page('/notices/patch')).includes('점검 내용'))
  const paths = ['/notices', '/sitemap.xml', '/llms.txt']

  for (const path of paths) {
    const body = await page(path)
    assert.ok(body.includes('/blog/forest-band'), path)
    assert.ok(body.includes('/notices/patch'), path)
  }

  assert.equal((await fetch(prices)).status, 200)
  assert.equal(fetchPrices.mock.callCount(), 9)

  await toggle(false)
  const hidden = await page('/blog')
  assert.ok(!hidden.includes('/blog/forest-band'))
  assert.ok(hidden.includes('name="robots" content="noindex"'))

  for (const path of paths) {
    const body = await page(path)
    assert.ok(!body.includes('/blog/forest-band'), path)
    assert.ok(!body.includes('/notices/patch'), path)
  }

  await page('/blog/forest-band', 404)
  await page('/notices/patch', 404)
  const response = await fetch(prices)
  assert.equal(response.status, 404)
  assert.equal((await response.json()).error.code, 'PACKAGE_NOT_FOUND')
  assert.equal(fetchPrices.mock.callCount(), 9)
})

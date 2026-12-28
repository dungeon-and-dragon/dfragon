import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { testNeopleBudget } from './fixtures/neople-budget.js'
import type { PublicSitePosts } from '../src/application/site-posts/index.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'
import { createApiRuntimeOptions } from '../src/runtime/application.js'
import { readRuntimeConfiguration } from '../src/runtime/configuration.js'

async function start(t: TestContext, sitePosts: PublicSitePosts) {
  const config = await readRuntimeConfiguration({ PORT: '3000', NEOPLE_API_KEY: 'synthetic-key' })
  const options = createApiRuntimeOptions(config, testNeopleBudget())
  const { app } = await createApiHttpApp({ ...options, sitePosts, writeAccessLog: () => undefined })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()

  return (path: string) => fetch(origin + '/site-posts' + path)
}

test('공개 목록과 본문을 분리하고 숨긴 글과 없는 글에는 같은 404를 보낸다', async (t) => {
  const post = {
    kind: 'notice',
    slug: '공지',
    title: '공지',
    summary: '요약',
    category: 'update',
    toolPath: null,
    baselineDate: null,
    analysisKey: null,
    publishedAt: '2026-12-27T00:00:00.000Z',
    sortOrder: 0
  } as const
  const summary = { ...post, hasBody: true }
  const detail = { ...post, bodyMarkdown: '## 제목' }
  const get = await start(t, {
    hasPublishedAnalysis: async () => false,
    list: async () => [summary],
    read: async (kind, slug) => (kind === post.kind && slug === post.slug ? detail : null)
  })
  const list = await get('')
  assert.equal(list.status, 200)
  assert.equal(list.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await list.json(), { posts: [summary] })
  const found = await get('/notice/공지')
  assert.equal(found.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await found.json(), detail)
  const hidden = await get('/blog/forest-band')
  const missing = await get('/notice/missing')
  assert.equal(hidden.status, 404)
  assert.equal(missing.status, 404)
  assert.deepEqual(await hidden.json(), await missing.json())
})

test('DB에서 글을 읽지 못하면 목록과 상세에 503을 반환한다', async (t) => {
  async function fail(): Promise<never> {
    throw new Error('synthetic failure')
  }
  const get = await start(t, { list: fail, read: fail, hasPublishedAnalysis: fail })
  for (const path of ['', '/blog/forest-band']) {
    const response = await get(path)
    assert.equal(response.status, 503)
    assert.deepEqual(await response.json(), { status: 'unavailable' })
  }
})

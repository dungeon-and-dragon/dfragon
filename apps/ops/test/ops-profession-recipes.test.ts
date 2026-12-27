import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import test from 'node:test'
import { createDatabaseClient, type ProfessionRecipeVisibility } from '@dfragon/database'
import type { ProfessionRecipeRepository } from '../src/application/profession-recipes/repository.js'
import { DatabaseProfessionRecipeRepository } from '../src/infrastructure/database/index.js'
import { createOpsHttpApp } from '../src/runtime/ops-app.js'

const recipeKey = 'alchemist-000000000001'
const updatedAt = '2026-01-01T00:00:00.000Z'

async function start(t: test.TestContext) {
  const unused = () => assert.fail('다른 운영 기능을 호출했습니다.')
  const rows = new Map<string, ProfessionRecipeVisibility>()
  const savedAt = new Date(updatedAt)
  const professionRecipes: ProfessionRecipeRepository = {
    read: async () => [...rows.values()],
    save: async (updates) =>
      updates.map((change) => {
        const row = { ...change, updatedAt: savedAt }
        rows.set(change.recipeKey, row)

        return row
      })
  }

  const app = createOpsHttpApp({
    searchFilters: { read: unused, change: unused },
    professionRecipes,
    jobs: { readOverviews: unused, readRuns: unused, requestRun: unused, setPaused: unused },
    readQueueCounts: unused,
    collection: { readSummary: unused, requeue: unused },
    contentClearSettings: { readSettings: unused, change: unused },
    labItems: { readGroups: unused, replaceGroup: unused },
    labCurrencies: { readCurrencies: unused, readIcon: unused, add: unused, update: unused },
    labItemDetails: { readDetails: unused, readIcon: unused, save: unused },
    labCandidates: {
      upsert: unused,
      saveIcon: unused,
      deleteOtherVersions: unused,
      readCandidates: unused,
      readIcon: unused,
      readPriceHistory: unused,
      exclude: unused,
      include: unused,
      readExclusions: unused
    },
    auctionOrbs: { read: unused, save: unused },
    patchSkills: {
      readAdoption: unused,
      readVisibility: unused,
      setVisibility: unused,
      resetVisibility: unused,
      readLevelCaps: unused,
      setLevelCap: unused,
      resetLevelCap: unused
    },
    writeAccessLog: () => undefined
  })

  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const url = `${await app.getUrl()}/api/profession-recipes`

  return {
    read: async () => (await fetch(url)).json(),
    patch: (body: unknown, key?: string) => {
      const json = JSON.stringify(body)

      return fetch(key === undefined ? url : `${url}/${key}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: json
      })
    }
  }
}

test('저장한 제조법만 반환하고 같은 키의 노출을 변경한다', async (t) => {
  const { read, patch } = await start(t)
  assert.deepEqual(await read(), { recipes: [] })
  const response = await patch({ shown: true }, recipeKey)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { recipeKey, shown: true, updatedAt })
  const updates = [
    { recipeKey, shown: false },
    { recipeKey: 'enchanter-000000000002', shown: true }
  ]
  const recipes = updates.map((row) => ({ ...row, updatedAt }))
  const batchResponse = await patch({ updates })

  assert.equal(batchResponse.status, 200)
  assert.deepEqual(await batchResponse.json(), { recipes })
  assert.deepEqual(await read(), { recipes })
})

test('잘못된 키와 노출 값, 중복 키, 빈 목록, 301건은 한 건도 저장하지 않는다', async (t) => {
  const { read, patch } = await start(t)
  const valid = { recipeKey, shown: true }
  const longKey = 'a'.repeat(4096)

  assert.equal((await patch({ shown: true }, 'bad_key')).status, 400)
  assert.equal((await patch({ shown: true }, longKey)).status, 400)
  assert.equal((await patch({ shown: 'false' }, recipeKey)).status, 400)
  assert.equal((await patch(valid, recipeKey)).status, 400)

  for (const updates of [
    [],
    [valid, valid],
    [valid, { recipeKey: longKey, shown: true }],
    [{ ...valid, extra: 1 }],
    [valid, { recipeKey: 'BAD', shown: true }],
    [valid, { recipeKey: 'other', shown: 0 }],
    batch(301)
  ]) {
    assert.equal((await patch({ updates })).status, 400)
  }

  assert.deepEqual(await read(), { recipes: [] })
})

function batch(count: number) {
  return Array.from({ length: count }, (_, i) => {
    const recipeKey = `doll-controller-${String(i).padStart(12, '0')}`

    return { recipeKey, shown: false }
  })
}

test('제조법 300건을 한 요청으로 저장한다', async (t) => {
  const { patch, read } = await start(t)
  const updates = batch(300)
  const recipes = updates.map((row) => ({ ...row, updatedAt }))
  const response = await patch({ updates })

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { recipes })
  assert.deepEqual(await read(), { recipes })
})

const testPort = process.env.DFRAGON_TEST_PROFESSIONS_PORT
test('DB 저장소는 키순으로 조회하고 일괄 저장 실패 시 전부 되돌린다', {
  skip: testPort === undefined
}, async (t) => {
  const port = Number(testPort)
  const client = createDatabaseClient({
    host: '127.0.0.1',
    port,
    database: 'professions_test',
    username: 'professions_test',
    password: 'synthetic'
  })

  t.after(() => client.$disconnect())

  const repository = new DatabaseProfessionRecipeRepository(client)
  const second = { recipeKey: 'enchanter-000000000001', shown: true }
  const first = { recipeKey, shown: false }
  const [savedSecond, savedFirst] = await repository.save([second, first])
  assert.equal(savedFirst.recipeKey, first.recipeKey)
  assert.equal(savedFirst.shown, false)
  assert.equal(savedSecond.recipeKey, second.recipeKey)
  assert.equal(savedSecond.shown, true)
  assert.deepEqual(await repository.read(), [savedFirst, savedSecond])
  const [updated] = await repository.save([{ recipeKey, shown: true }])
  assert.equal(updated.shown, true)
  assert.ok(updated.updatedAt instanceof Date)
  // 두 번째 쓰기가 PostgreSQL의 인덱스 크기 한도를 넘도록 압축하기 어려운 키를 쓴다.
  const oversized = randomBytes(4096).toString('hex')
  await assert.rejects(repository.save([first, { recipeKey: oversized, shown: true }]))
  assert.deepEqual(await repository.read(), [updated, savedSecond])
})

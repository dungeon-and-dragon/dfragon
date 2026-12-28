import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyMigrations,
  createDatabaseClient,
  writeCharacterCandidateCache
} from '@dfragon/database'
import { createApiHttpApp } from '../src/runtime/api-app.js'
import { createApiRuntimeOptions } from '../src/runtime/application.js'
import { readRuntimeConfiguration } from '../src/runtime/configuration.js'
import { testNeopleBudget } from './fixtures/neople-budget.js'

const port = process.env.DFRAGON_TEST_API_DATABASE_PORT
const NativeResponse = globalThis.Response
const fetchLocal = globalThis.fetch

test('후보 DB 캐시는 재시작 뒤에도 적중하고 만료되거나 잘못된 행은 다시 받아 저장한다', {
  skip: port === undefined
}, async (t) => {
  const admin = createDatabaseClient({
    host: '127.0.0.1',
    port: Number(port),
    database: 'pool_test',
    username: 'pool_test',
    password: 'synthetic'
  })
  let ownsDatabase = false
  t.after(async () => {
    try {
      if (ownsDatabase) {
        await admin.$executeRaw`DROP DATABASE character_candidates_api WITH (FORCE)`
      }
    } finally {
      await admin.$disconnect()
    }
  })
  await admin.$executeRaw`CREATE DATABASE character_candidates_api`
  ownsDatabase = true

  const environment = {
    PORT: '3000',
    NEOPLE_API_KEY: 'synthetic',
    DB_HOST: '127.0.0.1',
    DB_PORT: port,
    DB_NAME: 'character_candidates_api',
    DB_USERNAME: 'pool_test',
    DB_PASSWORD: 'synthetic'
  }
  const previous = { ...process.env }
  try {
    Object.assign(process.env, environment)
    await applyMigrations()
  } finally {
    process.env = previous
  }

  const configuration = await readRuntimeConfiguration(environment)
  assert(configuration.database)
  const client = createDatabaseClient(configuration.database)
  t.after(() => client.$disconnect())

  const providerCalls: string[] = []
  const candidateIds = Array.from({ length: 9 }, (_, index) => `exact-${index}`)
  t.mock.method(globalThis, 'fetch', async (request: Request) => {
    const url = new URL(request.url)
    assert.equal(url.hostname, 'api.neople.co.kr')
    assert.equal(url.pathname, '/df/servers/all/characters')
    const characterName = url.searchParams.get('characterName')
    assert(characterName)
    providerCalls.push(characterName)
    const exact = characterName === 'same' ? candidateIds : []
    const rows = exact.map((characterId) => ({
      characterId,
      characterName,
      serverId: 'cain',
      fame: 1
    }))
    rows.push({
      characterId: 'wrong-case',
      characterName: characterName.toUpperCase(),
      serverId: 'cain',
      fame: 100
    })

    return NativeResponse.json({ rows })
  })

  async function candidatesFromNewApp(names: string[]) {
    const logs: string[] = []
    const options = createApiRuntimeOptions(configuration, testNeopleBudget())
    const { app } = await createApiHttpApp({
      ...options,
      writeAccessLog: (line) => logs.push(line)
    })
    const results: string[][] = []
    try {
      await app.listen(0, '127.0.0.1')
      const origin = await app.getUrl()
      for (const name of names) {
        const response = await fetchLocal(`${origin}/characters/candidates?characterName=${name}`)
        assert.equal(response.status, 200)
        const { rows } = (await response.json()) as { rows: Array<{ characterId: string }> }
        results.push(rows.map(({ characterId }) => characterId))
      }
    } finally {
      await app.close()
    }

    return { results, cached: logs.map((line) => JSON.parse(line).responseCached) }
  }

  assert.deepEqual(await candidatesFromNewApp(['same', 'empty', 'same']), {
    results: [candidateIds, [], candidateIds],
    cached: [undefined, undefined, true]
  })
  assert.deepEqual(
    await client.$queryRaw`
    SELECT character_name, jsonb_array_length(candidates) AS count,
      EXTRACT(EPOCH FROM (expires_at - fetched_at))::int AS seconds
    FROM character_candidate_cache ORDER BY character_name`,
    [
      { character_name: 'empty', count: 0, seconds: 300 },
      { character_name: 'same', count: 9, seconds: 86400 }
    ]
  )
  assert.deepEqual(await candidatesFromNewApp(['same', 'empty']), {
    results: [candidateIds, []],
    cached: [true, true]
  })
  assert.deepEqual(providerCalls, ['same', 'empty'])

  await client.$executeRaw`UPDATE character_candidate_cache SET expires_at = now() WHERE character_name = 'same'`
  await client.$executeRaw`UPDATE character_candidate_cache SET candidates = '[{}]'::jsonb WHERE character_name = 'empty'`
  assert.deepEqual(await candidatesFromNewApp(['same', 'empty']), {
    results: [candidateIds, []],
    cached: [undefined, undefined]
  })
  assert.deepEqual(providerCalls, ['same', 'empty', 'same', 'empty'])

  await client.$executeRaw`
    INSERT INTO character_candidate_cache (character_name, candidates, fetched_at, expires_at)
    SELECT 'expired-' || number, '[]'::jsonb, now() - interval '1 day', now() - interval '1 hour'
    FROM generate_series(1, 101) AS number`
  const newer = { candidates: [], fetchedAt: new Date(), expiresAt: new Date(Date.now() + 60000) }
  const signal = new AbortController().signal
  assert.equal(await writeCharacterCandidateCache(client, 'concurrent', newer, signal), true)
  assert.deepEqual(
    await client.$queryRaw`
    SELECT count(*)::int AS count FROM character_candidate_cache WHERE expires_at <= now()`,
    [{ count: 1 }]
  )
  const older = {
    ...newer,
    fetchedAt: new Date(newer.fetchedAt.getTime() - 1000),
    candidates: [{ characterId: 'older' }]
  }
  assert.equal(await writeCharacterCandidateCache(client, 'concurrent', older, signal), false)
  assert.deepEqual(
    await client.$queryRaw`
    SELECT candidates FROM character_candidate_cache WHERE character_name = 'concurrent'`,
    [{ candidates: [] }]
  )
})

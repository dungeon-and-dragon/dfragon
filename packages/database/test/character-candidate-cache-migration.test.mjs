import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabaseClient } from '../dist/index.js'

const port = process.env.DFRAGON_TEST_ITEM_DICTIONARY_PORT
const migrations = new URL('../prisma/migrations/', import.meta.url)

function connect(database) {
  return createDatabaseClient({
    host: '127.0.0.1',
    port: Number(port),
    database,
    username: 'dictionary_test',
    password: 'synthetic'
  })
}

async function applyMigration(client, name) {
  const sql = await readFile(new URL(`${name}/migration.sql`, migrations), 'utf8')

  await client.$transaction(async (tx) => {
    for (const statement of sql.split(';').map((part) => part.trim())) {
      if (statement && statement !== 'BEGIN' && statement !== 'COMMIT') {
        await tx.$executeRawUnsafe(statement)
      }
    }
  })
}

test('후보 캐시 migration은 이름의 대소문자를 구분하고 전체 배열을 저장하며 rollback에서 캐시만 제거한다', {
  skip: port === undefined
}, async (t) => {
  const database = `candidate_cache_migration_${randomBytes(4).toString('hex')}`
  const admin = connect('dictionary_test')

  try {
    await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`)
  } catch (error) {
    await admin.$disconnect()
    throw error
  }

  const client = connect(database)
  t.after(async () => {
    try {
      await client.$disconnect()
      await admin.$executeRawUnsafe(`DROP DATABASE "${database}"`)
    } finally {
      await admin.$disconnect()
    }
  })

  await applyMigration(client, '20261118110000_add_items')
  await applyMigration(client, '20261119140000_add_item_set_columns')
  const item = await client.item.create({
    data: { itemId: 'dictionary-only', availableLevel: 115, itemType: '무기' }
  })

  await applyMigration(client, '20261228100000_add_character_candidate_cache')

  const cache = client.characterCandidateCache
  const fetchedAt = new Date('2026-12-28T00:00:00.123Z')
  const expiresAt = new Date('2026-12-28T01:00:00.123Z')
  const match = {
    characterName: 'Sample',
    candidates: [
      { serverId: 'cain', characterId: 'first' },
      { serverId: 'diregie', characterId: 'second' }
    ],
    fetchedAt,
    expiresAt
  }
  const empty = { ...match, characterName: 'sample', candidates: [] }

  await cache.create({ data: match })
  await cache.create({ data: empty })
  assert.deepEqual(await cache.findUnique({ where: { characterName: match.characterName } }), match)
  assert.deepEqual(await cache.findUnique({ where: { characterName: empty.characterName } }), empty)
  await assert.rejects(cache.create({ data: match }), { code: 'P2002' })
  await assert.rejects(
    cache.create({ data: { ...match, characterName: 'invalid', candidates: {} } }),
    /character_candidate_cache_candidates_check/
  )

  const [index] = await client.$queryRaw`
    SELECT indexdef FROM pg_indexes
    WHERE tablename = 'character_candidate_cache'
      AND indexname = 'character_candidate_cache_expires_at_idx'
  `
  assert.match(index?.indexdef, /USING btree \(expires_at\)$/)
  assert.deepEqual(await client.item.findMany(), [item])

  await client.$executeRaw`DROP TABLE character_candidate_cache`

  const [removed] = await client.$queryRaw`
    SELECT to_regclass('character_candidate_cache')::text AS cache,
           to_regclass('character_candidate_cache_expires_at_idx')::text AS index
  `
  assert.deepEqual(removed, { cache: null, index: null })
  assert.deepEqual(await client.item.findMany(), [item])
})

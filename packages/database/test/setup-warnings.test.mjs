import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabaseClient } from '../dist/index.js'

const port = process.env.DFRAGON_TEST_SETUP_WARNINGS_PORT
const migration = new URL(
  '../prisma/migrations/20261214010000_add_character_setup_warnings/migration.sql',
  import.meta.url
)

test('기존 캐릭터의 미관측과 경고 없음은 구분되고 캐릭터 삭제 시 경고도 지운다', {
  skip: port === undefined
}, async (t) => {
  const client = createDatabaseClient({
    host: '127.0.0.1',
    port: Number(port),
    database: 'setup_test',
    username: 'setup_test',
    password: 'synthetic'
  })
  t.after(() => client.$disconnect())
  const sql = await readFile(migration, 'utf8')

  await client.$transaction(async (tx) => {
    await tx.$executeRaw`CREATE TABLE characters (
      server_id TEXT, character_id TEXT, PRIMARY KEY (server_id, character_id)
    )`
    await tx.$executeRaw`INSERT INTO characters VALUES ('cain', 'one')`
    await tx.$executeRawUnsafe(sql)
    assert.equal(await tx.characterSetupWarnings.count(), 0)
    await tx.$executeRaw`INSERT INTO character_setup_warnings VALUES ('cain', 'one', now(), '[]')`
    const row = await tx.characterSetupWarnings.findFirstOrThrow()
    assert.deepEqual(row.warnings, [])
    await tx.$executeRaw`DELETE FROM characters WHERE character_id = 'one'`
    assert.equal(await tx.characterSetupWarnings.count(), 0)
    await tx.$executeRaw`DROP TABLE character_setup_warnings, characters`
  })
})

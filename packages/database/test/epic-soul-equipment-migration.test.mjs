import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabaseClient } from '../dist/index.js'

const port = process.env.DFRAGON_TEST_EPIC_SOUL_PORT
const migration = new URL(
  '../prisma/migrations/20261219110000_add_epic_soul_equipment/migration.sql',
  import.meta.url
)

test('에소찾기 장비는 기존 캐릭터마다 한 행만 두고 캐릭터 삭제와 함께 지운다', {
  skip: port === undefined
}, async (t) => {
  const client = createDatabaseClient({
    host: '127.0.0.1',
    port: Number(port),
    database: 'epic_migration',
    username: 'history_test',
    password: 'synthetic'
  })
  t.after(() => client.$disconnect())
  const sql = await readFile(migration, 'utf8')
  await client.$executeRaw`CREATE TABLE characters (
    server_id TEXT, character_id TEXT, PRIMARY KEY (server_id, character_id)
  )`
  try {
    await client.$executeRaw`INSERT INTO characters VALUES ('cain', 'one')`
    await client.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(sql.slice(sql.indexOf('CREATE TABLE'), sql.lastIndexOf('COMMIT;')))
    })
    const equipment = client.characterEpicSoulEquipment
    assert.equal(await equipment.count(), 0)
    const data = { serverId: 'cain', characterId: 'one', fetchedAt: new Date(), equipment: [] }
    await equipment.create({ data })
    await assert.rejects(equipment.create({ data }), { code: 'P2002' })
    await assert.rejects(equipment.create({ data: { ...data, serverId: 'bakal' } }), {
      code: 'P2003'
    })
    await client.$executeRaw`DELETE FROM characters WHERE character_id = 'one'`
    assert.equal(await equipment.count(), 0)
    await client.$executeRaw`DROP TABLE character_epic_soul_equipment`
    const [{ count }] = await client.$queryRaw`SELECT count(*) FROM characters`
    assert.equal(count, 0n)
  } finally {
    await client.$executeRaw`DROP TABLE IF EXISTS character_epic_soul_equipment`
    await client.$executeRaw`DROP TABLE characters`
  }
})

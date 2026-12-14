import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  createDatabaseClient,
  readAdventureSetCharacters,
  readAdventureWeeklyCharacters,
  recordCharacterSetupWarnings
} from '../dist/index.js'

const port = process.env.DFRAGON_TEST_SETUP_WARNINGS_PORT
const migration = new URL(
  '../prisma/migrations/20261214010000_add_character_setup_warnings/migration.sql',
  import.meta.url
)

function connect(t) {
  const client = createDatabaseClient({
    host: '127.0.0.1',
    port: Number(port),
    database: 'setup_test',
    username: 'setup_test',
    password: 'synthetic'
  })
  t.after(() => client.$disconnect())

  return client
}

test('기존 캐릭터의 미관측과 경고 없음은 구분되고 캐릭터 삭제 시 경고도 지운다', {
  skip: port === undefined
}, async (t) => {
  const client = connect(t)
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

test('주간 표는 서버와 캐릭터 ID별 최신 경고를 명성 순서대로 읽고 일반 목록에는 경고를 넣지 않는다', {
  skip: port === undefined
}, async (t) => {
  const client = connect(t)
  const sql = await readFile(migration, 'utf8')
  await client.$transaction(async (tx) => {
    await tx.$executeRaw`CREATE TABLE adventures (id BIGINT PRIMARY KEY, name TEXT)`
    await tx.$executeRaw`CREATE TABLE characters (
      server_id TEXT, character_id TEXT, character_name TEXT, adventure_id BIGINT, level INT,
      job_id TEXT, job_grow_id TEXT, job_name TEXT, job_grow_name TEXT, fame INT,
      guild_id TEXT, guild_name TEXT, basic_fetched_at TIMESTAMPTZ,
      equipment_set_id TEXT, equipment_set_name TEXT, oath_set_id INT,
      oath_set_name TEXT, oath_set_option TEXT, PRIMARY KEY (server_id, character_id)
    )`
    await tx.$executeRaw`CREATE TABLE character_skill_styles (
      server_id TEXT, character_id TEXT, job_id TEXT, job_grow_id TEXT, skills JSONB
    )`
    await tx.$executeRaw`CREATE TABLE character_scores (
      server_id TEXT, character_id TEXT, kind TEXT, score INT, approximate_source TEXT
    )`
    await tx.$executeRawUnsafe(sql)
    await tx.$executeRaw`INSERT INTO adventures VALUES (1, '모험단')`
    await tx.$executeRaw`INSERT INTO characters (server_id, character_id, character_name, adventure_id, fame)
      VALUES ('cain', 'one', '동명', 1, 100), ('bakal', 'one', '동명', 1, 200), ('cain', 'two', '미관측', 1, 50)`
    const earlier = new Date('2026-12-14T00:00:00.000Z')
    const later = new Date('2026-12-14T00:00:00.001Z')
    const warnings = [{ kind: 'guildBuff' }, { kind: 'awakeningCooldown', skillName: '운명의 창' }]
    const first = {
      serverId: 'cain',
      characterId: 'one',
      observedAt: earlier,
      complete: true,
      warnings
    }
    await recordCharacterSetupWarnings(tx, first)
    const partial = {
      ...first,
      serverId: 'bakal',
      complete: false,
      warnings: [{ kind: 'guildBuff' }]
    }
    await recordCharacterSetupWarnings(tx, partial)
    await recordCharacterSetupWarnings(tx, { ...first, serverId: 'bakal' })
    await recordCharacterSetupWarnings(tx, partial)
    await recordCharacterSetupWarnings(tx, { ...first, observedAt: later, warnings: [] })
    await recordCharacterSetupWarnings(tx, first)

    const rows = await readAdventureWeeklyCharacters(tx, '모험단')
    assert.deepEqual(
      rows.map(({ serverId, characterId, setupWarnings }) => [
        serverId,
        characterId,
        setupWarnings
      ]),
      [
        ['bakal', 'one', warnings],
        ['cain', 'one', []],
        ['cain', 'two', null]
      ]
    )
    const regular = await readAdventureSetCharacters(tx, '모험단')
    assert.deepEqual(
      regular,
      rows.map(({ setupWarnings: _, ...row }) => row)
    )
    await tx.$executeRaw`DROP TABLE character_setup_warnings, character_scores, character_skill_styles, characters, adventures`
  })
})

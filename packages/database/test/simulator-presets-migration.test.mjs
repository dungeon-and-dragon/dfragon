import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabaseClient } from '../dist/index.js'

const port = process.env.DFRAGON_TEST_ACCOUNTS_PORT
const migration = new URL(
  '../prisma/migrations/20270101140000_add_simulator_presets/migration.sql',
  import.meta.url
)

test('시뮬레이터 프리셋 migration은 슬롯과 별명 제약, 계정 삭제 cascade와 롤백을 보장한다', {
  skip: port === undefined
}, async (t) => {
  const client = createDatabaseClient({
    host: '127.0.0.1',
    port: Number(port),
    database: 'discord_accounts_test',
    username: 'account_test',
    password: 'synthetic'
  })

  t.after(() => client.$disconnect())

  const sql = await readFile(migration, 'utf8')
  await client.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('CREATE SCHEMA simulator_presets_migration')
    await tx.$executeRawUnsafe('SET LOCAL search_path TO simulator_presets_migration')
    await tx.$executeRawUnsafe('CREATE TABLE accounts (id BIGINT PRIMARY KEY)')
    await tx.$executeRaw`INSERT INTO accounts (id) VALUES (1), (2)`

    for (const statement of sql.split(';').map((part) => part.trim())) {
      if (statement && statement !== 'BEGIN' && statement !== 'COMMIT') {
        await tx.$executeRawUnsafe(statement)
      }
    }

    await tx.$executeRaw`
      INSERT INTO simulator_presets (account_id, server_id, character_id, slot_no, name, changes_json)
      VALUES (1, 'cain', 'sample', 1, '세팅 1', '{"version":1}'::jsonb),
             (1, 'cain', 'sample', 2, NULL, '{"version":1}'::jsonb),
             (2, 'cain', 'sample', 1, '다른 계정', '{"version":1}'::jsonb)`

    assert.equal(
      await tx.$executeRaw`
        INSERT INTO simulator_presets (account_id, server_id, character_id, slot_no, changes_json)
        VALUES (1, 'cain', 'sample', 1, '{"version":1}'::jsonb)
        ON CONFLICT (account_id, server_id, character_id, slot_no) DO NOTHING`,
      0
    )

    for (const [slotNo, name] of [
      [0, null],
      [4, null],
      [3, ''],
      [3, ' 공백'],
      [3, '공백 '],
      [3, '가'.repeat(21)]
    ]) {
      await tx.$executeRawUnsafe(`
        DO $$
        BEGIN
          INSERT INTO simulator_presets (account_id, server_id, character_id, slot_no, name, changes_json)
          VALUES (1, 'cain', 'sample', ${slotNo}, ${name === null ? 'NULL' : `'${name}'`}, '{"version":1}'::jsonb);
          RAISE EXCEPTION 'Expected check_violation';
        EXCEPTION WHEN check_violation THEN NULL;
        END $$`)
    }

    await tx.$executeRaw`DELETE FROM accounts WHERE id = 1`
    assert.deepEqual(
      await tx.$queryRaw`SELECT account_id, slot_no, name FROM simulator_presets ORDER BY account_id, slot_no`,
      [{ account_id: 2n, slot_no: 1, name: '다른 계정' }]
    )

    await tx.$executeRawUnsafe('DROP TABLE simulator_presets')
    assert.deepEqual(await tx.$queryRaw`SELECT id FROM accounts ORDER BY id`, [{ id: 2n }])
    await tx.$executeRawUnsafe('DROP TABLE accounts')
    await tx.$executeRawUnsafe('DROP SCHEMA simulator_presets_migration')
  })
})

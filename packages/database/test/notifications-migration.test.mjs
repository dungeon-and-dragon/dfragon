import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabaseClient } from '../dist/index.js'

const port = process.env.DFRAGON_TEST_MAINTENANCE_PORT
const migration = new URL(
  '../prisma/migrations/20261227020000_add_dnf_notifications/migration.sql',
  import.meta.url
)

test('알림 이력은 종류와 대상별로 하나만 두고 재시도 시각과 발송 결과를 상태에 맞게 제한한다', {
  skip: port === undefined
}, async (t) => {
  const databasePort = Number(port)
  const client = createDatabaseClient({
    host: '127.0.0.1',
    port: databasePort,
    database: 'maintenance_test',
    username: 'maintenance_test',
    password: 'synthetic'
  })

  t.after(() => client.$disconnect())

  const sql = await readFile(migration, 'utf8')
  await client.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('CREATE SCHEMA notifications_migration')
    await tx.$executeRawUnsafe('SET LOCAL search_path TO notifications_migration')
    for (const statement of sql.split(';').map((part) => part.trim())) {
      if (statement && statement !== 'BEGIN' && statement !== 'COMMIT') {
        await tx.$executeRawUnsafe(statement)
      }
    }

    await tx.$executeRaw`
      INSERT INTO dnf_notifications (kind, target_key, content) VALUES ('maintenance', '123:a', '점검')`
    assert.deepEqual(await tx.$queryRaw`SELECT status, attempt_count FROM dnf_notifications`, [
      { status: 'pending', attempt_count: 0 }
    ])
    assert.equal(
      await tx.$executeRaw`
      INSERT INTO dnf_notifications (kind, target_key, content)
      VALUES ('maintenance', '123:a', '중복'), ('maintenance', '123:b', '연장'), ('news_link', 'url', '행사')
      ON CONFLICT (kind, target_key) DO NOTHING`,
      2
    )

    for (const change of [
      "status = 'sent', sent_at = now()",
      "status = 'sent', discord_message_id = '123'",
      "status = 'retry'",
      "status = 'rate_limited'",
      'next_retry_at = now()',
      "status = 'sending', discord_message_id = '123'",
      "status = 'unknown'",
      "kind = 'unknown'",
      'attempt_count = -1'
    ]) {
      await tx.$executeRawUnsafe(`
        DO $$
        BEGIN
          UPDATE dnf_notifications SET ${change} WHERE target_key = '123:a';
          RAISE EXCEPTION 'Expected check_violation';
        EXCEPTION WHEN check_violation THEN NULL;
        END $$`)
    }

    await tx.$executeRaw`UPDATE dnf_notifications SET status = 'retry', next_retry_at = now()`
    await tx.$executeRaw`UPDATE dnf_notifications SET status = 'sent', sent_at = now(),
      discord_message_id = '123', next_retry_at = NULL`
    await tx.$executeRawUnsafe('DROP TABLE dnf_notifications')
    await tx.$executeRawUnsafe('DROP SCHEMA notifications_migration')
  })
})

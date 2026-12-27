import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabaseClient } from '../dist/index.js'

const port = process.env.DFRAGON_TEST_MAINTENANCE_PORT
const migration = new URL(
  '../prisma/migrations/20261227010000_add_dnf_news_links/migration.sql',
  import.meta.url
)

test('기존 일정의 종료 확인 시각은 비어 있고 링크의 URL 중복, 잘못된 출처와 시간 역전을 거부한다', {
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

  const previous = await readFile(
    new URL('../20261227000000_add_dnf_maintenance_windows/migration.sql', migration),
    'utf8'
  )

  const definition = previous.slice(
    previous.indexOf('CREATE TABLE'),
    previous.lastIndexOf('COMMIT;')
  )
  const sql = await readFile(migration, 'utf8')
  await client.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('CREATE SCHEMA news_migration')
    await tx.$executeRawUnsafe('SET LOCAL search_path TO news_migration')
    await tx.$executeRawUnsafe(definition)
    await tx.$executeRaw`
      INSERT INTO dnf_maintenance_windows
        (notice_id, notice_url, title, kind, scope, starts_at, ends_at, parse_status, source_hash, checked_at, updated_at)
      VALUES ('123', 'https://df.nexon.com/community/news/notice/123', '점검', 'regular', 'all',
        now(), now() + interval '2 hours', 'parsed', 'original', now(), now())`
    const [original] = await tx.$queryRaw`SELECT * FROM dnf_maintenance_windows`

    for (const statement of sql.split(';').map((part) => part.trim())) {
      if (statement && statement !== 'BEGIN' && statement !== 'COMMIT') {
        await tx.$executeRawUnsafe(statement)
      }
    }

    assert.deepEqual(await tx.$queryRaw`SELECT * FROM dnf_maintenance_windows`, [
      { ...original, news_confirmed_at: null }
    ])
    await tx.$executeRaw`
      INSERT INTO dnf_news_links VALUES ('https://df.nexon.com/pg/a', 'event', '행사', now(), now(), NULL)`
    assert.deepEqual(
      await tx.$queryRaw`
      SELECT pg_get_constraintdef(oid) AS key FROM pg_constraint
      WHERE conrelid = 'dnf_news_links'::regclass AND contype = 'p'`,
      [{ key: 'PRIMARY KEY (normalized_url)' }]
    )
    assert.equal(
      await tx.$executeRaw`UPDATE dnf_news_links SET last_seen_at = now() + interval '1 minute'`,
      1
    )
    await tx.$executeRawUnsafe(`
      DO $$
      BEGIN
        BEGIN
          INSERT INTO dnf_news_links VALUES ('https://df.nexon.com/pg/a', 'seriashop', '새 제목', now(), now(), '123');
          RAISE EXCEPTION 'Expected unique_violation';
        EXCEPTION WHEN unique_violation THEN NULL;
        END;
        BEGIN
          UPDATE dnf_news_links SET source = 'unknown';
          RAISE EXCEPTION 'Expected check_violation';
        EXCEPTION WHEN check_violation THEN NULL;
        END;
        BEGIN
          UPDATE dnf_news_links SET last_seen_at = now() - interval '1 second';
          RAISE EXCEPTION 'Expected check_violation';
        EXCEPTION WHEN check_violation THEN NULL;
        END;
      END $$`)
    await tx.$executeRawUnsafe('DROP TABLE dnf_news_links')
    await tx.$executeRawUnsafe('ALTER TABLE dnf_maintenance_windows DROP COLUMN news_confirmed_at')
    assert.deepEqual(await tx.$queryRaw`SELECT * FROM dnf_maintenance_windows`, [original])
    await tx.$executeRawUnsafe('DROP TABLE dnf_maintenance_windows')
    await tx.$executeRawUnsafe('DROP SCHEMA news_migration')
  })
})

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabaseClient } from '../dist/index.js'

const port = process.env.DFRAGON_TEST_MAINTENANCE_PORT
const migration = new URL(
  '../prisma/migrations/20261227000000_add_dnf_maintenance_windows/migration.sql',
  import.meta.url
)

test('점검 일정은 공지별로 한 행만 두고 확정 전에는 시간을 비우며 종료가 시작보다 늦어야 한다', {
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
  const definition = sql.slice(sql.indexOf('CREATE TABLE'), sql.lastIndexOf('COMMIT;'))

  await client.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('CREATE SCHEMA maintenance_migration')
    await tx.$executeRawUnsafe('SET LOCAL search_path TO maintenance_migration')
    await tx.$executeRawUnsafe(definition)
    await tx.$executeRaw`
      INSERT INTO dnf_maintenance_windows
        (notice_id, notice_url, title, scope, parse_status, source_hash, checked_at, updated_at)
      VALUES ('123', 'https://df.nexon.com/community/news/notice/123', '점검 안내',
              'unknown', 'unparsed', 'initial', now(), now())`
    await tx.$executeRawUnsafe(`
      DO $$
      BEGIN
        BEGIN
          INSERT INTO dnf_maintenance_windows
            (notice_id, notice_url, title, kind, scope, starts_at, ends_at, parse_status,
             source_hash, published_at, checked_at, updated_at)
          VALUES ('123', 'https://df.nexon.com/community/news/notice/123?categoryType=1',
                  '정기점검 안내', 'regular', 'all', now(), now() + interval '1 hour',
                  'parsed', 'updated', now(), now() + interval '1 minute', now() + interval '1 minute');
          RAISE EXCEPTION 'Expected unique_violation';
        EXCEPTION WHEN unique_violation THEN NULL;
        END;
        BEGIN
          UPDATE dnf_maintenance_windows SET starts_at = now();
          RAISE EXCEPTION 'Expected check_violation';
        EXCEPTION WHEN check_violation THEN NULL;
        END;
        BEGIN
          UPDATE dnf_maintenance_windows SET kind = 'regular', scope = 'all',
            parse_status = 'parsed', starts_at = now(), ends_at = now();
          RAISE EXCEPTION 'Expected check_violation';
        EXCEPTION WHEN check_violation THEN NULL;
        END;
        BEGIN
          UPDATE dnf_maintenance_windows SET kind = 'regular', scope = 'all',
            parse_status = 'parsed', starts_at = now(), ends_at = now() - interval '1 hour';
          RAISE EXCEPTION 'Expected check_violation';
        EXCEPTION WHEN check_violation THEN NULL;
        END;
      END $$`)

    const updated = await tx.$executeRaw`
      UPDATE dnf_maintenance_windows SET kind = 'regular', scope = 'all',
        parse_status = 'parsed', starts_at = now(), ends_at = now() + interval '1 hour'`
    assert.equal(updated, 1)
    await tx.$executeRawUnsafe('DROP TABLE dnf_maintenance_windows')
    await tx.$executeRawUnsafe('DROP SCHEMA maintenance_migration')
  })
})

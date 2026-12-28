import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabaseClient } from '../dist/index.js'

const port = process.env.WORLD_BOSS_RANKINGS_TEST_PORT
const migration = new URL(
  '../prisma/migrations/20261229160000_add_world_boss_rankings/migration.sql',
  import.meta.url
)

test('월드보스 랭킹은 목요일 기준 주차와 직업, 전직, 순위 조합마다 한 행을 허용한다', {
  skip: !port
}, async (t) => {
  const databasePort = Number(port)
  const client = createDatabaseClient({
    host: '127.0.0.1',
    port: databasePort,
    database: 'world_boss_test',
    username: 'synthetic',
    password: 'synthetic'
  })
  t.after(() => client.$disconnect())

  const sql = await readFile(migration, 'utf8')
  const definition = sql.slice(sql.indexOf('CREATE TABLE'), sql.lastIndexOf('COMMIT;'))

  await client.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('CREATE SCHEMA world_boss_migration')
    await tx.$executeRawUnsafe('SET LOCAL search_path TO world_boss_migration')
    await tx.$executeRawUnsafe('SET LOCAL plpgsql.check_asserts = on')
    for (const statement of definition.split(';')) {
      if (statement.trim()) {
        await tx.$executeRawUnsafe(statement)
      }
    }
    await tx.$executeRawUnsafe(`
      DO $$
      BEGIN
        IF EXISTS (SELECT FROM world_boss_rankings) THEN
          RAISE EXCEPTION 'Expected an empty world_boss_rankings table';
        END IF;

        INSERT INTO world_boss_rankings (week_start, job_name, job_grow_name, rank, score, server_id, character_name)
        VALUES
          ('2026-12-24', '합성직업', '합성전직 A', 1, 5000000000, 'cain', '합성캐릭터'),
          ('2026-12-24', '합성직업', '합성전직 A', 2, 200, 'prey', '합성캐릭터2'),
          ('2026-12-24', '다른직업', '합성전직 A', 1, 100, 'cain', '합성캐릭터'),
          ('2026-12-24', '합성직업', '합성전직 B', 1, 100, 'cain', '합성캐릭터'),
          ('2026-12-31', '합성직업', '합성전직 A', 1, 100, 'cain', '합성캐릭터');

        ASSERT (SELECT MAX(score) FROM world_boss_rankings) = 5000000000;
        ASSERT (SELECT COUNT(*) FROM world_boss_rankings) = 5;
        ASSERT (SELECT pg_get_indexdef('world_boss_rankings_week_score_idx'::regclass)) LIKE
          '%(week_start, score DESC, rank, job_name, job_grow_name, server_id, character_name)';

        BEGIN
          INSERT INTO world_boss_rankings (week_start, job_name, job_grow_name, rank, score, server_id, character_name)
          VALUES ('2026-12-24', '합성직업', '합성전직 A', 1, 200, 'prey', '다른합성캐릭터');
          RAISE EXCEPTION 'Duplicate weekly job rank was accepted';
        EXCEPTION WHEN unique_violation THEN
          NULL;
        END;

        BEGIN
          INSERT INTO world_boss_rankings (week_start, job_name, job_grow_name, rank, score, server_id, character_name)
          VALUES ('2026-12-25', '합성직업', '합성전직 A', 1, 100, 'cain', '합성캐릭터');
          RAISE EXCEPTION 'A week start other than Thursday was accepted';
        EXCEPTION WHEN check_violation THEN
          NULL;
        END;

        BEGIN
          INSERT INTO world_boss_rankings (week_start, job_name, job_grow_name, rank, score, server_id, character_name)
          VALUES ('2026-12-24', '합성직업', '합성전직 A', 0, 100, 'cain', '합성캐릭터');
          RAISE EXCEPTION 'A rank of zero was accepted';
        EXCEPTION WHEN check_violation THEN
          NULL;
        END;
      END
      $$;`)
    await tx.$executeRawUnsafe('DROP SCHEMA world_boss_migration CASCADE')
  })
})

import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const imageArguments = process.argv.slice(2)
const [imageReference, opsImageReference, workerImageReference] = imageArguments
if (
  imageArguments.length !== 3 ||
  imageArguments.some((reference) => reference.trim() === '' || reference.startsWith('-'))
) {
  process.stderr.write(
    'Usage: node container-database.mjs API_IMAGE_REFERENCE OPS_IMAGE_REFERENCE WORKER_IMAGE_REFERENCE\n'
  )
  process.exit(2)
}
// 운영 dfragon-db와 같은 PostgreSQL 18.6이다.
const postgresImage =
  'docker.io/library/postgres:18.6-trixie@sha256:4ef4dbc939d61acea57712655ddb4b4ab27419c913f94cca0cd57cb3ea3c2280'
const runtimeCheckPath = fileURLToPath(new URL('./container-runtime-check.mjs', import.meta.url))
const timelineCheckPath = fileURLToPath(new URL('./container-timeline-check.mjs', import.meta.url))
const timelineRequestServiceCheckPath = fileURLToPath(
  new URL('./container-timeline-request-service-check.mjs', import.meta.url)
)
const backfillCheckPath = fileURLToPath(new URL('./container-backfill-check.mjs', import.meta.url))
const seasonBackfillCheckPath = fileURLToPath(
  new URL('./container-season-backfill-check.mjs', import.meta.url)
)
const characterCheckPath = fileURLToPath(
  new URL('./container-character-check.mjs', import.meta.url)
)
const collectionCheckPath = fileURLToPath(
  new URL('./container-collection-check.mjs', import.meta.url)
)
const adventureOwnerPath = fileURLToPath(
  new URL('./container-adventure-owner.mjs', import.meta.url)
)
const adventureGuildCheckPath = fileURLToPath(
  new URL('./container-adventure-guild-check.mjs', import.meta.url)
)
const rankingStatsCheckPath = fileURLToPath(
  new URL('./container-ranking-stats-check.mjs', import.meta.url)
)
const skillStyleCheckPath = fileURLToPath(
  new URL('./container-skill-style-check.mjs', import.meta.url)
)
const skillAdoptionCheckPath = fileURLToPath(
  new URL('./container-skill-adoption-check.mjs', import.meta.url)
)
const maleCrusaderRoleCheckPath = fileURLToPath(
  new URL('./container-male-crusader-role-check.mjs', import.meta.url)
)
const statsSnapshotCheckPath = fileURLToPath(
  new URL('./container-stats-snapshot-check.mjs', import.meta.url)
)
const setAdoptionCheckPath = fileURLToPath(
  new URL('./container-set-adoption-check.mjs', import.meta.url)
)
const itemAdoptionCheckPath = fileURLToPath(
  new URL('./container-item-adoption-check.mjs', import.meta.url)
)
const equipmentAdoptionCheckPath = fileURLToPath(
  new URL('./container-equipment-adoption-check.mjs', import.meta.url)
)
const contentClearCheckPath = fileURLToPath(
  new URL('./container-content-clear-check.mjs', import.meta.url)
)
const contentClearStoredCheckPath = fileURLToPath(
  new URL('./container-content-clear-stored-check.mjs', import.meta.url)
)
const opsCheckPath = fileURLToPath(new URL('./container-ops-check.mjs', import.meta.url))
const timelineSyncRequestCheckPath = fileURLToPath(
  new URL('./container-timeline-sync-request-check.mjs', import.meta.url)
)
const workerNeoplePath = fileURLToPath(new URL('./container-worker-neople.mjs', import.meta.url))
const failingMigrationPath = fileURLToPath(new URL('./failing-migration', import.meta.url))
const collectorFailurePattern = /"CHARACTER_COLLECTOR_FAILED"/
const pgcryptoPermissionDeniedPattern = /permission denied to create extension "pgcrypto"/

const runId = `apidb${randomUUID().replaceAll('-', '')}`
const networkName = `dfragon-db-test-${runId}`
const postgresName = `dfragon-db-test-${runId}-postgres`
const apiNames = [1, 2].map((index) => `dfragon-db-test-${runId}-api-${index}`)
const failureName = `dfragon-db-test-${runId}-failure`
const collectorName = `dfragon-db-test-${runId}-collector`
const opsName = `dfragon-db-test-${runId}-ops`
const workerCheckName = `dfragon-db-test-${runId}-worker-check`
const labelKey = 'com.dfragon.image-test.run'
const label = `${labelKey}=${runId}`
// Podman CLI가 쓰는 변수만 넘기고 상위 프로세스의 credential은 넘기지 않는다.
const podmanEnvironment = Object.fromEntries(
  [
    'PATH',
    'HOME',
    'TMPDIR',
    'XDG_RUNTIME_DIR',
    'XDG_CONFIG_HOME',
    'XDG_DATA_HOME',
    'CONTAINER_HOST',
    'CONTAINER_CONNECTION',
    'CONTAINERS_CONF'
  ]
    .filter((name) => process.env[name] !== undefined)
    .map((name) => [name, process.env[name]])
)
let stage = 'image verification'
let directory
let networkCreated = false

function podman(args, { allowFailure = false, timeout = 60_000 } = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      'podman',
      args,
      { env: podmanEnvironment, timeout, killSignal: 'SIGKILL' },
      (error, stdout, stderr) => {
        const code = error == null ? 0 : (error.code ?? 1)
        const signal = error?.signal ?? null
        const failed = code !== 0 || signal !== null
        if (failed && (!allowFailure || typeof code !== 'number' || signal !== null)) {
          reject(new Error(`Podman command failed: ${args[0]}`))

          return
        }
        resolve({ code, signal, stdout, stderr })
      }
    )
  })
}

async function removeOwned(name) {
  const names = await podman([
    'container',
    'ls',
    '--all',
    '--filter',
    `name=^${name}$`,
    '--format',
    '{{.Names}}'
  ])
  if (names.stdout.trim() === '') {
    return
  }
  const owner = await podman([
    'container',
    'inspect',
    name,
    '--format',
    `{{ index .Config.Labels "${labelKey}" }}`
  ])
  assert.equal(owner.stdout.trim(), runId)
  await podman(['rm', '--force', name])
}

function psql(sql) {
  return podman([
    'exec',
    postgresName,
    'psql',
    '--host=127.0.0.1',
    '--username=postgres',
    '--dbname=dfragon',
    '--no-psqlrc',
    '--tuples-only',
    '--no-align',
    '--set=ON_ERROR_STOP=1',
    '--command',
    sql
  ])
}

try {
  const [metadata] = JSON.parse((await podman(['image', 'inspect', imageReference])).stdout)
  const imageId = metadata.Id
  const [opsMetadata] = JSON.parse((await podman(['image', 'inspect', opsImageReference])).stdout)
  const opsImageId = opsMetadata.Id
  const [workerMetadata] = JSON.parse(
    (await podman(['image', 'inspect', workerImageReference])).stdout
  )
  const workerImageId = workerMetadata.Id
  process.stdout.write(`Disposable api database test: ${runId}\n`)

  stage = 'PostgreSQL startup'
  await podman(['pull', '--quiet', postgresImage], { timeout: 600_000 })
  await podman(['network', 'create', '--internal', '--label', label, networkName])
  networkCreated = true
  // 합성 비밀번호이며 실제 credential이 아니다.
  const superuserPassword = randomBytes(24).toString('hex')
  const apiPassword = randomBytes(24).toString('hex')
  await podman([
    'run',
    '--detach',
    '--name',
    postgresName,
    '--label',
    label,
    '--network',
    networkName,
    '--tmpfs',
    '/var/lib/postgresql',
    '--env',
    `POSTGRES_PASSWORD=${superuserPassword}`,
    '--env',
    'POSTGRES_DB=dfragon',
    postgresImage
  ])
  // 초기화 중의 임시 서버는 TCP를 열지 않으므로 127.0.0.1 접속이 되면 초기화가 끝난 것이다.
  let ready = false
  for (let attempt = 0; attempt < 120 && !ready; attempt++) {
    ready = (await psql('SELECT 1').catch(() => undefined)) !== undefined
    if (!ready) {
      await setTimeout(500)
    }
  }
  assert(ready)

  stage = 'max fame migration backfill'
  const maxFameMigration = await readFile(
    new URL(
      '../../../packages/database/prisma/migrations/20261111120000_add_character_max_fame/migration.sql',
      import.meta.url
    ),
    'utf8'
  )
  assert.equal(
    (
      await psql(
        `CREATE TEMP TABLE characters (fame integer); INSERT INTO characters VALUES (61234), (0), (NULL); ${maxFameMigration} SELECT count(*) FROM characters WHERE max_fame IS DISTINCT FROM fame`
      )
    ).stdout
      .trim()
      .split('\n')
      .at(-1),
    '0'
  )

  stage = 'content clear reopen migration'
  const reopenMigration = await readFile(
    new URL(
      '../../../packages/database/prisma/migrations/20261111180000_reopen_content_clear_weeks/migration.sql',
      import.meta.url
    ),
    'utf8'
  )
  assert.equal(
    (
      await psql(
        `CREATE TEMP TABLE content_clear_populations (closed boolean); INSERT INTO content_clear_populations VALUES (true), (false); CREATE TEMP TABLE content_clear_collections (started_at timestamptz); INSERT INTO content_clear_collections VALUES (now()); ${reopenMigration} SELECT (SELECT count(*) FROM content_clear_populations WHERE closed) || '/' || (SELECT count(*) FROM content_clear_populations) || '/' || (SELECT count(*) FROM content_clear_collections)`
      )
    ).stdout
      .trim()
      .split('\n')
      .at(-1),
    '0/2/0'
  )

  stage = 'character score job migration backfill'
  const scoreJobMigration = await readFile(
    new URL(
      '../../../packages/database/prisma/migrations/20261119180000_add_character_score_jobs/migration.sql',
      import.meta.url
    ),
    'utf8'
  )
  assert.equal(
    (
      await psql(
        [
          'CREATE TEMP TABLE characters (server_id text, character_id text, job_id text, job_grow_id text)',
          "INSERT INTO characters VALUES ('cain', 'scored', 'job-a', 'grow-a'), ('siroco', 'scored', 'job-b', 'grow-b'), ('cain', 'no-job', NULL, NULL)",
          'CREATE TEMP TABLE character_scores (server_id text, character_id text, kind text, score integer)',
          "INSERT INTO character_scores VALUES ('cain', 'scored', 'equipment', 1), ('siroco', 'scored', 'buff', 2), ('cain', 'no-job', 'equipment', 3)",
          scoreJobMigration,
          "SELECT string_agg(server_id || '/' || character_id || ':' || coalesce(job_id, '-') || ':' || coalesce(job_grow_id, '-'), ',' ORDER BY server_id, character_id) FROM character_scores"
        ].join(';\n')
      )
    ).stdout
      .trim()
      .split('\n')
      .at(-1)
      .trim(),
    'cain/no-job:-:-,cain/scored:job-a:grow-a,siroco/scored:job-b:grow-b'
  )

  stage = 'timeline synced from migration backfill'
  const syncedFromMigration = await readFile(
    new URL(
      '../../../packages/database/prisma/migrations/20261201120000_add_timeline_synced_from/migration.sql',
      import.meta.url
    ),
    'utf8'
  )
  assert.equal(
    (
      await psql(
        [
          'CREATE TEMP TABLE timeline_sync_state (character_id text, synced_until timestamptz(3))',
          "INSERT INTO timeline_sync_state VALUES ('synced', '2026-11-30 12:00:00+09'), ('never-synced', NULL)",
          syncedFromMigration,
          "SELECT string_agg(character_id || ':' || coalesce(to_char(synced_from AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD HH24:MI'), '-'), ',' ORDER BY character_id) FROM timeline_sync_state"
        ].join(';\n')
      )
    ).stdout
      .trim()
      .split('\n')
      .at(-1)
      .trim(),
    'never-synced:-,synced:2025-01-09 06:00'
  )

  stage = 'API role with public schema ownership only'
  await psql(
    [
      `CREATE ROLE dfragon_api LOGIN PASSWORD '${apiPassword}'`,
      'REVOKE CREATE ON DATABASE dfragon FROM PUBLIC',
      'ALTER SCHEMA public OWNER TO dfragon_api'
    ].join('; ')
  )

  directory = await mkdtemp(join(tmpdir(), 'dfragon-db-image-'))
  await writeFile(join(directory, 'neople_api_key'), randomBytes(32).toString('base64url'), {
    mode: 0o444
  })
  // 끝 줄바꿈이 있는 운영 secret 파일도 그대로 읽는지 확인한다.
  await writeFile(join(directory, 'db_password'), `${apiPassword}\n`, { mode: 0o444 })
  await writeFile(join(directory, 'wrong_db_password'), 'wrong-synthetic-password', {
    mode: 0o444
  })
  const runtimeOptions = [
    '--platform',
    `${metadata.Os}/${metadata.Architecture}${metadata.Variant ? `/${metadata.Variant}` : ''}`,
    '--label',
    label,
    '--network',
    networkName,
    '--read-only',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges',
    '--tmpfs',
    '/tmp:size=16m,mode=1777',
    '--env',
    'NEOPLE_BUDGET_DB_HOST=127.0.0.1',
    '--env',
    'NEOPLE_BUDGET_DB_PORT=1',
    '--env',
    'NEOPLE_BUDGET_DB_PASSWORD=synthetic',
    '--env',
    'NEOPLE_BUDGET_SIGNAL_DIR=/tmp/budget',
    '--init',
    '--env',
    'PORT=3000',
    '--mount',
    `type=bind,source=${join(directory, 'neople_api_key')},target=/run/secrets/neople_api_key,readonly`
  ]
  const databaseEnvironment = [
    '--env',
    `DB_HOST=${postgresName}`,
    '--env',
    'DB_PORT=5432',
    '--env',
    'DB_NAME=dfragon',
    '--env',
    'DB_USERNAME=dfragon_api'
  ]
  const workerOptions = [
    '--platform',
    `${workerMetadata.Os}/${workerMetadata.Architecture}${workerMetadata.Variant ? `/${workerMetadata.Variant}` : ''}`,
    '--label',
    label,
    '--read-only',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges',
    '--tmpfs',
    '/tmp:size=16m,mode=1777',
    '--init',
    ...databaseEnvironment,
    '--mount',
    `type=bind,source=${join(directory, 'db_password')},target=/run/secrets/db_password,readonly`
  ]
  // worker 코드를 쓰는 검사는 worker 이미지에서 돌리고, API 경로도 부르는 검사가 있어 API 컨테이너의 network namespace에 붙인다.
  const runWorkerCheck = (checkPath) => {
    const target = `/app/${basename(checkPath)}`

    return podman([
      'run',
      '--rm',
      '--name',
      workerCheckName,
      ...workerOptions,
      '--network',
      `container:${apiNames[0]}`,
      '--mount',
      `type=bind,source=${checkPath},target=${target},readonly`,
      workerImageId,
      'node',
      target
    ])
  }

  stage = 'migration waits for the advisory lock'
  // Prisma migrate가 PostgreSQL에서 잡는 advisory lock key다. 10초 안에 얻지 못하면 실패한다.
  const migrationLock = 'pg_advisory_lock(72707369)'
  const advisoryLockCount = async (granted) =>
    Number(
      (
        await psql(
          `SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND granted = ${granted}`
        )
      ).stdout.trim()
    )
  const waitFor = async (condition) => {
    for (let attempt = 0; attempt < 120; attempt++) {
      if (await condition()) {
        return
      }
      await setTimeout(500)
    }
    assert.fail('condition not reached')
  }
  // 다른 인스턴스가 migration 중인 상황을 만들려고 테스트 연결이 먼저 lock을 잡아 둔다.
  await podman([
    'exec',
    '--detach',
    postgresName,
    'psql',
    '--host=127.0.0.1',
    '--username=postgres',
    '--dbname=dfragon',
    '--command',
    `SELECT ${migrationLock}; SELECT pg_sleep(600)`
  ])
  await waitFor(async () => (await advisoryLockCount(true)) === 1)
  await Promise.all(
    apiNames.map((name) =>
      podman([
        'run',
        '--detach',
        '--name',
        name,
        ...runtimeOptions,
        ...databaseEnvironment,
        // 운영 app으로 옮긴 입력이 인프라에 남아 있어도 API는 무시하고 뜬다.
        '--env',
        'OPS_PORT=3001',
        '--mount',
        `type=bind,source=${join(directory, 'db_password')},target=/run/secrets/db_password,readonly`,
        '--mount',
        `type=bind,source=${runtimeCheckPath},target=/app/container-runtime-check.mjs,readonly`,
        '--mount',
        `type=bind,source=${timelineCheckPath},target=/app/container-timeline-check.mjs,readonly`,
        '--mount',
        `type=bind,source=${timelineRequestServiceCheckPath},target=/app/container-timeline-request-service-check.mjs,readonly`,
        '--mount',
        `type=bind,source=${backfillCheckPath},target=/app/container-backfill-check.mjs,readonly`,
        '--mount',
        `type=bind,source=${seasonBackfillCheckPath},target=/app/container-season-backfill-check.mjs,readonly`,
        '--mount',
        `type=bind,source=${characterCheckPath},target=/app/container-character-check.mjs,readonly`,
        '--mount',
        `type=bind,source=${collectionCheckPath},target=/app/container-collection-check.mjs,readonly`,
        '--mount',
        `type=bind,source=${adventureOwnerPath},target=/app/container-adventure-owner.mjs,readonly`,
        '--mount',
        `type=bind,source=${adventureGuildCheckPath},target=/app/container-adventure-guild-check.mjs,readonly`,
        '--mount',
        `type=bind,source=${skillStyleCheckPath},target=/app/container-skill-style-check.mjs,readonly`,
        '--mount',
        `type=bind,source=${skillAdoptionCheckPath},target=/app/container-skill-adoption-check.mjs,readonly`,
        '--mount',
        `type=bind,source=${maleCrusaderRoleCheckPath},target=/app/container-male-crusader-role-check.mjs,readonly`,
        '--mount',
        `type=bind,source=${contentClearCheckPath},target=/app/container-content-clear-check.mjs,readonly`,
        '--mount',
        `type=bind,source=${contentClearStoredCheckPath},target=/app/container-content-clear-stored-check.mjs,readonly`,
        imageId
      ])
    )
  )
  await waitFor(async () => (await advisoryLockCount(false)) === apiNames.length)
  assert.equal(
    (await psql("SELECT to_regclass('public._prisma_migrations') IS NULL")).stdout.trim(),
    't'
  )
  await psql(
    "SELECT pg_terminate_backend(pid) FROM pg_locks WHERE locktype = 'advisory' AND granted"
  )
  stage = 'HTTP after migration'
  await Promise.all(
    apiNames.map((name) => podman(['exec', name, 'node', '/app/container-runtime-check.mjs']))
  )
  stage = 'migration history table'
  assert.equal(
    (
      await psql(
        "SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = to_regclass('public._prisma_migrations')"
      )
    ).stdout.trim(),
    'dfragon_api'
  )
  const migrationNames = (
    await readdir(new URL('../../../packages/database/prisma/migrations/', import.meta.url), {
      withFileTypes: true
    })
  )
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()

  assert.equal(
    (
      await psql(
        'SELECT string_agg(migration_name, \',\' ORDER BY migration_name COLLATE "C") FROM _prisma_migrations WHERE finished_at IS NOT NULL'
      )
    ).stdout.trim(),
    migrationNames.join(',')
  )
  assert.equal(
    (await psql("SELECT count(*) FROM pg_locks WHERE locktype = 'advisory'")).stdout.trim(),
    '0'
  )

  stage = 'timeline sync request table'
  assert.equal(
    (
      await psql(
        "SELECT count(*) FROM characters WHERE server_id = 'cain' AND character_id = 'timeline-request-probe'"
      )
    ).stdout.trim(),
    '0'
  )
  await psql(
    "INSERT INTO timeline_sync_requests (kind, server_id, character_id) VALUES ('sync', 'cain', 'timeline-request-probe')"
  )
  assert.equal(
    (
      await psql(
        "SELECT season_id, awaited_at IS NULL, started_at IS NULL FROM timeline_sync_requests WHERE kind = 'sync' AND server_id = 'cain' AND character_id = 'timeline-request-probe'"
      )
    ).stdout.trim(),
    '0|t|t'
  )
  await assert.rejects(
    psql(
      "INSERT INTO timeline_sync_requests (kind, server_id, character_id, season_id) VALUES ('sync', 'cain', 'timeline-request-probe', 0)"
    )
  )
  await assert.rejects(
    psql(
      "INSERT INTO timeline_sync_requests (kind, server_id, character_id) VALUES ('unknown', 'cain', 'timeline-request-probe')"
    )
  )
  assert.equal(
    (
      await psql(
        "SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'timeline_sync_requests' AND indexname = 'timeline_sync_requests_pending_idx'"
      )
    ).stdout.trim(),
    'CREATE INDEX timeline_sync_requests_pending_idx ON public.timeline_sync_requests USING btree (kind, ((awaited_at IS NULL)), requested_at) WHERE (started_at IS NULL)'
  )
  await psql(
    "DELETE FROM timeline_sync_requests WHERE server_id = 'cain' AND character_id = 'timeline-request-probe'"
  )
  await runWorkerCheck(timelineSyncRequestCheckPath)

  stage = 'lab item and auction price tables'
  await psql(
    "INSERT INTO lab_items (category, role, tier, item_name) VALUES ('WEAPON', 'dealer', '종결', '합성 검증 카드'), ('WEAPON', 'buffer', '종결', '합성 검증 카드')"
  )
  assert.equal(
    (
      await psql(
        "SELECT count(*), count(DISTINCT id), bool_and(created_at IS NOT NULL) FROM lab_items WHERE item_name = '합성 검증 카드'"
      )
    ).stdout.trim(),
    '2|2|t'
  )
  await assert.rejects(
    psql(
      "INSERT INTO lab_items (category, role, tier, item_name) VALUES ('WEAPON', 'dealer', '종결', '합성 검증 카드')"
    )
  )
  await psql(
    "INSERT INTO auction_prices (item_name, checked_at) VALUES ('합성 검증 카드', now()), ('합성 검증 칭호', now())"
  )
  await psql(
    "UPDATE auction_prices SET item_id = 'synthetic-item', item_rarity = '에픽', unit_price = 3000000000 WHERE item_name = '합성 검증 칭호'"
  )
  assert.equal(
    (
      await psql(
        "SELECT item_name, coalesce(item_id, '-'), coalesce(item_rarity, '-'), coalesce(unit_price::text, '-') FROM auction_prices WHERE item_name LIKE '합성 검증 %' ORDER BY unit_price NULLS FIRST"
      )
    ).stdout.trim(),
    '합성 검증 카드|-|-|-\n합성 검증 칭호|synthetic-item|에픽|3000000000'
  )
  await assert.rejects(
    psql("INSERT INTO auction_prices (item_name, checked_at) VALUES ('합성 검증 카드', now())")
  )
  await assert.rejects(psql("INSERT INTO auction_prices (item_name) VALUES ('합성 검증 오라')"))
  await psql("DELETE FROM lab_items WHERE item_name = '합성 검증 카드'")
  await psql("DELETE FROM auction_prices WHERE item_name LIKE '합성 검증 %'")

  stage = 'lab currency cost'
  const currencyId = (
    await psql(
      "WITH inserted AS (INSERT INTO lab_currencies (name, icon, icon_content_type) VALUES ('합성 검증 재화', '\\x89504e47'::bytea, 'image/png') RETURNING id) SELECT id FROM inserted"
    )
  ).stdout.trim()
  await assert.rejects(
    psql(
      "INSERT INTO lab_currencies (name, icon, icon_content_type) VALUES ('합성 검증 재화', '\\x00'::bytea, 'image/png')"
    )
  )
  await psql(
    `INSERT INTO lab_items (category, role, tier, item_name, currency_id, currency_count) VALUES ('WEAPON', 'dealer', '준종결', '합성 검증 보주', ${currencyId}, 5)`
  )
  assert.equal(
    (
      await psql(
        "SELECT i.currency_count, c.name, c.icon_content_type, length(c.icon), c.updated_at IS NOT NULL, c.description IS NULL FROM lab_items i JOIN lab_currencies c ON c.id = i.currency_id WHERE i.item_name = '합성 검증 보주'"
      )
    ).stdout.trim(),
    '5|합성 검증 재화|image/png|4|t|t'
  )
  await psql(`UPDATE lab_currencies SET description = '합성 검증 설명' WHERE id = ${currencyId}`)
  assert.equal(
    (await psql(`SELECT description FROM lab_currencies WHERE id = ${currencyId}`)).stdout.trim(),
    '합성 검증 설명'
  )
  for (const cost of [`${currencyId}, NULL`, 'NULL, 5', `${currencyId}, 0`, '-1, 5']) {
    await assert.rejects(
      psql(
        `INSERT INTO lab_items (category, role, tier, item_name, currency_id, currency_count) VALUES ('WEAPON', 'dealer', '종결', '합성 검증 비용', ${cost})`
      )
    )
  }
  await assert.rejects(psql(`DELETE FROM lab_currencies WHERE id = ${currencyId}`))
  await psql("DELETE FROM lab_items WHERE item_name = '합성 검증 보주'")
  await psql(`DELETE FROM lab_currencies WHERE id = ${currencyId}`)

  stage = 'lab item details'
  await psql(
    "INSERT INTO lab_item_details (item_name, description, item_rarity) VALUES ('합성 검증 상자', '합성 검증 설명', '유니크')"
  )
  assert.equal(
    (
      await psql(
        "SELECT icon IS NULL, icon_content_type IS NULL, description, item_rarity, updated_at IS NOT NULL FROM lab_item_details WHERE item_name = '합성 검증 상자'"
      )
    ).stdout.trim(),
    't|t|합성 검증 설명|유니크|t'
  )
  assert.equal(
    (
      await psql(
        "SELECT item_type_detail IS NULL, available_level IS NULL, fame IS NULL, card IS NULL FROM lab_item_details WHERE item_name = '합성 검증 상자'"
      )
    ).stdout.trim(),
    't|t|t|t'
  )
  await psql(
    `UPDATE lab_item_details SET item_type_detail = '합성 재료', available_level = 115, fame = 232, card = '{"slots":["상의"],"enchants":[]}' WHERE item_name = '합성 검증 상자'`
  )
  await assert.rejects(
    psql("UPDATE lab_item_details SET available_level = 0 WHERE item_name = '합성 검증 상자'")
  )
  await assert.rejects(
    psql("UPDATE lab_item_details SET fame = 0 WHERE item_name = '합성 검증 상자'")
  )
  await assert.rejects(
    psql("UPDATE lab_item_details SET card = '[]' WHERE item_name = '합성 검증 상자'")
  )
  await psql(
    "UPDATE lab_item_details SET icon = '\\x89504e47'::bytea, icon_content_type = 'image/png' WHERE item_name = '합성 검증 상자'"
  )
  await assert.rejects(psql("INSERT INTO lab_item_details (item_name) VALUES ('합성 검증 상자')"))
  await assert.rejects(
    psql("UPDATE lab_item_details SET icon = NULL WHERE item_name = '합성 검증 상자'")
  )
  await assert.rejects(
    psql(
      "INSERT INTO lab_item_details (item_name, icon_content_type) VALUES ('합성 검증 아이콘', 'image/png')"
    )
  )
  await psql("DELETE FROM lab_item_details WHERE item_name = '합성 검증 상자'")

  stage = 'lab candidates and auction price history'
  const insertCandidate = (name, kind, categories, roles) =>
    psql(
      `INSERT INTO lab_candidates (item_name, kind, categories, roles, options, buff_lines, version_id, source_item_id, imported_at) VALUES ('${name}', '${kind}', ARRAY[${categories}]::text[], ARRAY[${roles}]::text[], '[]', '[]', 'synthetic-version', 'synthetic-item', now())`
    )
  await insertCandidate('합성 검증 칭호', 'TITLE', "'TITLE'", "'all'")
  await insertCandidate('합성 검증 카드', 'ENCHANT', "'WEAPON', 'JACKET'", "'dealer', 'buffer'")
  assert.equal(
    (
      await psql(
        "SELECT item_name, array_length(categories, 1), icon IS NULL, card IS NULL FROM lab_candidates WHERE item_name LIKE '합성 검증 %' ORDER BY item_name"
      )
    ).stdout.trim(),
    '합성 검증 칭호|1|t|t\n합성 검증 카드|2|t|t'
  )
  for (const [kind, categories, roles] of [
    ['TITLE', "'CREATURE'", "'all'"],
    ['TITLE', "'TITLE', 'AURA'", "'all'"],
    ['AURA', "'AURA'", "'dealer'"],
    ['WEAPON', "'WEAPON'", "'all'"]
  ]) {
    await assert.rejects(insertCandidate('합성 검증 거부', kind, categories, roles))
  }
  await psql(
    `UPDATE lab_candidates SET icon = '\\x89504e47'::bytea, icon_content_type = 'image/png', card = '{"slots":["무기"],"enchants":[]}' WHERE item_name = '합성 검증 카드'`
  )
  assert.equal(
    (
      await psql(
        "SELECT icon_content_type, card->'slots'->>0 FROM lab_candidates WHERE item_name = '합성 검증 카드'"
      )
    ).stdout.trim(),
    'image/png|무기'
  )
  await assert.rejects(
    psql(
      "UPDATE lab_candidates SET icon_content_type = 'image/png' WHERE item_name = '합성 검증 칭호'"
    )
  )
  await assert.rejects(
    psql("UPDATE lab_candidates SET icon = '\\x89504e47'::bytea WHERE item_name = '합성 검증 칭호'")
  )
  await assert.rejects(
    psql("UPDATE lab_candidates SET options = '{}' WHERE item_name = '합성 검증 칭호'")
  )
  await assert.rejects(
    psql("UPDATE lab_candidates SET buff_lines = '{}' WHERE item_name = '합성 검증 칭호'")
  )
  await assert.rejects(
    psql("UPDATE lab_candidates SET card = '[]' WHERE item_name = '합성 검증 카드'")
  )
  await psql(
    "INSERT INTO auction_price_history (item_name, unit_price, checked_at) VALUES ('합성 검증 칭호', 1000, now()), ('합성 검증 칭호', NULL, now())"
  )
  assert.equal(
    (
      await psql(
        "SELECT count(DISTINCT id), count(*) FILTER (WHERE unit_price IS NULL) FROM auction_price_history WHERE item_name = '합성 검증 칭호'"
      )
    ).stdout.trim(),
    '2|1'
  )
  assert.equal(
    (
      await psql(
        "SELECT is_identity, identity_generation FROM information_schema.columns WHERE table_name = 'auction_price_history' AND column_name = 'id'"
      )
    ).stdout.trim(),
    'YES|ALWAYS'
  )
  await psql("DELETE FROM lab_candidates WHERE item_name LIKE '합성 검증 %'")
  await psql("DELETE FROM auction_price_history WHERE item_name LIKE '합성 검증 %'")

  stage = 'lab candidate wear counts'
  const insertWearCount = (name, slotId, count) =>
    psql(
      `INSERT INTO lab_candidate_wear_counts (item_name, slot_id, count, computed_at) VALUES ('${name}', '${slotId}', ${count}, now())`
    )
  await insertWearCount('합성 검증 칭호', 'TITLE', 3)
  await insertWearCount('합성 검증 칭호', 'CREATURE', 1)
  await insertWearCount('합성 검증 오라', 'AURORA', 2)
  assert.equal(
    (
      await psql(
        "SELECT string_agg(item_name || ':' || slot_id || ':' || count, ',' ORDER BY item_name, slot_id) FROM lab_candidate_wear_counts WHERE item_name LIKE '합성 검증 %'"
      )
    ).stdout.trim(),
    '합성 검증 오라:AURORA:2,합성 검증 칭호:CREATURE:1,합성 검증 칭호:TITLE:3'
  )
  for (const [name, slotId, count] of [
    ['합성 검증 칭호', 'TITLE', 5],
    ['합성 검증 무기', 'WEAPON', 1],
    ['합성 검증 거부', 'TITLE', 0]
  ]) {
    await assert.rejects(insertWearCount(name, slotId, count))
  }
  await psql("DELETE FROM lab_candidate_wear_counts WHERE item_name LIKE '합성 검증 %'")

  stage = 'lab candidate exclusions'
  const insertExclusion = (name) =>
    psql(`INSERT INTO lab_candidate_exclusions (item_name, excluded_at) VALUES ('${name}', now())`)
  await insertExclusion('합성 검증 제외')
  await assert.rejects(insertExclusion('합성 검증 제외'))
  await assert.rejects(
    psql("INSERT INTO lab_candidate_exclusions (item_name) VALUES ('합성 검증 시각 없음')")
  )
  assert.equal(
    (
      await psql("SELECT count(*) FROM lab_candidate_exclusions WHERE item_name LIKE '합성 검증 %'")
    ).stdout.trim(),
    '1'
  )
  await psql("DELETE FROM lab_candidate_exclusions WHERE item_name LIKE '합성 검증 %'")

  stage = 'timeline tables'
  assert.equal(
    (
      await psql(
        "SELECT string_agg(relid::text, ',' ORDER BY relid::text) FROM pg_partition_tree('timeline_items') WHERE isleaf"
      )
    ).stdout.trim(),
    'timeline_items_season_10,timeline_items_season_11,timeline_items_season_5,timeline_items_season_6,timeline_items_season_7,timeline_items_season_8,timeline_items_season_9'
  )
  assert.equal(
    (
      await psql("SELECT string_agg(id || ':' || name, ',' ORDER BY starts_at) FROM seasons")
    ).stdout.trim(),
    '5:마계,6:할렘,7:귀환,8:THE NEXT JOURNEY,9:선계,10:중천,11:천해천'
  )
  // 시즌마다 시작 분과 끝 분의 행이 그 시즌 partition에 들어가야 partition 사이에 빈틈과 경계 어긋남이 없다.
  const probeTimes = [
    '2017-09-21 00:00',
    '2018-08-09 05:59',
    '2018-08-09 06:00',
    '2020-01-09 05:59',
    '2020-01-09 06:00',
    '2022-03-17 05:59',
    '2022-03-17 06:00',
    '2023-09-14 05:59',
    '2023-09-14 06:00',
    '2025-01-09 05:59',
    '2025-01-09 06:00',
    '2026-03-26 05:59',
    '2026-03-26 06:00',
    '2099-01-01 00:00'
  ]
  const probeValues = probeTimes.map((time) => `'${time}+09'`).join(',')
  assert.equal(
    (
      await psql(
        `WITH probe AS (INSERT INTO timeline_items (server_id, character_id, code, occurred_at, name, data) SELECT 'cain', 'partition-probe', 401, time::timestamptz, 'probe', '{}' FROM unnest(ARRAY[${probeValues}]) AS time RETURNING occurred_at, tableoid::regclass AS partition) SELECT string_agg(partition::text, ',' ORDER BY occurred_at) FROM probe`
      )
    ).stdout.trim(),
    [5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11]
      .map((season) => `timeline_items_season_${season}`)
      .join(',')
  )
  await psql("DELETE FROM timeline_items WHERE character_id = 'partition-probe'")
  // Neople이 주지 않는 2017-09-21 전 행은 들어갈 partition이 없다.
  await assert.rejects(
    psql(
      "INSERT INTO timeline_items (server_id, character_id, code, occurred_at, name, data) VALUES ('cain', 'partition-probe', 401, '2017-09-20 23:59+09', 'probe', '{}')"
    )
  )
  // 교체 대상이 아닌 행이다. 다른 캐릭터의 같은 시각 행과 같은 캐릭터의 구간 밖 행이다.
  for (const table of ['timeline_events', 'timeline_items']) {
    await psql(
      `INSERT INTO ${table} (server_id, character_id, code, occurred_at, name, data) VALUES ('cain', 'other-character', 201, '2026-04-01 00:00+09', 'kept', '{}'), ('cain', 'synthetic-character', 201, '2026-04-01 00:01+09', 'kept', '{}')`
    )
  }
  const timelineRowCounts = async () =>
    (
      await psql(
        "SELECT (SELECT count(*) FROM timeline_events WHERE name <> 'kept'), (SELECT count(*) FROM timeline_items WHERE name <> 'kept'), (SELECT count(*) FROM timeline_events WHERE name = 'kept') + (SELECT count(*) FROM timeline_items WHERE name = 'kept')"
      )
    ).stdout.trim()
  const replaceTimeline = (copies) =>
    podman([
      'exec',
      '--env',
      'DB_PASSWORD_FILE=/run/secrets/db_password',
      apiNames[0],
      'node',
      '/app/container-timeline-check.mjs',
      String(copies)
    ])
  // 같은 내용의 두 행은 두 행으로 남고, 같은 구간을 다시 교체해도 늘지 않으며 다른 행은 지우지 않는다.
  for (const copies of [2, 2, 1]) {
    await replaceTimeline(copies)
    assert.equal(await timelineRowCounts(), `${copies}|${copies}|4`)
  }
  assert.equal(
    (
      await psql(
        "SELECT item_rarity, data->>'probe', data ?| array['itemId', 'itemName', 'itemRarity'] FROM timeline_items WHERE name <> 'kept'"
      )
    ).stdout.trim(),
    // 열로 꺼낸 itemId, itemName, itemRarity는 data에 다시 저장하지 않는다.
    '에픽|1|f'
  )

  stage = 'timeline replacement keeps the first synced start'
  const syncedFrom = async () =>
    (
      await psql(
        "SELECT to_char(synced_from AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') FROM timeline_sync_state WHERE character_id = 'synthetic-character'"
      )
    ).stdout.trim()
  assert.equal(await syncedFrom(), '2026-03-01 00:00')
  // 이미 받은 시작 시각은 다음 교체가 바꾸지 않는다.
  await psql(
    "UPDATE timeline_sync_state SET synced_from = '2025-01-09 06:00+09' WHERE character_id = 'synthetic-character'"
  )
  await replaceTimeline(1)
  assert.equal(await syncedFrom(), '2025-01-09 06:00')
  // 강화 백필이나 실패 기록이 먼저 만든 행처럼 시작 시각이 비어 있으면 교체한 구간의 시작으로 채운다.
  await psql(
    "UPDATE timeline_sync_state SET synced_from = NULL WHERE character_id = 'synthetic-character'"
  )
  await replaceTimeline(1)
  assert.equal(await syncedFrom(), '2026-03-01 00:00')

  stage = 'timeline replacement waits for the character lock'
  // 교체가 캐릭터 lock을 잡지 않으면 겹친 두 교체가 서로의 행을 지우지 못해 행이 두 번 들어간다.
  await podman([
    'exec',
    '--detach',
    postgresName,
    'psql',
    '--host=127.0.0.1',
    '--username=postgres',
    '--dbname=dfragon',
    '--command',
    "SELECT pg_advisory_lock(1175, hashtext('cain/synthetic-character')); SELECT pg_sleep(600)"
  ])
  await waitFor(async () => (await advisoryLockCount(true)) === 1)
  const overlappingReplacements = Promise.all([replaceTimeline(2), replaceTimeline(2)])
  await waitFor(async () => (await advisoryLockCount(false)) === 2)
  await psql(
    "SELECT pg_terminate_backend(pid) FROM pg_locks WHERE locktype = 'advisory' AND granted"
  )
  await overlappingReplacements
  assert.equal(await timelineRowCounts(), '2|2|4')
  assert.equal(
    (
      await psql("SELECT synced_until = '2026-04-01 00:00+09' FROM timeline_sync_state")
    ).stdout.trim(),
    't'
  )

  stage = 'enhancement backfill'
  // 백필 구간 안의 강화류가 아닌 행과 백필 구간 밖의 증폭 행은 남아야 한다.
  await psql(
    "INSERT INTO timeline_items (server_id, character_id, code, occurred_at, name, data) VALUES ('cain', 'synthetic-character', 505, '2020-01-01 00:00+09', 'kept-backfill', '{}'), ('cain', 'synthetic-character', 402, '2020-02-01 00:01+09', 'kept-backfill', '{}')"
  )
  const backfill = () =>
    podman([
      'exec',
      '--env',
      'DB_PASSWORD_FILE=/run/secrets/db_password',
      apiNames[0],
      'node',
      '/app/container-backfill-check.mjs'
    ])
  // 같은 구간을 다시 받아도 행이 늘지 않고, 정기 동기화 위치는 그대로다.
  for (let run = 0; run < 2; run++) {
    await backfill()
    assert.equal(
      (
        await psql(
          "SELECT tableoid::regclass, code, data->>'after' FROM timeline_items WHERE name = '아이템 증폭'"
        )
      ).stdout.trim(),
      'timeline_items_season_6|402|10'
    )
  }
  assert.equal(
    (await psql("SELECT count(*) FROM timeline_items WHERE name = 'kept-backfill'")).stdout.trim(),
    '2'
  )
  assert.equal(
    (
      await psql(
        "SELECT synced_until = '2026-04-01 00:00+09', enhancement_backfilled_until = '2020-02-01 00:00+09' FROM timeline_sync_state"
      )
    ).stdout.trim(),
    't|t'
  )

  stage = 'old season backfill'
  await podman([
    'exec',
    '--env',
    'DB_PASSWORD_FILE=/run/secrets/db_password',
    apiNames[0],
    'node',
    '/app/container-season-backfill-check.mjs'
  ])

  stage = 'timeline sync request service'
  await podman([
    'exec',
    '--env',
    'DB_PASSWORD_FILE=/run/secrets/db_password',
    apiNames[0],
    'node',
    '/app/container-timeline-request-service-check.mjs'
  ])

  stage = 'character and adventure'
  await podman([
    'exec',
    '--env',
    'DB_PASSWORD_FILE=/run/secrets/db_password',
    apiNames[0],
    'node',
    '/app/container-character-check.mjs'
  ])
  // 서버가 달라도 한 모험단이고, 모험단 이름이 바뀌어도 모험단 id는 그대로다.
  assert.equal(
    (
      await psql(
        "SELECT string_agg(c.server_id || ':' || c.character_name || ':' || a.name, ',' ORDER BY c.server_id), count(DISTINCT a.id), (SELECT count(*) FROM adventures) FROM characters c JOIN adventures a ON a.id = c.adventure_id"
      )
    ).stdout.trim(),
    'cain:합성A2:새모험단,siroco:합성B:새모험단|1|1'
  )

  stage = 'character collection queue'
  await podman([
    'exec',
    '--env',
    'DB_PASSWORD_FILE=/run/secrets/db_password',
    apiNames[0],
    'node',
    '/app/container-collection-check.mjs'
  ])
  assert.equal(
    (
      await psql(
        "SELECT string_agg(character_id || ':' || coalesce(failure, '-'), ',' ORDER BY character_id) FROM character_collection"
      )
    ).stdout.trim(),
    'collect-failed:neople-api,collect-no-basic:-,collect-schema:-'
  )
  assert.equal(
    (
      await psql(
        "SELECT c.level || ':' || c.job_grow_name || ':' || a.name || ':' || (c.basic_fetched_at IS NOT NULL) FROM characters c JOIN adventures a ON a.id = c.adventure_id WHERE c.character_id = 'collect-saved'"
      )
    ).stdout.trim(),
    '115:眞 웨펀마스터:합성수집모험단:true'
  )
  await psql('DELETE FROM character_collection')

  stage = 'adventure and guild reads'
  assert.equal(
    (
      await psql("SELECT indexdef FROM pg_indexes WHERE indexname = 'characters_guild_id_idx'")
    ).stdout.trim(),
    'CREATE INDEX characters_guild_id_idx ON public.characters USING btree (guild_id)'
  )
  await podman([
    'exec',
    '--env',
    'DB_PASSWORD_FILE=/run/secrets/db_password',
    apiNames[0],
    'node',
    '/app/container-adventure-guild-check.mjs'
  ])

  stage = 'skill adoption snapshot table'
  await assert.rejects(
    psql(
      "INSERT INTO job_skill_adoption (job_id, job_grow_id, role, computed_at, sample_size, skills, evolutions, enhancements) VALUES ('probe-job', 'probe-grow', 'unknown', now(), 0, '[]', '[]', '[]')"
    )
  )

  stage = 'fame ranking reads'
  assert.equal(
    (
      await psql(
        "SELECT string_agg(indexdef, E'\\n' ORDER BY indexname) FROM pg_indexes WHERE indexname LIKE 'characters_%fame_idx'"
      )
    ).stdout.trim(),
    [
      'CREATE INDEX characters_equipment_set_id_fame_idx ON public.characters USING btree (equipment_set_id, fame DESC) WHERE (equipment_set_id IS NOT NULL)',
      'CREATE INDEX characters_fame_idx ON public.characters USING btree (fame DESC)',
      'CREATE INDEX characters_job_id_fame_idx ON public.characters USING btree (job_id, fame DESC)',
      'CREATE INDEX characters_job_id_job_grow_id_fame_idx ON public.characters USING btree (job_id, job_grow_id, fame DESC)',
      'CREATE INDEX characters_max_fame_idx ON public.characters USING btree (max_fame DESC)',
      'CREATE INDEX characters_oath_set_id_fame_idx ON public.characters USING btree (oath_set_id, fame DESC) WHERE (oath_set_id IS NOT NULL)'
    ].join('\n')
  )
  await runWorkerCheck(rankingStatsCheckPath)

  stage = 'skill style upsert'
  await podman([
    'exec',
    '--env',
    'DB_PASSWORD_FILE=/run/secrets/db_password',
    apiNames[0],
    'node',
    '/app/container-skill-style-check.mjs'
  ])
  // 새로 받은 값은 이전 행을 바꾸고, 그보다 예전에 받은 값과 다른 캐릭터의 저장은 그 행을 바꾸지 않는다.
  assert.equal(
    (
      await psql(
        "SELECT string_agg(character_id || ':' || job_grow_id || ':' || skills::text || ':' || evolutions::text || ':' || enhancements::text || ':' || coalesce(chain::text, 'NULL') || ':' || to_char(fetched_at AT TIME ZONE 'UTC', 'YYYY-MM-DD'), E'\\n' ORDER BY character_id) FROM character_skill_styles"
      )
    ).stdout.trim(),
    [
      'skill-a:synthetic-skill-grow:[{"name": "합성A2", "level": 13}]:[{"name": "합성A2", "type": 1}]:[{"name": "합성A2", "type": 2}]:[null, "합성A2", null, "합성A2"]:2026-11-07',
      'skill-b:synthetic-skill-grow:[{"name": "합성B", "level": 1}]:[{"name": "합성B", "type": 1}]:[{"name": "합성B", "type": 2}]:NULL:2026-11-01'
    ].join('\n')
  )
  // 캐릭터 행을 지우면 스킬 스타일 행도 함께 지워진다.
  await psql("DELETE FROM characters WHERE server_id = 'cain' AND character_id = 'skill-b'")
  assert.equal(
    (await psql("SELECT string_agg(character_id, ',') FROM character_skill_styles")).stdout.trim(),
    'skill-a'
  )

  stage = 'skill adoption reads'
  await podman([
    'exec',
    '--env',
    'DB_PASSWORD_FILE=/run/secrets/db_password',
    apiNames[0],
    'node',
    '/app/container-skill-adoption-check.mjs'
  ])

  stage = 'male crusader role reads'
  await podman([
    'exec',
    '--env',
    'DB_PASSWORD_FILE=/run/secrets/db_password',
    apiNames[0],
    'node',
    '/app/container-male-crusader-role-check.mjs'
  ])

  stage = 'skill adoption job'
  await runWorkerCheck(statsSnapshotCheckPath)

  stage = 'set adoption job'
  await runWorkerCheck(setAdoptionCheckPath)

  stage = 'item adoption job'
  await runWorkerCheck(itemAdoptionCheckPath)

  stage = 'daily equipment adoption jobs'
  await runWorkerCheck(equipmentAdoptionCheckPath)

  stage = 'content clear records'
  await podman([
    'exec',
    '--env',
    'DB_PASSWORD_FILE=/run/secrets/db_password',
    apiNames[0],
    'node',
    '/app/container-content-clear-check.mjs'
  ])
  await podman([
    'exec',
    '--env',
    'DB_PASSWORD_FILE=/run/secrets/db_password',
    apiNames[0],
    'node',
    '/app/container-content-clear-stored-check.mjs'
  ])
  assert.equal(
    (
      await psql("SELECT indexdef FROM pg_indexes WHERE indexname = 'content_clears_challenge_key'")
    ).stdout.trim(),
    "CREATE UNIQUE INDEX content_clears_challenge_key ON public.content_clears USING btree (content_id, server_id, character_id) WHERE (kind = 'challenge'::text)"
  )

  stage = 'job run uniqueness'
  assert.equal(
    (
      await psql("SELECT indexdef FROM pg_indexes WHERE indexname = 'job_runs_active_key'")
    ).stdout.trim(),
    "CREATE UNIQUE INDEX job_runs_active_key ON public.job_runs USING btree (job_name) WHERE (status = ANY (ARRAY['requested'::text, 'running'::text]))"
  )
  const insertProbeRun = (status) =>
    psql(
      `INSERT INTO job_runs (job_name, trigger, status, args) VALUES ('probe-job', 'manual', '${status}', '{}')`
    )
  await insertProbeRun('requested')
  await assert.rejects(insertProbeRun('requested'))
  await assert.rejects(insertProbeRun('running'))
  await insertProbeRun('succeeded')
  await psql(
    "INSERT INTO job_runs (job_name, trigger, status, args) VALUES ('other-probe-job', 'manual', 'requested', '{}')"
  )
  await psql(
    "UPDATE job_runs SET status = 'failed' WHERE job_name = 'probe-job' AND status = 'requested'"
  )
  await insertProbeRun('requested')
  assert.equal(
    (
      await psql("SELECT string_agg(job_name || ':' || status, ',' ORDER BY id) FROM job_runs")
    ).stdout.trim(),
    'probe-job:failed,probe-job:succeeded,other-probe-job:requested,probe-job:requested'
  )
  await assert.rejects(
    psql(
      "INSERT INTO job_runs (job_name, trigger, status, args) VALUES ('probe-job', 'unknown', 'succeeded', '{}')"
    )
  )
  await psql('DELETE FROM job_runs')
  // 시작한 worker가 interrupted로 바꿀 행과, 이력 정리 job이 지울 90일 지난 행과 남길 행이다.
  await psql(
    [
      "INSERT INTO job_runs (job_name, trigger, status, args, started_at) VALUES ('job-run-cleanup', 'schedule', 'running', '{}', now())",
      "INSERT INTO job_runs (job_name, trigger, status, args) VALUES ('character-stats', 'manual', 'requested', '{}')",
      "INSERT INTO job_runs (job_name, trigger, status, args, finished_at) VALUES ('expired-probe', 'manual', 'succeeded', '{}', now() - interval '91 days'), ('kept-probe', 'manual', 'succeeded', '{}', now() - interval '89 days')"
    ].join('; ')
  )

  // 테스트가 정기 실행 시각에 걸려도 Neople을 부르지 않도록 관련 job을 정지한다. 다시 등록해도 정지 시각은 남는다.
  await psql(
    "INSERT INTO jobs (name, display_name, args_schema, delay_minutes, paused_at, worker_seen_at) VALUES ('item-dictionary-fill', 'probe', '{}', 0, now(), now()), ('auction-price-refresh', 'probe', '{}', 0, now(), now())"
  )

  await psql(
    "INSERT INTO jobs (name, display_name, schedule, args_schema, delay_minutes, paused_at, worker_seen_at) VALUES ('character-stats', 'retired', '0 0 * * *', '{}', 5, now(), now()), ('equipment-adoption-snapshot', 'retired', NULL, '{}', 0, now(), now()), ('skill-adoption-snapshot', 'retired', NULL, '{}', 0, now(), now()), ('skill-adoption-history-snapshot', 'retired', NULL, '{}', 0, now(), now()), ('skill-chain-backfill', 'retired', NULL, '{}', 0, now(), now()), ('equipment-adoption-patch-refresh', 'retired', '30 * * * *', '{}', 0, now(), now()), ('skill-adoption-patch-refresh', 'retired', '30 * * * *', '{}', 0, now(), now()), ('skill-style-collection', 'retired', '0 0 * * 5', '{}', 0, now(), now()), ('equipment-refetch', 'retired', NULL, '{}', 0, now(), now()), ('skill-style-refetch', 'retired', NULL, '{}', 0, now(), now()), ('character-discovery', 'retired', NULL, '{}', 0, now(), now()), ('score-calculation', 'retired', '0 22 * * 3', '{}', 0, now(), now()), ('clear-week-samples', 'retired', '30 * * * *', '{}', 0, now(), now()), ('content-clear-collection', 'retired', '0 6 * * 4', '{}', 0, now(), now()), ('clear-record-backfill', 'retired', NULL, '{}', 0, now(), now()), ('inactive-character-recheck', 'retired', '0 4 L * *', '{}', 0, now(), now()), ('lab-candidate-price-refresh', 'retired', '10 14 * * *', '{}', 0, now(), now()), ('character-fame-refresh', 'retired', '0 3 * * *', '{}', 0, now(), now()), ('content-clear-live-collection', 'retired', '0 0 * * *', '{}', 0, now(), now())"
  )

  // 앞 단계의 모험단 동기화 요청을 지워 이번 검사의 합성 응답을 먼저 받지 않게 한다.
  // 1시간 안에 동기화에 성공한 캐릭터라 Neople을 부르지 않고 끝나는 요청이다. 끝난 worker가 집어 둔 채 남긴 행으로 넣는다.
  await psql(
    [
      'DELETE FROM timeline_sync_requests',
      "INSERT INTO timeline_sync_state (server_id, character_id, last_succeeded_at) VALUES ('cain', 'timeline-request-recent', now())",
      "INSERT INTO timeline_sync_requests (kind, server_id, character_id, started_at) VALUES ('sync', 'cain', 'timeline-request-recent', now())"
    ].join('; ')
  )

  stage = 'worker Neople budget database'
  const budgetSql = fileURLToPath(
    new URL('../../../packages/database/neople-budget/install.sql', import.meta.url)
  )
  await psql('CREATE DATABASE dfragon_neople_budget')
  await psql(
    "CREATE ROLE neople_budget_worker LOGIN PASSWORD 'synthetic'; CREATE ROLE neople_budget_api; CREATE ROLE neople_budget_dev; CREATE ROLE neople_budget_operator"
  )
  await podman(['cp', budgetSql, postgresName + ':/tmp/budget.sql'])
  await podman([
    'exec',
    postgresName,
    'psql',
    '-X',
    '-U',
    'postgres',
    '-d',
    'dfragon_neople_budget',
    '-v',
    'starts_per_second=10',
    '-v',
    'max_in_flight=2',
    '-f',
    '/tmp/budget.sql'
  ])

  stage = 'character collector waits on the empty queue and stops'
  // 대기열이 비어 있어 Neople을 부르지 않는다.
  const collectorOptions = [
    ...workerOptions,
    '--env',
    `NEOPLE_BUDGET_DB_HOST=${postgresName}`,
    '--env',
    'NEOPLE_BUDGET_DB_PORT=5432',
    '--env',
    'NEOPLE_BUDGET_DB_PASSWORD=synthetic',
    '--env',
    'NEOPLE_BUDGET_SIGNAL_DIR=/tmp/budget',
    '--network',
    networkName,
    '--mount',
    `type=bind,source=${join(directory, 'neople_api_key')},target=/run/secrets/neople_api_key,readonly`,
    '--mount',
    `type=bind,source=${workerNeoplePath},target=/app/container-worker-neople.mjs,readonly`,
    '--env',
    'NODE_OPTIONS=--import=/app/container-worker-neople.mjs'
  ]
  await podman([
    'run',
    '--detach',
    '--name',
    collectorName,
    ...collectorOptions,
    '--env',
    'CHARACTER_IMPORT_FILES=/data/1/characters.jsonl,/data/2/characters.jsonl',
    workerImageId
  ])
  const collectorAddress = (
    await podman([
      'inspect',
      '--format',
      `{{(index .NetworkSettings.Networks "${networkName}").IPAddress}}`,
      collectorName
    ])
  ).stdout.trim()
  await waitFor(
    async () =>
      Number(
        (
          await psql(
            `SELECT count(*) FROM pg_stat_activity WHERE client_addr = '${collectorAddress}'`
          )
        ).stdout.trim()
      ) > 0
  )
  stage = 'character collector registers jobs and runs each missed job once'
  await waitFor(
    async () =>
      (
        await psql(
          "SELECT count(*) FROM job_runs WHERE trigger = 'catchup' AND status IN ('succeeded', 'failed')"
        )
      ).stdout.trim() === '5'
  )
  assert.equal(
    (
      await psql(
        "SELECT string_agg(name || ':' || coalesce(schedule, '-') || ':' || coalesce((next_run_at > now())::text, '-') || ':' || (args_schema->>'type') || ':' || (paused_at IS NOT NULL), ',' ORDER BY name) FROM jobs"
      )
    ).stdout.trim(),
    'auction-price-refresh:0 12 * * *:true:object:true,item-adoption:0 0 * * *:true:object:false,item-dictionary-fill:0 12 * * *:true:object:true,job-run-cleanup:0 4 * * *:true:object:false,lab-candidate-wear-count:30 0 * * *:true:object:false,set-adoption:0 0 * * *:true:object:false,skill-adoption:0 0 * * *:true:object:false'
  )
  assert.equal(
    (
      await psql(
        "SELECT string_agg(job_name || ':' || trigger || ':' || status || ':' || coalesce(summary::text, '-'), ',' ORDER BY id) FROM job_runs WHERE job_name NOT IN ('skill-adoption', 'set-adoption', 'item-adoption', 'lab-candidate-wear-count')"
      )
    ).stdout.trim(),
    'job-run-cleanup:schedule:interrupted:-,character-stats:manual:interrupted:-,kept-probe:manual:succeeded:-,job-run-cleanup:catchup:succeeded:{"deleted": 1, "deletedEvents": 0}'
  )
  assert.equal(
    (
      await psql(
        "SELECT status || ':' || (progress_done = progress_total) || ':' || (progress_total = (summary->>'jobGrows')::int) || ':' || (progress_total > 0) || ':' || (summary->>'deleted') FROM job_runs WHERE job_name = 'skill-adoption'"
      )
    ).stdout.trim(),
    'succeeded:true:true:true:0'
  )
  assert.equal(
    (
      await psql(
        "SELECT status || ':' || (summary ? 'combinations') FROM job_runs WHERE job_name = 'set-adoption'"
      )
    ).stdout.trim(),
    'succeeded:true'
  )
  assert.equal(
    (
      await psql(
        "SELECT status || ':' || (summary ? 'items') FROM job_runs WHERE job_name = 'item-adoption'"
      )
    ).stdout.trim(),
    'succeeded:true'
  )
  assert.equal(
    (
      await psql(
        "SELECT status || ':' || (summary ? 'names') FROM job_runs WHERE job_name = 'lab-candidate-wear-count'"
      )
    ).stdout.trim(),
    'succeeded:true'
  )

  assert.equal(
    (
      await psql(
        "SELECT count(*) FROM jobs WHERE name IN ('character-stats', 'equipment-adoption-snapshot', 'skill-adoption-snapshot', 'skill-adoption-history-snapshot', 'skill-chain-backfill', 'equipment-adoption-patch-refresh', 'skill-adoption-patch-refresh', 'skill-style-collection', 'equipment-refetch', 'skill-style-refetch', 'character-discovery', 'score-calculation', 'clear-week-samples', 'content-clear-collection', 'clear-record-backfill', 'lab-candidate-price-refresh', 'character-fame-refresh', 'content-clear-live-collection', 'inactive-character-recheck')"
      )
    ).stdout.trim(),
    '0'
  )

  stage = 'character collector runs requested jobs'
  await psql(
    "INSERT INTO job_runs (job_name, trigger, status, args) VALUES ('auction-price-refresh', 'manual', 'requested', '{}')"
  )
  await waitFor(
    async () =>
      (
        await psql("SELECT count(*) FROM job_runs WHERE status IN ('requested', 'running')")
      ).stdout.trim() === '0'
  )
  assert.equal(
    (
      await psql(
        "SELECT status || ':' || (summary ? 'checked') FROM job_runs WHERE job_name = 'auction-price-refresh' AND trigger = 'manual'"
      )
    ).stdout.trim(),
    'succeeded:true'
  )
  const requestCleanup = async (args) => {
    await psql(
      `INSERT INTO job_runs (job_name, trigger, status, args) VALUES ('job-run-cleanup', 'manual', 'requested', '${args}')`
    )
    await waitFor(
      async () =>
        (
          await psql("SELECT count(*) FROM job_runs WHERE status IN ('requested', 'running')")
        ).stdout.trim() === '0'
    )
  }
  await requestCleanup('[]')
  await requestCleanup('{}')
  assert.equal(
    (
      await psql(
        "SELECT string_agg(status || ':' || coalesce(error->0->>'code', '-') || ':' || coalesce(summary::text, '-'), ',' ORDER BY id) FROM job_runs WHERE trigger = 'manual' AND job_name = 'job-run-cleanup'"
      )
    ).stdout.trim(),
    'failed:INVALID_JOB_ARGS:-,succeeded:-:{"deleted": 0, "deletedEvents": 0}'
  )

  stage = 'character collector processes timeline sync requests'
  const timelineRequestCount = async (characterId, condition = 'true') =>
    (
      await psql(
        `SELECT count(*) FROM timeline_sync_requests WHERE character_id = '${characterId}' AND ${condition}`
      )
    ).stdout.trim()

  await waitFor(async () => (await timelineRequestCount('timeline-request-recent')) === '0')
  await psql(
    "INSERT INTO timeline_sync_requests (kind, server_id, character_id) VALUES ('sync', 'cain', 'timeline-request-recent')"
  )
  await waitFor(async () => (await timelineRequestCount('timeline-request-recent')) === '0')
  // 운영 키와 같은 경로에 마운트한 합성 키로 요청한 경우에만 429 응답을 받는다.
  await psql(
    "INSERT INTO timeline_sync_requests (kind, server_id, character_id) VALUES ('sync', 'cain', 'timeline-request-rate-limited')"
  )
  await waitFor(
    async () =>
      (
        await psql(
          "SELECT count(*) FROM timeline_sync_state WHERE character_id = 'timeline-request-rate-limited' AND last_failure = 'neople-unavailable'"
        )
      ).stdout.trim() === '1'
  )
  await waitFor(
    async () =>
      (await timelineRequestCount('timeline-request-rate-limited', 'started_at IS NULL')) === '1'
  )
  const collectorLogs = await podman(['logs', collectorName])
  assert.ok(collectorLogs.stdout.split('\n').includes('synthetic-neople-request'))
  await psql(
    "DELETE FROM timeline_sync_requests; DELETE FROM timeline_sync_state WHERE character_id IN ('timeline-request-recent', 'timeline-request-rate-limited')"
  )

  assert.equal(
    (await podman(['inspect', '--format', '{{.State.Running}}', collectorName])).stdout.trim(),
    'true'
  )
  await podman(['stop', '--time', '15', collectorName])
  assert.equal(
    (await podman(['inspect', '--format', '{{.State.ExitCode}}', collectorName])).stdout.trim(),
    '0'
  )
  await removeOwned(collectorName)

  stage = 'ops port reads and writes jobs'
  // 멈춘 worker가 요청 행을 집지 않아 요청됨 상태와 중복 거절을 그대로 확인한다.
  await psql(
    "INSERT INTO jobs (name, display_name, schedule, args_schema, delay_minutes, worker_seen_at) VALUES ('ops-probe', 'ops probe', NULL, '{}', 10, now())"
  )
  await psql(
    "INSERT INTO character_collection (server_id, character_id, queued_at, attempted_at, failure) VALUES ('cain', 'ops-waiting', '2026-11-09T00:00:00Z', NULL, NULL), ('cain', 'ops-api', '2026-11-08T00:00:00Z', '2026-11-08T01:00:00Z', 'neople-api'), ('cain', 'ops-internal', '2026-11-08T00:00:00Z', '2026-11-08T02:00:00Z', 'neople-internal')"
  )
  // 운영 경로는 요청 테이블을 종류별로 센다. 멈춘 worker가 집지 않아 대기와 처리 중 행이 그대로 남는다.
  await psql(
    "INSERT INTO timeline_sync_requests (kind, server_id, character_id, season_id, started_at) VALUES ('sync', 'cain', 'ops-queue-waiting', 0, NULL), ('season-backfill', 'cain', 'ops-queue-running', 9, now())"
  )
  // 운영 app 이미지를 API 컨테이너의 network namespace에 붙여, 운영 포트 3001과 공개 포트 3000을 같은 127.0.0.1에서 확인한다.
  await podman([
    'run',
    '--detach',
    '--name',
    opsName,
    '--label',
    label,
    '--network',
    `container:${apiNames[0]}`,
    '--read-only',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges',
    '--init',
    '--env',
    'PORT=3001',
    ...databaseEnvironment,
    '--mount',
    `type=bind,source=${join(directory, 'db_password')},target=/run/secrets/db_password,readonly`,
    '--mount',
    `type=bind,source=${opsCheckPath},target=/app/container-ops-check.mjs,readonly`,
    opsImageId
  ])
  await podman(['exec', opsName, 'node', '/app/container-ops-check.mjs'])
  assert.equal(
    (
      await psql(
        "SELECT string_agg(character_id || ':' || coalesce(failure, '-') || ':' || (attempted_at IS NULL), ',' ORDER BY character_id) FROM character_collection"
      )
    ).stdout.trim(),
    'ops-api:-:true,ops-internal:-:true,ops-waiting:-:true'
  )
  await psql('DELETE FROM character_collection')
  assert.equal(
    (
      await psql(
        "SELECT string_agg(job_name || ':' || status || ':' || args::text, ',') FROM job_runs WHERE status = 'requested'"
      )
    ).stdout.trim(),
    'job-run-cleanup:requested:{"probe": true}'
  )
  assert.equal(
    (await psql("SELECT paused_at IS NULL FROM jobs WHERE name = 'job-run-cleanup'")).stdout.trim(),
    't'
  )
  await psql(
    "DELETE FROM job_runs WHERE status = 'requested'; DELETE FROM jobs WHERE name = 'ops-probe'"
  )
  const missingNeopleKey = await podman(
    [
      'run',
      '--rm',
      '--name',
      collectorName,
      ...workerOptions,
      '--network',
      networkName,
      '--env',
      'CHARACTER_IMPORT_FILES=/data/characters.jsonl',
      workerImageId
    ],
    { allowFailure: true }
  )
  assert.equal(missingNeopleKey.code, 1)
  assert.equal(missingNeopleKey.stderr, '')
  assert.match(missingNeopleKey.stdout, collectorFailurePattern)

  const missingImportFile = await podman(
    ['run', '--rm', '--name', collectorName, ...collectorOptions, workerImageId],
    { allowFailure: true }
  )
  assert.equal(missingImportFile.code, 1)
  assert.equal(missingImportFile.stderr, '')
  assert.deepEqual(
    missingImportFile.stdout
      .split('\n')
      .filter((line) => line.includes('"CHARACTER_COLLECTOR_FAILED"'))
      .map((line) => JSON.parse(line).errorChain.length > 0),
    [true]
  )

  stage = 'graceful stop'
  // Podman은 network namespace를 빌려 쓰는 컨테이너가 남아 있으면 빌려준 API 컨테이너를 지우지 않는다.
  await removeOwned(opsName)
  for (const name of apiNames) {
    await podman(['stop', '--time', '15', name])
    assert.equal(
      (await podman(['inspect', '--format', '{{.State.ExitCode}}', name])).stdout.trim(),
      '0'
    )
    await removeOwned(name)
  }

  stage = 'failed migration fails closed'
  const failedMigration = await podman(
    [
      'run',
      '--rm',
      '--name',
      failureName,
      ...runtimeOptions,
      ...databaseEnvironment,
      '--mount',
      `type=bind,source=${join(directory, 'db_password')},target=/run/secrets/db_password,readonly`,
      '--mount',
      `type=bind,source=${failingMigrationPath},target=/app/node_modules/@dfragon/database/prisma/migrations,readonly`,
      imageId
    ],
    { allowFailure: true }
  )
  assert.equal(failedMigration.code, 1)
  assert.equal(failedMigration.stdout, '')
  assert.equal(failedMigration.stderr, 'API failed to start\n')
  // 연결이나 import 실패와 구분하려고, fixture의 두 번째 문장이 실제로 실패했는지 PostgreSQL 로그로 확인한다.
  assert.match((await podman(['logs', postgresName])).stderr, pgcryptoPermissionDeniedPattern)
  // Prisma는 실패한 migration을 실패로 기록해 해결하기 전까지 다음 적용을 막는다. BEGIN, COMMIT으로 감싼 앞 문장은 되돌려진다.
  assert.equal(
    (
      await psql('SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NULL')
    ).stdout.trim(),
    '20000101000000_failing_migration'
  )
  assert.equal(
    (await psql("SELECT to_regclass('public.failing_migration_probe') IS NULL")).stdout.trim(),
    't'
  )
  assert.equal(await advisoryLockCount(true), 0)

  stage = 'invalid database inputs fail closed'
  const wrongPasswordMount = [
    '--mount',
    `type=bind,source=${join(directory, 'wrong_db_password')},target=/run/secrets/db_password,readonly`
  ]
  for (const invalid of [
    [...databaseEnvironment, ...wrongPasswordMount],
    databaseEnvironment,
    ['--env', `DB_HOST=${postgresName}`, ...wrongPasswordMount],
    ['--env', 'DB_PORT=5432', '--env', 'DB_PASSWORD=synthetic']
  ]) {
    const result = await podman(
      ['run', '--rm', '--name', failureName, ...runtimeOptions, ...invalid, imageId],
      { allowFailure: true }
    )
    assert.equal(result.code, 1)
    assert.equal(result.signal, null)
    assert.equal(result.stdout, '')
    assert.equal(result.stderr, 'API failed to start\n')
  }

  stage = 'ops image build info and missing database input'
  const opsBuildInfo = await podman([
    'run',
    '--rm',
    '--entrypoint',
    'cat',
    opsImageId,
    '/app/build-info.json'
  ])
  assert.equal(JSON.parse(opsBuildInfo.stdout).service, 'ops')
  const opsWithoutDatabase = await podman(
    ['run', '--rm', '--name', failureName, ...runtimeOptions, opsImageId],
    { allowFailure: true }
  )

  assert.equal(opsWithoutDatabase.code, 1)
  assert.equal(opsWithoutDatabase.stdout, '')
  assert.equal(opsWithoutDatabase.stderr, 'Ops app failed to start\n')

  stage = 'worker image build info'
  const workerBuildInfo = await podman([
    'run',
    '--rm',
    '--entrypoint',
    'cat',
    workerImageId,
    '/app/build-info.json'
  ])
  assert.equal(JSON.parse(workerBuildInfo.stdout).service, 'worker')
} catch {
  process.stderr.write(`api database image verification failed at ${stage}\n`)
  process.exitCode = 1
} finally {
  const cleanup = [
    ...[workerCheckName, opsName, ...apiNames, failureName, collectorName, postgresName].map(
      (name) => () => removeOwned(name)
    ),
    async () => {
      if (networkCreated) {
        await podman(['network', 'rm', networkName])
      }
    },
    async () => {
      if (directory) {
        await rm(directory, { recursive: true, force: true })
      }
    }
  ]
  for (const operation of cleanup) {
    try {
      await operation()
    } catch {
      process.stderr.write('api database image test resource cleanup failed\n')
      process.exitCode = 1
    }
  }
}
if (process.exitCode === undefined) {
  process.stdout.write(
    'PASS: api image migration on startup, timeline sync request table and requests, lab item and auction price tables, lab currency cost, lab item details, timeline replacement, old season backfill and read, character records, adventure and guild reads, fame ranking reads, skill adoption table and job, set adoption job, item adoption job, job run uniqueness, character collector job registration, requested runs, timeline sync requests, start and stop, ops image job, queue, collection and removed key routes, HTTP and database input rejection, ops image build info and database requirement, worker image build info\n'
  )
}

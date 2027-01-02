import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import {
  type DatabaseConfiguration,
  countTimelineSyncRequests,
  createDatabaseClient,
  recordCharacter,
  requestTimelineSync
} from '@dfragon/database'
import type { CharacterPayloads } from '@dfragon/server-core/domain/character-detail/index.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'
import { createApiRuntimeOptions } from '../src/runtime/application.js'
import { testNeopleBudget } from './fixtures/neople-budget.js'
import { readRuntimeConfiguration } from '../src/runtime/configuration.js'

const port = process.env.DFRAGON_TEST_API_DATABASE_PORT
const administrator: DatabaseConfiguration = {
  host: '127.0.0.1',
  port: Number(port),
  database: 'pool_test',
  username: 'pool_test',
  password: 'synthetic'
}
const environment = {
  PORT: '3000',
  NEOPLE_API_KEY: 'synthetic-key',
  DFRAGON_DEPLOYMENT: 'dev',
  DB_HOST: administrator.host,
  DB_PORT: port,
  DB_NAME: 'dfragon_dev',
  DB_USERNAME: 'dfragon_dev_api',
  DB_PASSWORD: 'synthetic'
}
const main = fileURLToPath(new URL('../../dist/main.js', import.meta.url))
const prismaCli = fileURLToPath(
  new URL('./dist/cli.js', import.meta.resolve('@dfragon/database/package.json'))
)

function run(args: readonly string[], change: NodeJS.ProcessEnv = {}) {
  return promisify(execFile)(process.execPath, args, {
    env: { ...environment, ...change },
    timeout: 15_000,
    killSignal: 'SIGKILL'
  })
}

test('개발 환경 Prisma CLI와 API는 실제 DB 계정을 검증하고 migration 뒤에만 DB를 사용한다', {
  skip: port === undefined,
  timeout: 45_000
}, async (t) => {
  const admin = createDatabaseClient(administrator)
  const devAdmin = createDatabaseClient({ ...administrator, database: 'dfragon_dev' })
  let ownsDevRole = false
  let ownsDatabase = false
  let ownsOtherRole = false
  let closeApp: (() => Promise<void>) | undefined
  t.after(async () => {
    try {
      await closeApp?.()
      await devAdmin.$disconnect()
      if (ownsDatabase) {
        await admin.$executeRaw`DROP DATABASE dfragon_dev WITH (FORCE)`
      }

      if (ownsOtherRole) {
        await admin.$executeRaw`DROP ROLE dfragon_dev_other`
      }

      if (ownsDevRole) {
        await admin.$executeRaw`DROP ROLE dfragon_dev_api`
      }
    } finally {
      await admin.$disconnect()
    }
  })
  await admin.$executeRaw`CREATE ROLE dfragon_dev_api LOGIN PASSWORD 'synthetic'`
  ownsDevRole = true
  await admin.$executeRaw`CREATE DATABASE dfragon_dev OWNER pool_test`
  ownsDatabase = true
  await devAdmin.$executeRaw`ALTER SCHEMA public OWNER TO dfragon_dev_api`
  await admin.$executeRaw`CREATE ROLE dfragon_dev_other`
  ownsOtherRole = true
  await devAdmin.$executeRaw`GRANT CREATE ON SCHEMA public TO dfragon_dev_other`
  await admin.$executeRaw`GRANT dfragon_dev_other TO dfragon_dev_api`
  await admin.$executeRaw`ALTER ROLE dfragon_dev_api IN DATABASE dfragon_dev SET role TO dfragon_dev_other`

  const migrate = [prismaCli, 'migrate', 'deploy']
  for (const change of [{ DB_NAME: 'pool_test' }, { DB_HOST: undefined }, {}]) {
    await assert.rejects(run(migrate, change), { code: 1 })
    await assert.rejects(run([main], change), { code: 1, stderr: 'API failed to start\n' })
  }
  assert.deepEqual(
    await devAdmin.$queryRaw`
    SELECT to_regclass('public._prisma_migrations')::text AS migration_table
  `,
    [{ migration_table: null }]
  )

  await admin.$executeRaw`ALTER ROLE dfragon_dev_api IN DATABASE dfragon_dev RESET role`
  await devAdmin.$executeRaw`REVOKE CREATE ON SCHEMA public FROM dfragon_dev_other`
  await devAdmin.$executeRaw`ALTER SCHEMA public OWNER TO pool_test`
  await assert.rejects(run([main]), { code: 1, stderr: 'API failed to start\n' })
  await devAdmin.$executeRaw`ALTER SCHEMA public OWNER TO dfragon_dev_api`
  await run(migrate)
  const migrations = await devAdmin.$queryRaw`
    SELECT migration_name, finished_at FROM "_prisma_migrations" ORDER BY migration_name
  `
  assert(Array.isArray(migrations) && migrations.length > 0)
  await run(migrate)
  assert.deepEqual(
    await devAdmin.$queryRaw`
    SELECT migration_name, finished_at FROM "_prisma_migrations" ORDER BY migration_name
  `,
    migrations
  )

  const webOrigin = 'https://fixture.example'
  const configuration = await readRuntimeConfiguration({
    ...environment,
    DISCORD_CLIENT_ID: '123',
    DISCORD_CLIENT_SECRET: 'synthetic',
    DISCORD_WEB_ORIGIN: webOrigin
  })
  assert(configuration.database)
  const options = createApiRuntimeOptions(configuration, testNeopleBudget())
  const identity = { serverId: 'cain', characterId: 'development-database-fixture' }
  const basic = {
    ...identity,
    characterName: '합성캐릭터',
    adventureName: '합성모험단',
    level: 115,
    jobId: 'synthetic-job',
    jobGrowId: 'synthetic-grow',
    jobName: '귀검사(남)',
    jobGrowName: '眞 웨펀마스터',
    fame: 61234
  }
  const payloads: CharacterPayloads = {
    basic,
    status: { ...basic, status: [] },
    equipment: { ...basic, equipment: [] },
    avatar: { ...basic, avatar: [] },
    creature: { ...basic, creature: null },
    oath: { ...basic, oath: null },
    mist_assimilation: { ...basic, mistAssimilation: null },
    skill_style: { ...basic, skill: { style: { active: [] } } },
    buff_equipment: { ...basic, skill: { buff: null } },
    buff_avatar: { ...basic, skill: { buff: null } },
    buff_creature: { ...basic, skill: { buff: null } }
  }
  const { app } = await createApiHttpApp({
    ...options,
    details: {
      ...options.details,
      fetchDetails: async () => payloads
    },
    writeAccessLog: () => undefined
  })
  closeApp = () => app.close()
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()
  const request = (path: string, method = 'GET') =>
    fetch(new URL(path, origin), { method, signal: AbortSignal.timeout(5_000) })

  assert.equal((await request('/ready')).status, 200)
  await admin.$executeRaw`ALTER ROLE dfragon_dev_api IN DATABASE dfragon_dev SET role TO dfragon_dev_other`
  assert.equal((await request('/health')).status, 200)
  const unavailable = await request('/ready')
  assert.equal(unavailable.status, 503)
  assert.deepEqual(await unavailable.json(), { status: 'unavailable' })
  await admin.$executeRaw`ALTER ROLE dfragon_dev_api IN DATABASE dfragon_dev RESET role`
  assert.equal((await request('/ready')).status, 200)

  await requestTimelineSync(devAdmin, [{ ...identity, kind: 'sync', seasonId: 0 }], {
    awaited: false
  })
  const queued = await countTimelineSyncRequests(devAdmin)
  assert.equal(queued.find(({ kind }) => kind === 'sync')?.waiting, 1)
  const detail = `/characters/${identity.serverId}/${identity.characterId}`
  assert.equal((await request(detail)).status, 200)
  assert.equal((await request(`${detail}/refresh`, 'POST')).status, 200)
  const adventure = `/adventures/${encodeURIComponent(basic.adventureName)}`
  for (;;) {
    const response = await request(`${adventure}/characters`)
    assert.equal(response.status, 200)
    const { characters } = await response.json()
    if (characters.length > 0) {
      assert.equal(characters[0].characterId, identity.characterId)
      break
    }
    await delay(20, undefined, { signal: t.signal })
  }

  const { adventureId } = await devAdmin.character.findUniqueOrThrow({
    where: { serverId_characterId: identity },
    select: { adventureId: true }
  })
  await recordCharacter(devAdmin, {
    ...basic,
    characterId: 'other-character',
    characterName: '갱신 요청이 없는 캐릭터'
  })
  const publicRefresh = await fetch(new URL(`/public/adventures/${adventureId}/refresh`, origin), {
    method: 'POST',
    headers: { Origin: webOrigin, 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(5_000)
  })
  assert.equal(publicRefresh.status, 200)
  assert.deepEqual(await publicRefresh.json(), { accepted: true })
  const publicStatus = await request(`/public/adventures/${adventureId}/refresh`)
  assert.equal(publicStatus.status, 200)
  assert.deepEqual(await publicStatus.json(), { pending: false })

  const token = randomBytes(32).toString('base64url')
  const tokenHash = createHash('sha256').update(token).digest('base64url')
  const now = new Date()
  const account = await devAdmin.account.create({
    data: {
      discordUserId: '1234',
      username: 'fixture',
      displayName: '합성 계정',
      termsAcceptedAt: now,
      privacyAcknowledgedAt: now,
      sessions: { create: { tokenHash, expiresAt: new Date(now.getTime() + 86_400_000) } },
      ownedAdventures: {
        create: {
          adventureId,
          anchorServerId: identity.serverId,
          anchorCharacterId: identity.characterId,
          verifiedAt: now
        }
      }
    }
  })
  const ownerRequest = (suffix: string, method = 'GET') => {
    const headers = {
      Cookie: `__Host-dfragon-session=${token}`,
      Origin: webOrigin,
      'Content-Type': 'application/json',
      'X-DFragon-Account-Id': account.id.toString()
    }
    const body =
      method === 'POST' ? JSON.stringify({ accountId: account.id.toString() }) : undefined
    const url = new URL(`/account/adventures/${adventureId}${suffix}`, origin)

    return fetch(url, { method, headers, body, signal: AbortSignal.timeout(5_000) })
  }
  const refreshed = await ownerRequest('/refresh', 'POST')
  assert.equal(refreshed.status, 200)
  assert.deepEqual(await refreshed.json(), { accepted: true })
  assert.deepEqual(await (await ownerRequest('/refresh')).json(), { pending: false })
  const backfill = await ownerRequest('/activity/seasons/10/backfill', 'POST')
  assert.equal(backfill.status, 200)
  assert.equal((await backfill.json()).backfill.running, false)
  await app.close()
  closeApp = undefined
  assert.deepEqual(
    await devAdmin.$queryRaw`
    SELECT count(*)::int AS connections FROM pg_stat_activity
    WHERE datname = 'dfragon_dev' AND usename = 'dfragon_dev_api'
  `,
    [{ connections: 0 }]
  )
  assert.deepEqual(await countTimelineSyncRequests(devAdmin), queued)
})

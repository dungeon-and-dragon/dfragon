import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import {
  applyMigrations,
  createDatabaseClient,
  recordCharacterActive,
  recordCharacterBasic
} from '../dist/index.js'

const port = process.env.DFRAGON_TEST_CHARACTER_ACTIVITY_PORT
const database = 'character_activity'

const connect = (name) =>
  createDatabaseClient({
    host: '127.0.0.1',
    port: Number(port),
    database: name,
    username: 'activity_test',
    password: 'synthetic'
  })

let client

before(async () => {
  if (port === undefined) {
    return
  }

  const admin = connect('activity_test')

  try {
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${database}"`)
    await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`)
  } finally {
    await admin.$disconnect()
  }

  const environment = { ...process.env }
  Object.assign(process.env, {
    DB_HOST: '127.0.0.1',
    DB_PORT: port,
    DB_NAME: database,
    DB_USERNAME: 'activity_test',
    DB_PASSWORD: 'synthetic'
  })

  try {
    await applyMigrations()
  } finally {
    process.env = environment
  }

  client = connect(database)
})

after(() => client?.$disconnect())

const at = (time) => new Date(`2026-11-${time}+09:00`)

// 합성 캐릭터다. 실제 Neople 응답이나 credential이 아니다.
async function createFetched(serverId, characterId) {
  await recordCharacterBasic(client, {
    serverId,
    characterId,
    characterName: `합성${characterId}`,
    adventureName: '합성모험단',
    level: 115,
    jobId: 'job-a',
    jobGrowId: 'grow-a1',
    jobName: '합성직업',
    jobGrowName: '眞 합성전직',
    fame: 50000,
    guildId: null,
    guildName: null
  })

  return { serverId, characterId }
}

async function seedInactive(character, inactiveSince) {
  await client.character.update({
    where: { serverId_characterId: character },
    data: { inactiveSince }
  })
}

test('마지막 활동은 더 최근 시각일 때만 바꾸고, 활동을 기록한 비활성 캐릭터는 활성으로 돌림', {
  skip: port === undefined
}, async () => {
  const activityOf = (character) =>
    client.character.findUniqueOrThrow({
      where: { serverId_characterId: character },
      select: { lastActiveAt: true, inactiveSince: true }
    })

  const active = await createFetched('anton', 'active')
  const inactive = await createFetched('anton', 'inactive')
  const unseen = await createFetched('anton', 'unseen')

  await recordCharacterActive(client, active, at('18T21:00:00'))
  await seedInactive(inactive, at('19T03:00:00'))

  await recordCharacterActive(client, active, at('10T21:00:00'))
  await recordCharacterActive(client, inactive, at('19T22:00:00'))
  await recordCharacterActive(client, unseen, at('12T21:00:00'))

  assert.deepEqual(await activityOf(active), {
    lastActiveAt: at('18T21:00:00'),
    inactiveSince: null
  })
  assert.deepEqual(await activityOf(inactive), {
    lastActiveAt: at('19T22:00:00'),
    inactiveSince: null
  })
  assert.deepEqual(await activityOf(unseen), {
    lastActiveAt: at('12T21:00:00'),
    inactiveSince: null
  })

  await recordCharacterActive(client, active, at('20T21:00:00'))

  assert.deepEqual(await activityOf(active), {
    lastActiveAt: at('20T21:00:00'),
    inactiveSince: null
  })
})

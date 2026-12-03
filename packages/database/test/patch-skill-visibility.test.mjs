import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import {
  applyMigrations,
  createDatabaseClient,
  readPatchSkillVisibility,
  resetPatchSkillVisibility,
  setPatchSkillVisibility
} from '../dist/index.js'

const port = process.env.DFRAGON_TEST_PATCH_SKILL_VISIBILITY_PORT
const database = 'patch_skill_visibility'

const connect = (name) => {
  const portNumber = Number(port)

  return createDatabaseClient({
    host: '127.0.0.1',
    port: portNumber,
    database: name,
    username: 'patch_skill_test',
    password: 'synthetic'
  })
}

let client

before(async () => {
  if (port === undefined) {
    return
  }

  const admin = connect('patch_skill_test')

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
    DB_USERNAME: 'patch_skill_test',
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

// 이름 순서는 DB collation을 따르므로 비교할 때는 정렬해 본다.
async function visibilityOf(grow) {
  const { hidden, shown } = await readPatchSkillVisibility(client, grow)
  const sortedHidden = hidden.toSorted()
  const sortedShown = shown.toSorted()

  return { hidden: sortedHidden, shown: sortedShown }
}

const soulBringer = { jobId: 'synthetic-swordman', jobGrowId: 'synthetic-soul-bringer' }
const weaponMaster = { jobId: 'synthetic-swordman', jobGrowId: 'synthetic-weapon-master' }

test('노출 설정은 전직마다 숨김과 보임을 나눠 읽고, 다시 고르면 값을 바꾸며 지우면 빠진다', {
  skip: port === undefined
}, async () => {
  await setPatchSkillVisibility(client, { ...soulBringer, skillName: '발도', shown: false })
  await setPatchSkillVisibility(client, { ...soulBringer, skillName: '도약', shown: true })
  await setPatchSkillVisibility(client, { ...soulBringer, skillName: '고어 크로스', shown: false })
  await setPatchSkillVisibility(client, { ...weaponMaster, skillName: '환영검무', shown: false })
  await setPatchSkillVisibility(client, { ...weaponMaster, skillName: '고어 크로스', shown: true })

  assert.deepEqual(await visibilityOf(soulBringer), {
    hidden: ['고어 크로스', '발도'],
    shown: ['도약']
  })
  assert.deepEqual(await visibilityOf(weaponMaster), {
    hidden: ['환영검무'],
    shown: ['고어 크로스']
  })

  await setPatchSkillVisibility(client, { ...soulBringer, skillName: '발도', shown: true })
  await resetPatchSkillVisibility(client, { ...soulBringer, skillName: '고어 크로스' })

  assert.deepEqual(await visibilityOf(soulBringer), {
    hidden: [],
    shown: ['도약', '발도']
  })
  assert.deepEqual(await visibilityOf(weaponMaster), {
    hidden: ['환영검무'],
    shown: ['고어 크로스']
  })
})

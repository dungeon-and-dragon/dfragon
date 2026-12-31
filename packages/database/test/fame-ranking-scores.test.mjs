import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import {
  applyMigrations,
  countFameRanking,
  createDatabaseClient,
  reactivateCharacter,
  readAdventureNames,
  readFameRanking,
  readGuild,
  searchStoredCharacters,
  recordCharacterBasic,
  recordCharacterScore,
  recordCharacterSets
} from '../dist/index.js'

const port = process.env.DFRAGON_TEST_FAME_SCORES_PORT
const database = 'fame_scores'

const connect = (name) =>
  createDatabaseClient({
    host: '127.0.0.1',
    port: Number(port),
    database: name,
    username: 'score_sort_test',
    password: 'synthetic'
  })

let client

before(async () => {
  if (port === undefined) {
    return
  }

  const admin = connect('score_sort_test')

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
    DB_USERNAME: 'score_sort_test',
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

// 합성 캐릭터다.
const job = { jobId: 'synthetic-score-job', jobGrowId: 'synthetic-score-grow' }
const fairy = { id: 'set-score-fairy', name: '합성 세트' }
const engine = { package: 'dnfscore-native 0.4.2', rulesRev: 'rev14', bundleId: 'phase32-rev14d' }

async function createCharacter(
  serverId,
  characterId,
  { fame = 100000, score, kind = 'equipment', scoredJob = job, set } = {}
) {
  const key = { serverId, characterId }

  await recordCharacterBasic(client, {
    ...key,
    ...job,
    characterName: `합성${characterId}`,
    adventureName: '합성점수모험단',
    level: 115,
    jobName: '합성직업',
    jobGrowName: '합성전직',
    fame,
    guildId: null,
    guildName: null
  })

  if (set !== undefined) {
    await recordCharacterSets(client, {
      ...key,
      equipmentSet: set,
      oathSet: null,
      oathUpgrade: [],
      items: [],
      fetchedAt: new Date('2026-11-19T00:00:00Z')
    })
  }

  if (score !== undefined) {
    await recordCharacterScore(client, {
      ...key,
      job: scoredJob,
      kind,
      score,
      calculatedAt: new Date('2026-11-19T00:00:00Z'),
      engine
    })
  }
}

const ids = (rows) => rows.map(({ serverId, characterId }) => `${serverId}/${characterId}`)

test('점수 기준은 그 종류의 점수가 저장된 캐릭터만 점수 내림차순, 서버, 캐릭터 순으로 주고 범위, 세트, 전직 조건을 함께 건다', {
  skip: port === undefined
}, async () => {
  await createCharacter('siroco', 'tie-b', { score: 2000, set: fairy })
  await createCharacter('cain', 'tie-a', { score: 2000 })
  await createCharacter('cain', 'top', { fame: 1000, score: 3000, set: fairy })
  await createCharacter('cain', 'low', { fame: 200000, score: 1000, set: fairy })
  await createCharacter('cain', 'buffer', { score: 9000, kind: 'buff' })
  await createCharacter('cain', 'unscored', { fame: 300000 })
  await createCharacter('cain', 'old-grow', {
    score: 5000,
    scoredJob: { ...job, jobGrowId: 'synthetic-old-grow' }
  })
  await createCharacter('cain', 'unknown-job', { score: 4000, scoredJob: null })

  const read = (filter) => readFameRanking(client, { ...job, ...filter }, 100)

  assert.deepEqual(ids(await read({ sort: 'equipmentScore' })), [
    'cain/top',
    'cain/tie-a',
    'siroco/tie-b',
    'cain/low'
  ])
  assert.deepEqual(ids(await read({ sort: 'buffScore' })), ['cain/buffer'])
  assert.deepEqual(ids(await read({ sort: 'equipmentScore', scoreFrom: 1500, scoreTo: 2500 })), [
    'cain/tie-a',
    'siroco/tie-b'
  ])
  assert.deepEqual(ids(await read({ sort: 'equipmentScore', equipmentSetId: fairy.id })), [
    'cain/top',
    'siroco/tie-b',
    'cain/low'
  ])
  assert.deepEqual(
    ids(await readFameRanking(client, { sort: 'equipmentScore' }, 100)).filter((id) =>
      ['cain/old-grow', 'cain/unknown-job'].includes(id)
    ),
    ['cain/old-grow', 'cain/unknown-job']
  )
  assert.deepEqual(ids(await read({})), [
    'cain/unscored',
    'cain/low',
    'cain/buffer',
    'cain/old-grow',
    'cain/tie-a',
    'cain/unknown-job',
    'siroco/tie-b',
    'cain/top'
  ])
})

test('점수 기준으로 page를 나눠 읽어도 같은 점수의 page 경계에서 빠지거나 겹치는 캐릭터가 없다', {
  skip: port === undefined
}, async () => {
  const pagedJob = { jobId: 'synthetic-paged-job', jobGrowId: 'synthetic-paged-grow' }

  for (let index = 0; index < 9; index++) {
    const serverId = index % 2 === 0 ? 'cain' : 'siroco'
    const characterId = `paged-${index}`

    await recordCharacterBasic(client, {
      serverId,
      characterId,
      ...pagedJob,
      characterName: `합성${characterId}`,
      adventureName: '합성점수모험단',
      level: 115,
      jobName: '합성직업',
      jobGrowName: '합성전직',
      fame: 100000,
      guildId: null,
      guildName: null
    })
    await recordCharacterScore(client, {
      serverId,
      characterId,
      job: pagedJob,
      kind: 'equipment',
      score: 5000 - Math.floor(index / 3),
      calculatedAt: new Date('2026-11-19T00:00:00Z'),
      engine
    })
  }

  const filter = { ...pagedJob, sort: 'equipmentScore' }
  const pages = []

  for (let offset = 0; pages.at(-1)?.length !== 0; offset += 2) {
    pages.push(await readFameRanking(client, filter, 2, offset))
  }

  assert.deepEqual(ids(pages.flat()), ids(await readFameRanking(client, filter, 100)))
  assert.equal(pages.flat().length, 9)
  assert.equal(await countFameRanking(client, filter), 9)
})

test('제거는 현재 모험단에서만 이름 검색, 길드와 명성, 점수 랭킹의 목록과 개수에 적용한다', {
  skip: port === undefined
}, async () => {
  const set = { id: 'visibility', name: '공개 범위 세트' }
  const key = { serverId: 'cain', characterId: 'same' }
  const other = { serverId: 'siroco', characterId: 'same' }

  await createCharacter(key.serverId, key.characterId, { score: 3000, fame: 110000, set })
  await createCharacter(other.serverId, other.characterId, { score: 2000, set })
  const { adventureId } = await client.character.findUniqueOrThrow({
    where: { serverId_characterId: key }
  })

  await client.character.updateMany({
    where: { OR: [key, other] },
    data: { guildId: 'visibility' }
  })
  await client.adventureRemovedCharacter.create({ data: { adventureId, ...key } })
  await client.adventureHiddenCharacter.create({ data: { adventureId, ...other } })

  const search = { characterName: '합성same', serverId: 'all', limit: 1 }
  const matches = await searchStoredCharacters(client, search)
  assert.deepEqual(ids(matches), ['siroco/same'])
  assert.deepEqual(await searchStoredCharacters(client, { ...search, serverId: 'cain' }), [])
  const guild = await readGuild(client, 'visibility')
  assert.deepEqual(ids(guild.members), ['siroco/same'])

  for (const sort of ['fame', 'equipmentScore']) {
    const filter = { sort, equipmentSetId: set.id }
    const ranking = await readFameRanking(client, filter, 1)
    assert.deepEqual(ids(ranking), ['siroco/same'])
    assert.equal(await countFameRanking(client, filter), 1)
  }

  const moved = await client.adventure.create({ data: { name: '이동한모험단' } })
  await client.character.update({
    where: { serverId_characterId: key },
    data: { adventureId: moved.id }
  })
  const movedMatches = await searchStoredCharacters(client, { ...search, serverId: 'cain' })
  assert.deepEqual(ids(movedMatches), ['cain/same'])
  assert.deepEqual(await readAdventureNames(client, [key]), [
    { ...key, adventureName: moved.name, removed: false }
  ])
  assert.equal(await countFameRanking(client, { equipmentSetId: set.id }), 2)
})

test('비활성 캐릭터는 이름으로 찾을 수 있고 상세 조회로 복귀하면 명성과 점수 목록, 인원에 다시 포함된다', {
  skip: port === undefined
}, async () => {
  const set = { id: 'returning', name: '복귀 세트' }
  const key = { serverId: 'cain', characterId: 'returning' }
  const lastActiveAt = new Date('2026-10-01T00:00:00Z')
  await createCharacter(key.serverId, key.characterId, { score: 3000, fame: 110000, set })
  await createCharacter('siroco', key.characterId, { score: 2000, set })
  await client.character.update({
    where: { serverId_characterId: key },
    data: { lastActiveAt, inactiveSince: new Date('2026-11-19T00:00:00Z') }
  })

  const search = { characterName: '합성returning', serverId: key.serverId, limit: 1 }
  assert.deepEqual(ids(await searchStoredCharacters(client, search)), ['cain/returning'])
  async function checkRanking(expected) {
    for (const sort of ['fame', 'equipmentScore']) {
      const filter = { sort, equipmentSetId: set.id }
      assert.deepEqual(ids(await readFameRanking(client, filter, 1)), expected.slice(0, 1))
      assert.equal(await countFameRanking(client, filter), expected.length)
    }
  }

  await checkRanking(['siroco/returning'])
  assert.equal(await reactivateCharacter(client, key), true)
  assert.equal(await reactivateCharacter(client, key), false)
  await checkRanking(['cain/returning', 'siroco/returning'])
  const stored = await client.character.findUniqueOrThrow({ where: { serverId_characterId: key } })
  assert.deepEqual(stored.lastActiveAt, lastActiveAt)
  assert.equal(stored.inactiveSince, null)
})

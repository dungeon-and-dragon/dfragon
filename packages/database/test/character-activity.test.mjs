import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { after, before, test } from 'node:test'
import { SKILL_STYLE_SAMPLE_MIN_FAME, SKILL_STYLE_SAMPLE_TOP_COUNT } from '@dfragon/lib'
import {
  applyMigrations,
  countClearPopulation,
  countFameRefreshTargets,
  countInactiveCharacters,
  createDatabaseClient,
  readClearPopulation,
  readClearPopulationJobs,
  readClearPopulationPage,
  readEquipmentRefetchTargets,
  readFameRefreshTargets,
  readInactiveCharacters,
  readSampleCharactersWithoutSkillStyle,
  readSkillStyleRefetchTargets,
  recordCharacter,
  recordCharacterActive,
  recordCharacterBasic,
  recordCharacterHistory,
  recordCharacterInactive,
  recordCharacterScore,
  recordCharacterSkillStyle,
  recordCharactersActive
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
async function createFetched(
  serverId,
  characterId,
  grow = { id: 'grow-a1', name: '眞 합성전직' },
  fame = 50000
) {
  await recordCharacterBasic(client, {
    serverId,
    characterId,
    characterName: `합성${characterId}`,
    adventureName: '합성모험단',
    level: 115,
    jobId: 'job-a',
    jobGrowId: grow.id,
    jobName: '합성직업',
    jobGrowName: grow.name,
    fame,
    guildId: null,
    guildName: null
  })

  return { serverId, characterId }
}

const maleCrusader = { jobId: 'job-crusader', jobGrowId: 'grow-crusader' }

const keysOf = (rows) => rows.map(({ serverId, characterId }) => `${serverId}/${characterId}`)

test('명성 갱신 대상은 기본 정보를 받은 활성 캐릭터를 서버, 캐릭터 순으로 after 다음부터 나눠 읽음', {
  skip: port === undefined
}, async () => {
  await createFetched('siroco', 'b')
  await createFetched('cain', 'b')
  await createFetched('cain', 'a')
  const inactive = await createFetched('cain', 'c')
  await recordCharacter(client, {
    serverId: 'cain',
    characterId: 'unfetched',
    characterName: '합성미수집',
    adventureName: '합성모험단'
  })
  await recordCharacterInactive(client, inactive, at('19T03:00:00'))

  assert.equal(await countFameRefreshTargets(client), 3)
  assert.deepEqual(keysOf(await readFameRefreshTargets(client, null, 2)), ['cain/a', 'cain/b'])
  assert.deepEqual(
    keysOf(await readFameRefreshTargets(client, { serverId: 'cain', characterId: 'b' }, 2)),
    ['siroco/b']
  )
  assert.equal(await countInactiveCharacters(client), 1)
  assert.deepEqual(keysOf(await readInactiveCharacters(client, null, 10)), ['cain/c'])

  await recordCharacterActive(client, inactive, at('18T21:05:00'))

  assert.equal(await countInactiveCharacters(client), 0)
  const targets = await readFameRefreshTargets(client, null, 10)
  assert.deepEqual(keysOf(targets), ['cain/a', 'cain/b', 'cain/c', 'siroco/b'])
  assert.deepEqual(
    targets.find(({ characterId }) => characterId === 'c').lastActiveAt,
    at('18T21:05:00')
  )
})

test('마지막 활동은 더 최근 시각일 때만 바꾸고, 활동을 기록한 비활성 캐릭터는 활성으로 돌림', {
  skip: port === undefined
}, async () => {
  const lastActiveOf = async (characterId) =>
    (await readFameRefreshTargets(client, null, 100)).find(
      (target) => target.serverId === 'anton' && target.characterId === characterId
    )?.lastActiveAt

  const active = await createFetched('anton', 'active')
  const inactive = await createFetched('anton', 'inactive')
  const unseen = await createFetched('anton', 'unseen')

  await recordCharacterActive(client, active, at('18T21:00:00'))
  await recordCharacterInactive(client, inactive, at('19T03:00:00'))

  await recordCharactersActive(client, [
    { ...active, lastActiveAt: at('10T21:00:00') },
    { ...inactive, lastActiveAt: at('19T22:00:00') },
    { ...unseen, lastActiveAt: at('12T21:00:00') }
  ])

  assert.deepEqual(await lastActiveOf('active'), at('18T21:00:00'))
  assert.deepEqual(await lastActiveOf('inactive'), at('19T22:00:00'))
  assert.deepEqual(await lastActiveOf('unseen'), at('12T21:00:00'))

  await recordCharactersActive(client, [{ ...active, lastActiveAt: at('20T21:00:00') }])

  assert.deepEqual(await lastActiveOf('active'), at('20T21:00:00'))
})

test('클리어 수집 대상은 활성만 읽으면 비활성 캐릭터를 빼고, 비활성까지 읽으면 함께 읽음', {
  skip: port === undefined
}, async () => {
  const bakalOf = (rows) => keysOf(rows).filter((key) => key.startsWith('bakal/'))

  await createFetched('bakal', 'active')
  const inactive = await createFetched('bakal', 'inactive')
  await recordCharacterInactive(client, inactive, at('19T03:00:00'))

  const activeOnly = await readClearPopulation(client, 50000, 'active-only')
  assert.deepEqual(bakalOf(activeOnly), ['bakal/active'])

  const includingInactive = await readClearPopulation(client, 50000, 'include-inactive')
  assert.deepEqual(bakalOf(includingInactive), ['bakal/active', 'bakal/inactive'])

  const everyone = { after: undefined, skip: 0, limit: 1000 }
  const activePage = await readClearPopulationPage(
    client,
    { minMaxFame: 50000, activity: 'active-only' },
    everyone
  )

  assert.deepEqual(bakalOf(activePage), ['bakal/active'])
  assert.equal(
    await countClearPopulation(client, { minMaxFame: 50000, activity: 'active-only' }),
    activePage.length
  )

  const includingInactivePage = await readClearPopulationPage(
    client,
    { minMaxFame: 50000, activity: 'include-inactive' },
    everyone
  )

  assert.deepEqual(bakalOf(includingInactivePage), ['bakal/active', 'bakal/inactive'])
  assert.equal(
    await countClearPopulation(client, { minMaxFame: 50000, activity: 'include-inactive' }),
    includingInactivePage.length
  )
})

test('클리어 수집 대상과 전직별 수는 眞 각성 전 캐릭터를 뺌', {
  skip: port === undefined
}, async () => {
  await createFetched('prey', 'awakened')
  await createFetched('prey', 'unawakened', { id: 'grow-a0', name: '합성전직' })

  const page = await readClearPopulationPage(
    client,
    { minMaxFame: 50000, activity: 'include-inactive' },
    { after: undefined, skip: 0, limit: 1000 }
  )

  assert.deepEqual(
    keysOf(page).filter((key) => key.startsWith('prey/')),
    ['prey/awakened']
  )
  assert.equal(
    await countClearPopulation(client, { minMaxFame: 50000, activity: 'include-inactive' }),
    page.length
  )

  const grows = (await readClearPopulationJobs(client, 50000)).map(({ jobGrowId }) => jobGrowId)
  assert.deepEqual(grows, ['grow-a1'])
})

test('스킬 스타일 수집 대상에서 비활성 캐릭터를 뺌', {
  skip: port === undefined
}, async () => {
  await createFetched('hilder', 'active', undefined, SKILL_STYLE_SAMPLE_MIN_FAME)
  const inactive = await createFetched('hilder', 'inactive', undefined, SKILL_STYLE_SAMPLE_MIN_FAME)
  await recordCharacterInactive(client, inactive, at('19T03:00:00'))

  const targets = await readSampleCharactersWithoutSkillStyle(client, maleCrusader)

  assert.deepEqual(
    keysOf(targets).filter((key) => key.startsWith('hilder/')),
    ['hilder/active']
  )
})

test('스킬 스타일 수집 대상에서 표본 명성 하한보다 낮은 캐릭터를 뺌', {
  skip: port === undefined
}, async () => {
  const grow = { id: 'grow-fame-floor', name: '眞 합성하한전직' }
  await createFetched('diregie', 'at-floor', grow, SKILL_STYLE_SAMPLE_MIN_FAME)
  await createFetched('diregie', 'below-floor', grow, SKILL_STYLE_SAMPLE_MIN_FAME - 1)

  const targets = await readSampleCharactersWithoutSkillStyle(client, maleCrusader)

  assert.deepEqual(
    keysOf(targets).filter((key) => key.startsWith('diregie/')),
    ['diregie/at-floor']
  )
})

test('refetchBefore를 주면 그보다 이르게 받은 활성 캐릭터만 다시 받고, 다시 받은 뒤에는 대상에서 빠짐', {
  skip: port === undefined
}, async () => {
  const grow = { id: 'grow-refetch', name: '眞 합성다시받기전직' }
  const patchedAt = new Date('2026-12-03T05:00:00+09:00')
  const style = (character, fetchedAt) => ({
    ...character,
    jobId: 'job-a',
    jobGrowId: grow.id,
    skills: [{ name: '합성스킬', level: 1 }],
    evolutions: [],
    enhancements: [],
    chain: null,
    fetchedAt
  })
  const refetchKeys = async (options) =>
    keysOf(await readSampleCharactersWithoutSkillStyle(client, maleCrusader, options)).filter(
      (key) => key.startsWith('refetch/')
    )

  const stale = await createFetched('refetch', 'stale', grow, SKILL_STYLE_SAMPLE_MIN_FAME + 3)
  const fresh = await createFetched('refetch', 'fresh', grow, SKILL_STYLE_SAMPLE_MIN_FAME + 2)
  const staleInactive = await createFetched(
    'refetch',
    'stale-inactive',
    grow,
    SKILL_STYLE_SAMPLE_MIN_FAME + 1
  )
  await createFetched('refetch', 'missing', grow, SKILL_STYLE_SAMPLE_MIN_FAME)
  await recordCharacterSkillStyle(client, style(stale, new Date('2026-12-03T04:59:59.999+09:00')))
  await recordCharacterSkillStyle(client, style(fresh, patchedAt))
  await recordCharacterSkillStyle(client, style(staleInactive, new Date('2026-11-20T00:00:00Z')))
  await recordCharacterInactive(client, staleInactive, at('19T03:00:00'))

  assert.deepEqual(await refetchKeys(undefined), ['refetch/missing'])
  assert.deepEqual(await refetchKeys({ refetchBefore: patchedAt }), [
    'refetch/stale',
    'refetch/missing'
  ])

  await recordCharacterSkillStyle(client, style(stale, new Date('2026-12-09T22:00:00+09:00')))

  assert.deepEqual(await refetchKeys({ refetchBefore: patchedAt }), ['refetch/missing'])
})

test('스킬 스타일 다시 받기 대상은 전직별 상위 topCount명 안에서 행이 없는 캐릭터를 먼저, 그다음 받은 시간이 이른 순서로 같은 시간은 고정 hash로 섞어 limit명까지 읽음', {
  skip: port === undefined
}, async () => {
  const growA = { id: 'grow-refetch-order-a', name: '眞 합성나눠받기전직A' }
  const growB = { id: 'grow-refetch-order-b', name: '眞 합성나눠받기전직B' }
  const style = (character, grow, fetchedAt, jobGrowId = grow.id) => ({
    ...character,
    jobId: 'job-a',
    jobGrowId,
    skills: [{ name: '합성스킬', level: 1 }],
    evolutions: [],
    enhancements: [],
    chain: null,
    fetchedAt
  })
  const topCount = 7
  const read = (limit) => readSkillStyleRefetchTargets(client, maleCrusader, { topCount, limit })
  const mine = (keys) => keys.filter((key) => key.startsWith('refetch-order/'))
  const hashOrder = (names) =>
    names.toSorted((left, right) => {
      const hash = (name) => createHash('md5').update(`refetch-order/${name}`).digest('hex')

      if (hash(left) < hash(right)) {
        return -1
      }

      return 1
    })
  const top = SKILL_STYLE_SAMPLE_MIN_FAME + 100
  const sameHourGrowOf = { a1: growA, a2: growA, a3: growA, b1: growB, b2: growB, b3: growB }
  const growOf = { ...sameHourGrowOf, 'missing-a': growA, 'missing-b': growB, changed: growA }
  const created = {}

  for (const [index, name] of ['missing-b', 'b1', 'b2', 'b3'].entries()) {
    created[name] = await createFetched('refetch-order', name, growB, top - index)
  }

  // 전직 A는 상위 7명이 inactive까지 채워, 8위인 below-top은 inactive가 빠져도 대상에 들지 않는다.
  const growANames = ['missing-a', 'changed', 'recent', 'inactive', 'a1', 'a2', 'a3', 'below-top']

  for (const [index, name] of growANames.entries()) {
    created[name] = await createFetched('refetch-order', name, growA, top - index)
  }

  // 옛 수집처럼 같은 시간에 전직 A를 모두 받은 뒤에 전직 B를 받아, 받은 시각 순으로 읽으면 앞쪽이 전직 A로만 찬다.
  for (const [index, name] of ['a1', 'a2', 'a3', 'b1', 'b2', 'b3'].entries()) {
    const fetchedAt = new Date(`2026-12-01T00:0${index}:00Z`)
    await recordCharacterSkillStyle(client, style(created[name], growOf[name], fetchedAt))
  }

  const recentAt = new Date('2026-12-01T03:00:00Z')
  await recordCharacterSkillStyle(
    client,
    style(created.changed, growA, recentAt, 'grow-before-change')
  )
  await recordCharacterSkillStyle(client, style(created.recent, growA, recentAt))
  await recordCharacterSkillStyle(client, style(created['below-top'], growA, recentAt))
  await recordCharacterInactive(client, created.inactive, at('19T03:00:00'))

  const all = keysOf(await read(1_000_000))
  const missing = hashOrder(['missing-a', 'missing-b', 'changed'])
  const sameHour = hashOrder(Object.keys(sameHourGrowOf))
  const order = [...missing, ...sameHour, 'recent']

  assert.deepEqual(
    mine(all),
    order.map((name) => `refetch-order/${name}`)
  )

  const limit = all.indexOf(`refetch-order/${sameHour[2]}`) + 1
  const limited = mine(keysOf(await read(limit)))

  assert.deepEqual(
    limited,
    [...missing, ...sameHour.slice(0, 3)].map((name) => `refetch-order/${name}`)
  )

  const limitedGrows = new Set(
    limited.slice(missing.length).map((key) => growOf[key.replace('refetch-order/', '')].id)
  )

  assert.deepEqual(limitedGrows, new Set([growA.id, growB.id]))

  const refetched = [...missing, ...sameHour.slice(0, 3)]
  const refetchedAt = new Date('2026-12-01T05:00:00Z')

  for (const name of refetched) {
    await recordCharacterSkillStyle(client, style(created[name], growOf[name], refetchedAt))
  }

  const next = mine(keysOf(await read(1_000_000)))

  assert.deepEqual(
    next,
    [...sameHour.slice(3), 'recent', ...hashOrder(refetched)].map((name) => `refetch-order/${name}`)
  )
})

test('장비 다시 받기 대상은 점수 행이 없는 캐릭터를 먼저, 그다음 캐릭터 key의 고정 hash 순서로 전직을 섞어 limit명까지 읽음', {
  skip: port === undefined
}, async () => {
  const growA = { id: 'grow-equipment-refetch-a', name: '眞 합성장비받기전직A' }
  const growB = { id: 'grow-equipment-refetch-b', name: '眞 합성장비받기전직B' }
  const patchedAt = new Date('2026-12-03T05:00:00+09:00')
  const score = (character, grow, calculatedAt) => ({
    ...character,
    job: { jobId: 'job-a', jobGrowId: grow.id },
    kind: 'dealer',
    score: 100,
    calculatedAt,
    engine: { package: 'synthetic', rulesRev: 'synthetic', bundleId: 'synthetic' },
    approximate: null
  })
  const read = (limit) =>
    readEquipmentRefetchTargets(client, maleCrusader, {
      refetchBefore: patchedAt,
      topCount: SKILL_STYLE_SAMPLE_TOP_COUNT,
      limit
    })
  const mine = (keys) => keys.filter((key) => key.startsWith('equipment-refetch/'))
  const hashOrder = (names) =>
    names.toSorted((left, right) => {
      const hash = (name) => createHash('md5').update(`equipment-refetch/${name}`).digest('hex')

      if (hash(left) < hash(right)) {
        return -1
      }

      return 1
    })
  const fame = SKILL_STYLE_SAMPLE_MIN_FAME + 10
  const growOf = { a1: growA, a2: growA, a3: growA, b1: growB, b2: growB, b3: growB }
  const created = {}

  for (const name of ['missing-a', 'missing-b', 'fresh', 'inactive', ...Object.keys(growOf)]) {
    created[name] = await createFetched('equipment-refetch', name, growOf[name] ?? growA, fame)
  }

  await createFetched('equipment-refetch', 'below-floor', growA, SKILL_STYLE_SAMPLE_MIN_FAME - 1)

  // 점수 계산처럼 전직 A를 모두 계산한 뒤에 전직 B를 계산해, 계산 시각 순으로 읽으면 앞쪽이 전직 A로만 찬다.
  for (const [index, name] of ['a1', 'a2', 'a3'].entries()) {
    const calculatedAt = new Date(`2026-11-2${index + 5}T00:00:00Z`)
    await recordCharacterScore(client, score(created[name], growA, calculatedAt))
  }

  for (const name of ['b1', 'b2', 'b3']) {
    const calculatedAt = new Date('2026-12-03T04:59:59.999+09:00')
    await recordCharacterScore(client, score(created[name], growB, calculatedAt))
  }

  await recordCharacterScore(client, score(created.fresh, growA, patchedAt))

  const inactiveAt = new Date('2026-11-20T00:00:00Z')
  await recordCharacterScore(client, score(created.inactive, growA, inactiveAt))
  await recordCharacterInactive(client, created.inactive, at('21T03:00:00'))

  const all = keysOf(await read(1_000_000))
  const missing = hashOrder(['missing-a', 'missing-b'])
  const stale = hashOrder(Object.keys(growOf))

  assert.deepEqual(
    mine(all),
    [...missing, ...stale].map((name) => `equipment-refetch/${name}`)
  )

  const limit = all.indexOf(`equipment-refetch/${stale[2]}`) + 1
  const limitedTargets = await read(limit)
  const limited = mine(keysOf(limitedTargets))

  assert.deepEqual(
    limited,
    [...missing, ...stale.slice(0, 3)].map((name) => `equipment-refetch/${name}`)
  )

  const limitedStaleGrows = new Set(
    limited.slice(missing.length).map((key) => growOf[key.replace('equipment-refetch/', '')].id)
  )

  assert.deepEqual(limitedStaleGrows, new Set([growA.id, growB.id]))

  const [first] = stale
  await recordCharacterScore(client, score(created[first], growOf[first], patchedAt))

  const nextTargets = await read(1_000_000)
  const next = mine(keysOf(nextTargets))

  assert.deepEqual(
    next,
    [...missing, ...stale.slice(1)].map((name) => `equipment-refetch/${name}`)
  )
})

test('장비 다시 받기 대상은 전직의 명성 상위 topCount명 안에서만 읽음', {
  skip: port === undefined
}, async () => {
  const grow = { id: 'grow-equipment-top-count', name: '眞 합성장비상위전직' }
  const patchedAt = new Date('2026-12-03T05:00:00+09:00')
  const fame = SKILL_STYLE_SAMPLE_MIN_FAME + 10

  for (const [index, name] of ['first', 'second', 'third'].entries()) {
    await createFetched('equipment-top-count', name, grow, fame - index)
  }

  const targets = await readEquipmentRefetchTargets(client, maleCrusader, {
    refetchBefore: patchedAt,
    topCount: 2,
    limit: 1_000_000
  })
  const mine = keysOf(targets).filter((key) => key.startsWith('equipment-top-count/'))

  assert.deepEqual(mine.toSorted(), ['equipment-top-count/first', 'equipment-top-count/second'])
})

test('장비 다시 받기 대상은 점수가 낮아져 점수 계산 시각이 그대로인 캐릭터도 패치 뒤 한 번 받으면 뺌', {
  skip: port === undefined
}, async () => {
  const grow = { id: 'grow-equipment-lowered', name: '眞 합성장비낮아짐전직' }
  const patchedAt = new Date('2026-12-03T05:00:00+09:00')
  const beforePatch = new Date('2026-11-26T00:00:00Z')
  const fame = SKILL_STYLE_SAMPLE_MIN_FAME + 10
  const engine = { package: 'synthetic', rulesRev: 'synthetic', bundleId: 'synthetic' }
  const job = { jobId: 'job-a', jobGrowId: grow.id }
  const dealerScore = (value) => ({ kind: 'dealer', score: value, engine, approximate: null })
  // 점수 계산처럼 점수를 저장한 뒤 이력을 저장한다.
  const fetchDetails = async (character, observedAt, value) => {
    const score = dealerScore(value)

    await recordCharacterScore(client, {
      ...character,
      job,
      ...score,
      calculatedAt: observedAt
    })
    await recordCharacterHistory(client, {
      ...character,
      observedAt,
      basic: {
        characterName: `합성${character.characterId}`,
        adventureName: '합성모험단',
        level: 115,
        ...job,
        jobName: '합성직업',
        jobGrowName: grow.name,
        fame,
        guildId: null,
        guildName: null
      },
      sections: { equipment: { equipment: [] } },
      score
    })
  }
  const read = async () =>
    keysOf(
      await readEquipmentRefetchTargets(client, maleCrusader, {
        refetchBefore: patchedAt,
        topCount: SKILL_STYLE_SAMPLE_TOP_COUNT,
        limit: 1_000_000
      })
    ).filter((key) => key.startsWith('equipment-lowered/'))
  const lowered = await createFetched('equipment-lowered', 'lowered', grow, fame)

  await fetchDetails(lowered, beforePatch, 100)

  const beforeRefetch = await read()

  await fetchDetails(lowered, patchedAt, 90)

  const [{ calculatedAt }] = await client.$queryRaw`
    SELECT calculated_at AS "calculatedAt" FROM character_scores
    WHERE server_id = 'equipment-lowered' AND character_id = 'lowered'`

  assert.deepEqual(beforeRefetch, ['equipment-lowered/lowered'])
  assert.deepEqual(calculatedAt, beforePatch)
  assert.deepEqual(await read(), [])
})

test('스킬 스타일 수집 대상에서 眞 각성 전 캐릭터를 뺌', {
  skip: port === undefined
}, async () => {
  await createFetched(
    'synthetic-awakening',
    'awakened',
    { id: 'grow-awakening', name: '眞 합성각성전직' },
    SKILL_STYLE_SAMPLE_MIN_FAME
  )
  await createFetched(
    'synthetic-awakening',
    'not-awakened',
    { id: 'grow-awakening', name: '합성각성전직' },
    SKILL_STYLE_SAMPLE_MIN_FAME
  )

  const targets = await readSampleCharactersWithoutSkillStyle(client, maleCrusader)

  assert.deepEqual(
    keysOf(targets).filter((key) => key.startsWith('synthetic-awakening/')),
    ['synthetic-awakening/awakened']
  )
})

async function createDealerFilledJob(serverId, job) {
  await client.$executeRaw`
    WITH adventure AS (INSERT INTO adventures (name) VALUES ('합성역할모험단') RETURNING id)
    INSERT INTO characters (server_id, character_id, character_name, adventure_id, job_id, job_grow_id, job_grow_name, fame)
    SELECT ${serverId}, 'dealer-' || rank, '합성딜러' || rank, adventure.id, ${job.jobId}, ${job.jobGrowId}, '眞 합성전직', 200000 + rank
    FROM adventure, generate_series(1, ${SKILL_STYLE_SAMPLE_TOP_COUNT}) rank`
  await client.$executeRaw`
    INSERT INTO character_skill_styles (server_id, character_id, job_id, job_grow_id, skills, evolutions, enhancements, fetched_at)
    SELECT server_id, character_id, job_id, job_grow_id, '[{"name":"용기의 은총","level":1}]'::jsonb, '[]'::jsonb, '[]'::jsonb, now()
    FROM characters
    WHERE server_id = ${serverId}`
  await recordCharacterBasic(client, {
    serverId,
    characterId: 'unknown-role',
    characterName: '합성역할모름',
    adventureName: '합성역할모험단',
    level: 115,
    ...job,
    jobName: '합성직업',
    jobGrowName: '眞 합성전직',
    fame: 150000,
    guildId: null,
    guildName: null
  })
}

test('남성 크루세이더는 딜러 상위가 다 차도 버퍼 상위에 들 수 있는 캐릭터의 스킬 스타일을 받음', {
  skip: port === undefined
}, async () => {
  await createDealerFilledJob('casillas', maleCrusader)
  await createDealerFilledJob('anton', { jobId: 'job-other', jobGrowId: 'grow-other' })

  const targets = await readSampleCharactersWithoutSkillStyle(client, maleCrusader)

  assert.deepEqual(
    keysOf(targets).filter((key) => key.startsWith('casillas/') || key.startsWith('anton/')),
    ['casillas/unknown-role']
  )
})

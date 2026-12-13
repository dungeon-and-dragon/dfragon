import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { SKILL_STYLE_SAMPLE_MIN_FAME, SKILL_STYLE_SAMPLE_TOP_COUNT } from '@dfragon/lib'
import {
  applyMigrations,
  countClearPopulation,
  countClearPopulationAdventures,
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

test('클리어 분모 모험단 수는 하한 이상 眞 각성 캐릭터의 모험단을 모험단마다 한 번 셈', {
  skip: port === undefined
}, async () => {
  const fame = 900000
  const awakened = { id: 'grow-a1', name: '眞 합성전직' }
  const record = (characterId, adventureName, grow = awakened, maxFame = fame) =>
    recordCharacterBasic(client, {
      serverId: 'anton',
      characterId,
      characterName: `합성${characterId}`,
      adventureName,
      level: 115,
      jobId: 'job-a',
      jobGrowId: grow.id,
      jobName: '합성직업',
      jobGrowName: grow.name,
      fame: maxFame,
      guildId: null,
      guildName: null
    })

  await record('a1', '합성모험단A')
  await record('a2', '합성모험단A')
  await record('b1', '합성모험단B')
  await record('c1', '합성모험단C', { id: 'grow-a0', name: '합성전직' })
  await record('d1', '합성모험단D', awakened, fame - 1)

  assert.equal(await countClearPopulationAdventures(client, fame), 2)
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

test('스킬 스타일 다시 받기 대상은 전직별 상위 topCount명 안의 활성 캐릭터 전체를 행이 없는 캐릭터 먼저, 그다음 받은 시각이 이른 순서로 읽음', {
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
  const read = async () =>
    keysOf(await readSkillStyleRefetchTargets(client, maleCrusader, { topCount: 4 })).filter(
      (key) => key.startsWith('refetch-order/')
    )
  const top = SKILL_STYLE_SAMPLE_MIN_FAME + 100
  const created = {}

  // 전직 A는 상위 4명이 inactive까지 채워, 5위인 below-top은 inactive가 빠져도 대상에 들지 않는다.
  for (const [index, name] of [
    'a-missing',
    'a-changed',
    'inactive',
    'a-old',
    'below-top'
  ].entries()) {
    created[name] = await createFetched('refetch-order', name, growA, top - index)
  }

  for (const [index, name] of ['b-c-later', 'b-z-earlier'].entries()) {
    created[name] = await createFetched('refetch-order', name, growB, top - index)
  }

  await recordCharacterSkillStyle(
    client,
    style(created['a-changed'], growA, new Date('2026-12-03T00:00:00Z'), 'grow-before-change')
  )
  await recordCharacterSkillStyle(
    client,
    style(created['a-old'], growA, new Date('2026-12-01T00:00:00Z'))
  )
  // 같은 시간에 몇 분 차이로 받은 두 캐릭터는 캐릭터 key, key hash 순서와 반대로 받은 시각 순서를 따라야 한다.
  await recordCharacterSkillStyle(
    client,
    style(created['b-z-earlier'], growB, new Date('2026-12-02T00:00:00Z'))
  )
  await recordCharacterSkillStyle(
    client,
    style(created['b-c-later'], growB, new Date('2026-12-02T00:05:00Z'))
  )
  await recordCharacterSkillStyle(
    client,
    style(created['below-top'], growA, new Date('2026-11-01T00:00:00Z'))
  )
  await recordCharacterInactive(client, created.inactive, at('19T03:00:00'))

  assert.deepEqual(
    await read(),
    ['a-changed', 'a-missing', 'a-old', 'b-z-earlier', 'b-c-later'].map(
      (name) => `refetch-order/${name}`
    )
  )

  await recordCharacterSkillStyle(
    client,
    style(created['a-old'], growA, new Date('2026-12-04T00:00:00Z'))
  )

  assert.deepEqual(
    await read(),
    ['a-changed', 'a-missing', 'b-z-earlier', 'b-c-later', 'a-old'].map(
      (name) => `refetch-order/${name}`
    )
  )
})

test('장비 다시 받기 대상은 전직별 상위 topCount명 안의 활성 캐릭터 전체를 기본 정보 이력이 없는 캐릭터 먼저, 그다음 마지막으로 받은 시각이 이른 순서로 읽음', {
  skip: port === undefined
}, async () => {
  const growA = { id: 'grow-equipment-refetch-a', name: '眞 합성장비받기전직A' }
  const growB = { id: 'grow-equipment-refetch-b', name: '眞 합성장비받기전직B' }
  const read = async () =>
    keysOf(await readEquipmentRefetchTargets(client, maleCrusader, { topCount: 4 })).filter((key) =>
      key.startsWith('equipment-refetch/')
    )
  const top = SKILL_STYLE_SAMPLE_MIN_FAME + 100
  const created = {}
  const fetchAt = (name, grow, observedAt) =>
    recordCharacterHistory(client, {
      ...created[name],
      observedAt,
      basic: {
        characterName: `합성${name}`,
        adventureName: '합성모험단',
        level: 115,
        jobId: 'job-a',
        jobGrowId: grow.id,
        jobName: '합성직업',
        jobGrowName: grow.name,
        fame: top,
        guildId: null,
        guildName: null
      },
      sections: { equipment: { equipment: [] } },
      score: null
    })

  // 전직 A는 상위 4명이 inactive까지 채워, 5위인 below-top은 inactive가 빠져도 대상에 들지 않는다.
  for (const [index, name] of [
    'a-missing',
    'a-recent',
    'inactive',
    'a-old',
    'below-top'
  ].entries()) {
    created[name] = await createFetched('equipment-refetch', name, growA, top - index)
  }

  for (const [index, name] of ['b-c-later', 'b-z-earlier'].entries()) {
    created[name] = await createFetched('equipment-refetch', name, growB, top - index)
  }

  await fetchAt('a-recent', growA, new Date('2026-12-04T00:00:00Z'))
  await fetchAt('a-old', growA, new Date('2026-11-25T00:00:00Z'))
  await fetchAt('b-z-earlier', growB, new Date('2026-12-02T00:00:00Z'))
  await fetchAt('b-c-later', growB, new Date('2026-12-02T00:05:00Z'))
  await fetchAt('below-top', growA, new Date('2026-11-01T00:00:00Z'))
  await recordCharacterInactive(client, created.inactive, at('19T03:00:00'))

  assert.deepEqual(
    await read(),
    ['a-missing', 'a-old', 'b-z-earlier', 'b-c-later', 'a-recent'].map(
      (name) => `equipment-refetch/${name}`
    )
  )

  // 내용이 같은 응답도 기본 정보 이력의 확인 시각을 옮겨 맨 뒤로 간다.
  await fetchAt('a-old', growA, new Date('2026-12-05T00:00:00Z'))

  assert.deepEqual(
    await read(),
    ['a-missing', 'b-z-earlier', 'b-c-later', 'a-recent', 'a-old'].map(
      (name) => `equipment-refetch/${name}`
    )
  )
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

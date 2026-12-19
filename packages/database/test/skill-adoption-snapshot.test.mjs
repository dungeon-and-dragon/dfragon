import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import { SKILL_STYLE_SAMPLE_TOP_COUNT } from '@dfragon/lib'
import {
  createDatabaseClient,
  readJobSkillAdoption,
  readSkillAdoptionOfStyles,
  readSkillStyleHistorySources,
  recordCharacterBasic,
  recordCharacterHistory,
  recordCharacterSkillStyle,
  replaceSkillAdoptionDateSnapshots
} from '../dist/index.js'

const port = process.env.DFRAGON_TEST_TIMELINE_PORT
const migrationsDirectory = new URL('../prisma/migrations/', import.meta.url)

const connect = (database) =>
  createDatabaseClient({
    host: '127.0.0.1',
    port: Number(port),
    database,
    username: 'timeline_test',
    password: 'synthetic'
  })

async function migratedDatabase(t, database) {
  const admin = connect('timeline_test')

  try {
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${database}"`)
    await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`)
  } finally {
    await admin.$disconnect()
  }

  const client = connect(database)
  t.after(() => client.$disconnect())
  const names = (await readdir(migrationsDirectory, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => name)
    .toSorted()

  for (const name of names) {
    const sql = await readFile(new URL(`${name}/migration.sql`, migrationsDirectory), 'utf8')

    for (const statement of sql
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)) {
      await client.$executeRawUnsafe(statement)
    }
  }

  return client
}

// 합성 캐릭터와 스킬 스타일이다. 실제 캐릭터, Neople 응답과 관계없다.
const job = { jobId: 'synthetic-snapshot-job', jobGrowId: 'synthetic-snapshot-grow' }
const character = (characterId) => ({ serverId: 'cain', characterId })
const basic = (characterId, fame) => ({
  ...character(characterId),
  characterName: `합성${characterId}`,
  adventureName: '합성스냅샷모험단',
  level: 115,
  ...job,
  jobName: '합성직업',
  jobGrowName: '眞 합성전직',
  fame,
  guildId: null,
  guildName: null
})
const style = (characterId, skillName, fetchedAt) => ({
  ...character(characterId),
  ...job,
  skills: [{ name: skillName, level: 1 }],
  evolutions: [],
  enhancements: [],
  chain: null,
  fetchedAt
})
const learnedNames = ({ skills }) => skills.map(({ name }) => name).toSorted()

async function addFillers(client, count, topFame) {
  await client.$executeRaw`
    INSERT INTO characters (server_id, character_id, character_name, adventure_id, level, job_id, job_grow_id, job_grow_name, fame)
    SELECT 'cain', 'filler-' || n, '합성채움' || n,
      (SELECT id FROM adventures WHERE name = '합성스냅샷모험단'),
      115, ${job.jobId}, ${job.jobGrowId}, '眞 합성전직', ${topFame} - n
    FROM generate_series(1, ${count}) AS n`
}

test('활성 표본은 명성 순위를 매긴 뒤 비활성 캐릭터를 빼고, 순위 밖의 활성 캐릭터로 채우지 않는다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'skill_adoption_snapshot_active')
  const fetchedAt = new Date('2026-12-01T00:00:00Z')

  await recordCharacterBasic(client, basic('inactive-in-rank', 250002))
  await recordCharacterBasic(client, basic('active-at-last-rank', 250001))
  await recordCharacterBasic(client, basic('active-outside-rank', 250000))
  await addFillers(client, SKILL_STYLE_SAMPLE_TOP_COUNT - 2, 400000)
  await client.character.update({
    where: { serverId_characterId: character('inactive-in-rank') },
    data: { inactiveSince: fetchedAt }
  })
  await recordCharacterSkillStyle(client, style('inactive-in-rank', '비활성', fetchedAt))
  await recordCharacterSkillStyle(client, style('active-at-last-rank', '활성', fetchedAt))
  await recordCharacterSkillStyle(client, style('active-outside-rank', '순위밖', fetchedAt))

  const active = await readJobSkillAdoption(client, job, { activeOnly: true })
  const all = await readJobSkillAdoption(client, job)

  assert.deepEqual(learnedNames(active), ['활성'])
  assert.equal(active.sampleSize, 1)
  assert.equal(active.minFame, 250001)
  assert.deepEqual(learnedNames(all), ['비활성', '활성'])
  assert.equal(all.sampleSize, 2)
  assert.equal(all.minFame, 250001)
})

test('topCount를 주면 전직의 명성 상위 그 수까지만 세고, 순위 안의 비활성 캐릭터를 순위 밖 캐릭터로 채우지 않는다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'skill_adoption_snapshot_top_count')
  const fetchedAt = new Date('2026-12-01T00:00:00Z')
  const ranked = ['first', 'second-inactive', 'third', 'fourth']

  for (const [index, characterId] of ranked.entries()) {
    await recordCharacterBasic(client, basic(characterId, 300000 - index))
    await recordCharacterSkillStyle(client, style(characterId, characterId, fetchedAt))
  }

  await client.character.update({
    where: { serverId_characterId: character('second-inactive') },
    data: { inactiveSince: fetchedAt }
  })

  const top = await readJobSkillAdoption(client, job, { activeOnly: true, topCount: 3 })
  const all = await readJobSkillAdoption(client, job, { activeOnly: true })

  assert.deepEqual(learnedNames(top), ['first', 'third'])
  assert.equal(top.sampleSize, 2)
  assert.equal(top.minFame, 299998)
  assert.deepEqual(learnedNames(all), ['first', 'fourth', 'third'])
})

test('받은 시각 범위는 시작 시각의 행을 넣고 끝 시각의 행을 뺀다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'skill_adoption_snapshot_fetched')
  const patchedAt = new Date('2026-12-03T05:00:00+09:00')
  const fetched = [
    ['before-patch', new Date('2026-12-03T04:59:59.999+09:00')],
    ['at-patch', patchedAt],
    ['after-patch', new Date('2026-12-09T22:00:00+09:00')]
  ]

  for (const [index, [characterId, fetchedAt]] of fetched.entries()) {
    await recordCharacterBasic(client, basic(characterId, 300000 - index))
    await recordCharacterSkillStyle(client, style(characterId, characterId, fetchedAt))
  }

  const beforePatch = await readJobSkillAdoption(client, job, { fetchedBefore: patchedAt })
  const afterPatch = await readJobSkillAdoption(client, job, { fetchedFrom: patchedAt })
  const all = await readJobSkillAdoption(client, job)

  assert.deepEqual(learnedNames(beforePatch), ['before-patch'])
  assert.deepEqual(learnedNames(afterPatch), ['after-patch', 'at-patch'])
  assert.deepEqual(learnedNames(all), ['after-patch', 'at-patch', 'before-patch'])
})

test('스킬 스타일 값을 직접 주어 센 채택 수는 같은 값을 저장한 행을 센 채택 수와 같다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'skill_adoption_of_styles')
  const fetchedAt = new Date('2026-12-01T00:00:00Z')
  const styles = [
    {
      skills: [
        { name: '발도', level: 20 },
        { name: '류심', level: 1 }
      ],
      evolutions: [{ name: '발도', type: 1 }],
      enhancements: [{ name: '발도', type: 2 }],
      chain: ['발도', null, '류심', null]
    },
    {
      skills: [{ name: '발도', level: 13 }],
      evolutions: [{ name: '발도', type: 2 }],
      enhancements: [],
      chain: [null, null, null, null]
    },
    { skills: [{ name: '류심', level: 1 }], evolutions: [], enhancements: [], chain: null }
  ]

  for (const [index, fields] of styles.entries()) {
    const characterId = `style-${index}`

    await recordCharacterBasic(client, basic(characterId, 300000 - index))
    await recordCharacterSkillStyle(client, {
      ...character(characterId),
      ...job,
      ...fields,
      fetchedAt
    })
  }

  const { minFame, ...stored } = await readJobSkillAdoption(client, job)
  const given = await readSkillAdoptionOfStyles(client, styles)
  const none = await readSkillAdoptionOfStyles(client, [])

  assert.equal(minFame, 299998)
  assert.deepEqual(given, stored)
  assert.deepEqual(given.skills, [
    { name: '류심', learned: 2, levels: [[1, 2]] },
    {
      name: '발도',
      learned: 2,
      levels: [
        [13, 1],
        [20, 1]
      ]
    }
  ])
  assert.deepEqual(given.evolutions, [{ name: '발도', type1: 1, type2: 1 }])
  assert.deepEqual(given.enhancements, [{ name: '발도', type1: 0, type2: 1 }])
  assert.equal(given.sampleSize, 3)
  assert.equal(given.chainSampleSize, 2)
  assert.deepEqual(given.chains, [{ skills: ['발도', null, '류심', null], count: 1 }])
  assert.deepEqual(none, {
    sampleSize: 0,
    skills: [],
    evolutions: [],
    enhancements: [],
    chainSampleSize: 0,
    chains: []
  })
})

test('스킬 스타일 이력 원문은 기준 시각보다 이르게 받은 가장 새 원문과 그때의 전직을 읽고, 그런 원문이 없는 캐릭터는 뺀다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'skill_style_history_sources')
  const patchedAt = new Date('2026-12-03T05:00:00+09:00')
  const previousJob = { jobId: job.jobId, jobGrowId: 'synthetic-previous-grow' }
  const bodyOf = (name) => ({ skill: { style: { active: [{ name }], passive: [] } } })
  const record = (characterId, observedAt, name, recordedJob = job) =>
    recordCharacterHistory(client, {
      ...character(characterId),
      observedAt,
      basic: { ...basic(characterId, 250000), ...recordedJob },
      sections: { skill_style: bodyOf(name) },
      score: null
    })

  for (const characterId of ['changed', 'late', 'job-changed']) {
    await recordCharacterBasic(client, basic(characterId, 250000))
  }

  await record('changed', new Date('2026-11-20T00:00:00Z'), 'old')
  await record('changed', new Date('2026-12-03T04:59:59.999+09:00'), 'pre')
  await record('changed', patchedAt, 'patched')
  await record('late', patchedAt, 'patched')
  await record('job-changed', new Date('2026-11-20T00:00:00Z'), 'previous', previousJob)
  await record('job-changed', new Date('2026-12-09T00:00:00Z'), 'current')

  const sources = await readSkillStyleHistorySources(
    client,
    ['changed', 'late', 'job-changed', 'no-history'].map(character),
    { observedBefore: patchedAt }
  )

  assert.deepEqual(
    sources.map(({ characterId, jobGrowId, observedAt, body }) => [
      characterId,
      jobGrowId,
      observedAt.toISOString(),
      body.skill.style.active[0].name
    ]),
    [
      ['changed', job.jobGrowId, '2026-12-02T19:59:59.999Z', 'pre'],
      ['job-changed', previousJob.jobGrowId, '2026-11-20T00:00:00.000Z', 'previous']
    ]
  )
})

test('같은 날짜로 다시 저장하면 그 날짜의 행만 새 값으로 바꾸고 다른 날짜는 그대로 둔다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'skill_adoption_snapshot_replace')
  const adoption = (sampleSize) => ({
    minFame: 117014,
    sampleSize,
    skills: [],
    evolutions: [],
    enhancements: [],
    chainSampleSize: 0,
    chains: []
  })
  const snapshots = (sampleSize) => [
    { ...job, computedAt: new Date(), adoption: adoption(sampleSize) },
    { ...job, role: 'dealer', computedAt: new Date(), adoption: adoption(sampleSize) }
  ]
  const rows = () =>
    client.$queryRaw`
      SELECT to_char(snapshot_date, 'YYYY-MM-DD') AS date, role, sample_size AS "sampleSize"
      FROM skill_adoption_snapshots
      ORDER BY 1, 2`

  await replaceSkillAdoptionDateSnapshots(client, {
    snapshotDate: '2026-12-02',
    snapshots: snapshots(1)
  })
  await replaceSkillAdoptionDateSnapshots(client, {
    snapshotDate: '2026-12-10',
    snapshots: snapshots(2)
  })
  await replaceSkillAdoptionDateSnapshots(client, {
    snapshotDate: '2026-12-02',
    snapshots: snapshots(3)
  })

  assert.deepEqual(await rows(), [
    { date: '2026-12-02', role: 'all', sampleSize: 3 },
    { date: '2026-12-02', role: 'dealer', sampleSize: 3 },
    { date: '2026-12-10', role: 'all', sampleSize: 2 },
    { date: '2026-12-10', role: 'dealer', sampleSize: 2 }
  ])
})

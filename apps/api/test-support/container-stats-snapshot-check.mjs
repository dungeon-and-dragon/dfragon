import assert from 'node:assert/strict'
import {
  createDatabaseClient,
  readCharacterStats,
  readDatabaseConfiguration,
  readFamedJobGrows,
  readJobSkillAdoption,
  recordCharacterBasic,
  recordCharacterSkillStyle
} from '@dfragon/database'
import { SKILL_STYLE_SAMPLE_MIN_FAME } from '@dfragon/lib'
import { LAST_PATCH_DATE, LAST_PATCH_STARTED_AT } from './dist/application/jobs/index.js'
import { roundAverageFame } from './dist/domain/ranking-stats/stats.js'
import {
  StatsJobService,
  createCharacterStatsJob,
  createSkillAdoptionJob,
  createSkillAdoptionPatchRefreshJob,
  createSkillAdoptionSnapshotJob
} from './dist/application/ranking-stats/stats-jobs.js'
import { DatabaseStatsJobRepository } from './dist/infrastructure/database/stats-jobs.js'

// 합성 캐릭터다. 앞 단계가 넣은 행도 있어, 저장분은 같은 DB에서 바로 계산한 값과 비교한다.
// Neople /df/jobs의 프리스트(남)와 眞 크루세이더 ID다.
const maleCrusader = {
  jobId: 'f6a4ad30555b99b499c07835f87ce522',
  jobGrowId: '37495b941da3b1661bc900e68ef3b2c6'
}
const vanishingJob = { jobId: 'synthetic-snapshot-job', jobGrowId: 'synthetic-snapshot-grow' }
const plainJob = { jobId: 'synthetic-snapshot-job', jobGrowId: 'synthetic-snapshot-plain' }
const fetchedAt = new Date(LAST_PATCH_STARTED_AT)
const basic = (characterId, job, fame) => ({
  serverId: 'cain',
  characterId,
  characterName: `합성${characterId}`,
  adventureName: '합성저장모험단',
  level: 115,
  ...job,
  jobName: '합성직업',
  jobGrowName: '眞 합성전직',
  fame,
  guildId: null,
  guildName: null
})
const style = (characterId, job, skills) => ({
  serverId: 'cain',
  characterId,
  ...job,
  skills,
  evolutions: [],
  enhancements: [],
  chain: null,
  fetchedAt
})
const withoutComputedAt = ({ computedAt: _computedAt, ...values }) => values
const ignoreProgress = { reportProgress: () => {} }

const client = createDatabaseClient(readDatabaseConfiguration(process.env))
try {
  for (const [characterId, fame, skills] of [
    ['snapshot-dealer', 90000, [{ name: '용기의 은총', level: 1 }]],
    ['snapshot-buffer', 89000, [{ name: '합성버프', level: 20 }]]
  ]) {
    await recordCharacterBasic(client, basic(characterId, maleCrusader, fame))
    await recordCharacterSkillStyle(client, style(characterId, maleCrusader, skills))
  }
  await recordCharacterBasic(client, basic('snapshot-vanishing', vanishingJob, 50000))
  await recordCharacterSkillStyle(
    client,
    style('snapshot-vanishing', vanishingJob, [{ name: '합성소멸', level: 1 }])
  )
  await recordCharacterBasic(client, {
    ...basic('snapshot-not-awakened', plainJob, 130000),
    jobGrowName: '합성전직'
  })

  const service = new StatsJobService(new DatabaseStatsJobRepository(client))
  const statsJob = createCharacterStatsJob(service)
  const skillJob = createSkillAdoptionJob(service)
  const readStoredStats = async () => {
    const { id: _id, ...stored } = await client.characterStatsSnapshot.findUniqueOrThrow({
      where: { id: 1 }
    })

    return stored
  }
  const readStoredAdoption = () =>
    client.jobSkillAdoptionSnapshot.findMany({
      orderBy: [{ jobId: 'asc' }, { jobGrowId: 'asc' }, { role: 'asc' }]
    })
  const assertAdoptionMatchesComputed = async (rows) => {
    for (const { jobId, jobGrowId, role, computedAt: _computedAt, ...stored } of rows) {
      const query = { jobId, jobGrowId, ...(role !== 'all' ? { role } : {}) }
      assert.deepEqual(
        stored,
        await readJobSkillAdoption(client, query, { activeOnly: true, fetchedFrom: fetchedAt }),
        `${jobId}/${jobGrowId}/${role}`
      )
    }
  }

  const statsStartedAt = new Date()
  await statsJob.run({}, ignoreProgress)
  const storedStats = await readStoredStats()
  assert.deepEqual(
    withoutComputedAt(storedStats),
    roundAverageFame(await readCharacterStats(client))
  )
  assert.ok(storedStats.computedAt >= statsStartedAt)
  await statsJob.run({}, ignoreProgress)
  assert.equal(await client.characterStatsSnapshot.count(), 1)

  await skillJob.run({}, ignoreProgress)
  const famedJobGrows = await readFamedJobGrows(client)
  const firstRows = await readStoredAdoption()
  // 남성 크루세이더만 전체에 더해 딜러, 버퍼 행이 있다. 앞 단계의 남성 크루세이더도 표본에 든다.
  assert.equal(firstRows.length, famedJobGrows.length + 2)
  assert.ok(!firstRows.some(({ jobGrowId }) => jobGrowId === plainJob.jobGrowId))
  const crusaderSamples = new Map(
    firstRows
      .filter(
        ({ jobId, jobGrowId }) =>
          jobId === maleCrusader.jobId && jobGrowId === maleCrusader.jobGrowId
      )
      .map(({ role, sampleSize }) => [role, sampleSize])
  )
  assert.deepEqual([...crusaderSamples.keys()], ['all', 'buffer', 'dealer'])
  assert.equal(
    crusaderSamples.get('all'),
    crusaderSamples.get('dealer') + crusaderSamples.get('buffer')
  )
  await assertAdoptionMatchesComputed(firstRows)

  await client.$executeRaw`UPDATE characters SET fame = NULL WHERE character_id = 'snapshot-vanishing'`
  await skillJob.run({}, ignoreProgress)
  const secondRows = await readStoredAdoption()
  assert.equal(secondRows.length, firstRows.length - 1)
  assert.ok(!secondRows.some(({ jobGrowId }) => jobGrowId === vanishingJob.jobGrowId))
  assert.ok(
    secondRows.every(({ computedAt }) => firstRows.every((first) => computedAt > first.computedAt))
  )
  await assertAdoptionMatchesComputed(secondRows)

  for (const characterId of ['snapshot-date-active', 'snapshot-date-inactive']) {
    await recordCharacterBasic(
      client,
      basic(characterId, maleCrusader, SKILL_STYLE_SAMPLE_MIN_FAME + 1000)
    )
    await recordCharacterSkillStyle(
      client,
      style(characterId, maleCrusader, [{ name: '합성버프', level: 20 }])
    )
  }

  await client.character.update({
    where: { serverId_characterId: { serverId: 'cain', characterId: 'snapshot-date-inactive' } },
    data: { inactiveSince: new Date('2026-11-30T00:00:00Z') }
  })
  const dateJob = createSkillAdoptionSnapshotJob(service)
  const readDateRows = (date) =>
    client.skillAdoptionDateSnapshot.findMany({
      where: { snapshotDate: new Date(`${date}T00:00:00Z`) },
      orderBy: [{ jobId: 'asc' }, { jobGrowId: 'asc' }, { role: 'asc' }]
    })

  const assertDateRowsMatchComputed = async (rows, filter) => {
    for (const {
      snapshotDate: _date,
      jobId,
      jobGrowId,
      role,
      computedAt: _at,
      ...stored
    } of rows) {
      const query = { jobId, jobGrowId, ...(role !== 'all' ? { role } : {}) }
      assert.deepEqual(
        stored,
        await readJobSkillAdoption(client, query, { activeOnly: true, ...filter }),
        `${jobId}/${jobGrowId}/${role}`
      )
    }
  }

  await dateJob.run({ snapshotDate: '2026-12-10' }, ignoreProgress)
  await dateJob.run({ snapshotDate: '2026-12-02' }, ignoreProgress)
  const firstDateRows = await readDateRows('2026-12-02')
  const otherDateRows = await readDateRows('2026-12-10')
  assert.equal(firstDateRows.length, secondRows.length)
  await assertDateRowsMatchComputed(firstDateRows, {})
  const crusaderBuffer = ({ jobGrowId, role }) =>
    jobGrowId === maleCrusader.jobGrowId && role === 'buffer'

  const allBuffers = await readJobSkillAdoption(client, { ...maleCrusader, role: 'buffer' })
  assert.ok(firstDateRows.find(crusaderBuffer).sampleSize > 0)
  assert.ok(firstDateRows.find(crusaderBuffer).sampleSize < allBuffers.sampleSize)

  const fetchedBefore = fetchedAt.toISOString()
  await dateJob.run({ snapshotDate: '2026-12-02', fetchedBefore }, ignoreProgress)
  const rerunDateRows = await readDateRows('2026-12-02')
  assert.equal(rerunDateRows.length, firstDateRows.length)
  assert.ok(
    rerunDateRows.every(({ computedAt }) =>
      firstDateRows.every((first) => computedAt > first.computedAt)
    )
  )
  await assertDateRowsMatchComputed(rerunDateRows, { fetchedBefore: fetchedAt })
  assert.ok(
    rerunDateRows.find(crusaderBuffer).sampleSize < firstDateRows.find(crusaderBuffer).sampleSize
  )
  assert.deepEqual(await readDateRows('2026-12-10'), otherDateRows)

  const oldId = 'snapshot-before-patch'
  await recordCharacterBasic(client, basic(oldId, maleCrusader, SKILL_STYLE_SAMPLE_MIN_FAME + 1000))
  await recordCharacterSkillStyle(client, {
    ...style(oldId, maleCrusader, [{ name: '패치 전 버프', level: 20 }]),
    fetchedAt: new Date(fetchedAt.getTime() - 1)
  })
  await skillJob.run({}, ignoreProgress)
  const dailyRows = await readStoredAdoption()
  const dailyBuffer = dailyRows.find(crusaderBuffer)
  await createSkillAdoptionPatchRefreshJob(service).run({}, ignoreProgress)
  const patchRows = await readDateRows(LAST_PATCH_DATE)
  const { snapshotDate: _date, ...patchBuffer } = patchRows.find(crusaderBuffer)

  assert.ok(dailyBuffer.skills.some(({ name }) => name === '합성버프'))
  assert.ok(!dailyBuffer.skills.some(({ name }) => name === '패치 전 버프'))
  assert.ok(dailyBuffer.sampleSize < allBuffers.sampleSize)
  assert.deepEqual(withoutComputedAt(dailyBuffer), withoutComputedAt(patchBuffer))
} finally {
  await client.$disconnect()
}

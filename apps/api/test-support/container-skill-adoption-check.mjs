import assert from 'node:assert/strict'
import {
  createDatabaseClient,
  readDatabaseConfiguration,
  readJobSkillAdoption,
  recordCharacterBasic,
  recordCharacterSkillStyle,
  saveJobSkillAdoption
} from '@dfragon/database'
import { SKILL_STYLE_SAMPLE_MIN_FAME, SKILL_STYLE_SAMPLE_TOP_COUNT } from '@dfragon/lib'

// 합성 캐릭터다. 한 전직에 명성 있는 캐릭터 518명을 두어 상위 500명이 표본이 된다.
// adopt-19가 정확히 500위라 경계의 캐릭터가 표본에 드는지 확인한다.
const jobId = 'synthetic-adopt-job'
const jobGrowId = 'synthetic-adopt-grow'
const job = { jobId, jobGrowId }
const fetchedAt = new Date('2026-11-07T00:00:00Z')
const basic = (characterId, fame, grow = jobGrowId, job = jobId) => ({
  serverId: 'cain',
  characterId,
  characterName: `합성${characterId}`,
  adventureName: '합성채택모험단',
  level: 115,
  jobId: job,
  jobGrowId: grow,
  jobName: '합성직업',
  jobGrowName: `眞 합성${grow}`,
  fame,
  guildId: null,
  guildName: null
})
const style = (
  characterId,
  { grow = jobGrowId, job = jobId, skills, evolutions = [], enhancements = [], chain = null }
) => ({
  serverId: 'cain',
  characterId,
  jobId: job,
  jobGrowId: grow,
  skills,
  evolutions,
  enhancements,
  chain,
  fetchedAt
})
const learnedAll = {
  skills: [
    { name: '발도', level: 13 },
    { name: '류심', level: 1 }
  ],
  evolutions: [{ name: '발도', type: 1 }],
  enhancements: [{ name: '발도', type: 2 }]
}

const client = createDatabaseClient(readDatabaseConfiguration(process.env))
try {
  assert.deepEqual(await readJobSkillAdoption(client, job), {
    minFame: null,
    sampleSize: 0,
    skills: [],
    evolutions: [],
    enhancements: [],
    chainSampleSize: 0,
    chains: []
  })

  for (let index = 1; index <= 497; index++) {
    await recordCharacterBasic(client, basic(`adopt-filler-${index}`, 300000 + index))
  }
  for (let index = 1; index <= 21; index++) {
    await recordCharacterBasic(client, basic(`adopt-${index}`, 200000 + index))
  }
  await recordCharacterBasic(client, basic('adopt-no-fame', null))
  await recordCharacterBasic(
    client,
    basic('adopt-other-grow', 250000, 'synthetic-adopt-other-grow')
  )
  await recordCharacterSkillStyle(client, style('adopt-21', learnedAll))
  await recordCharacterSkillStyle(
    client,
    style('adopt-19', {
      skills: [{ name: '발도', level: 1 }],
      evolutions: [{ name: '발도', type: 2 }],
      enhancements: [{ name: '발도', type: 2 }]
    })
  )
  // 표본 안이지만 받을 때의 전직이 지금과 다르다.
  await recordCharacterSkillStyle(
    client,
    style('adopt-20', { ...learnedAll, grow: 'synthetic-adopt-old-grow' })
  )
  // 표본 밖, 명성 없는 캐릭터, 다른 전직 캐릭터다.
  await recordCharacterSkillStyle(client, style('adopt-18', learnedAll))
  await recordCharacterSkillStyle(client, style('adopt-no-fame', learnedAll))
  await recordCharacterSkillStyle(
    client,
    style('adopt-other-grow', { ...learnedAll, grow: 'synthetic-adopt-other-grow' })
  )

  const expected = {
    minFame: 200019,
    sampleSize: 2,
    skills: [
      { name: '류심', learned: 1, levels: [[1, 1]] },
      {
        name: '발도',
        learned: 2,
        levels: [
          [1, 1],
          [13, 1]
        ]
      }
    ],
    evolutions: [{ name: '발도', type1: 1, type2: 1 }],
    enhancements: [{ name: '발도', type1: 0, type2: 2 }],
    chainSampleSize: 0,
    chains: []
  }
  assert.deepEqual(await readJobSkillAdoption(client, job), expected)

  const get = async (snapshotDate) => {
    const dateQuery = snapshotDate !== undefined ? `&snapshotDate=${snapshotDate}` : ''
    const response = await fetch(
      new URL(
        `/stats/skills?jobId=${jobId}&jobGrowId=${jobGrowId}${dateQuery}`,
        'http://127.0.0.1:3000'
      )
    )
    assert.equal(response.status, 200)

    return response.json()
  }
  assert.deepEqual(await get(), {
    computedAt: null,
    topCount: SKILL_STYLE_SAMPLE_TOP_COUNT,
    levelCaps: [],
    minFame: null,
    sampleSize: 0,
    skills: [],
    evolutions: [],
    enhancements: [],
    chainSampleSize: 0,
    chains: []
  })
  const computedAt = new Date('2026-11-08T15:00:00.000Z')
  await saveJobSkillAdoption(client, { ...job, computedAt, adoption: expected })
  const answer = await get()
  assert.deepEqual(answer, {
    computedAt: computedAt.toISOString(),
    topCount: SKILL_STYLE_SAMPLE_TOP_COUNT,
    levelCaps: [],
    ...expected
  })
  // 요청은 계산하지 않으므로 저장 뒤 받은 스킬 스타일은 다음 job 실행 전까지 응답에 들지 않는다.
  await recordCharacterSkillStyle(client, style('adopt-20', learnedAll))
  assert.deepEqual(await get(), answer)

  const snapshotComputedAt = new Date('2026-12-02T10:00:00.000Z')
  const snapshotAdoption = {
    ...expected,
    minFame: 200021,
    sampleSize: 1,
    skills: [{ name: '발도', learned: 1, levels: [[13, 1]] }],
    evolutions: [{ name: '발도', type1: 1, type2: 0 }],
    enhancements: [{ name: '발도', type1: 0, type2: 1 }]
  }

  const snapshotDate = new Date('2026-12-02T00:00:00Z')
  await client.skillAdoptionDateSnapshot.create({
    data: { ...job, role: 'all', snapshotDate, computedAt: snapshotComputedAt, ...snapshotAdoption }
  })
  assert.deepEqual(await get('2026-12-02'), {
    computedAt: snapshotComputedAt.toISOString(),
    topCount: SKILL_STYLE_SAMPLE_TOP_COUNT,
    levelCaps: [],
    ...snapshotAdoption
  })
  assert.deepEqual(await get(), answer)
  assert.deepEqual(await get('2026-12-10'), {
    computedAt: null,
    topCount: SKILL_STYLE_SAMPLE_TOP_COUNT,
    levelCaps: [],
    minFame: null,
    sampleSize: 0,
    skills: [],
    evolutions: [],
    enhancements: [],
    chainSampleSize: 0,
    chains: []
  })

  const chainJob = { jobId: 'synthetic-adopt-chain-job', jobGrowId: 'synthetic-adopt-chain-grow' }
  const chains = [
    ['A', 'B', 'C', 'D'],
    ['A', 'B', 'C', 'D'],
    ['A', 'B', 'C', 'D'],
    ['D', 'C', 'B', 'A'],
    ['A', null, 'B', null],
    ['A', null, 'B', null],
    ['G', null, null, null],
    ['F', null, null, null],
    ['E', null, null, null],
    [null, null, null, null],
    null
  ]

  for (const [index, chain] of chains.entries()) {
    const characterId = `adopt-chain-${index}`

    await recordCharacterBasic(
      client,
      basic(characterId, 190000 + index, chainJob.jobGrowId, chainJob.jobId)
    )
    await recordCharacterSkillStyle(
      client,
      style(characterId, {
        job: chainJob.jobId,
        grow: chainJob.jobGrowId,
        skills: [{ name: 'A', level: 1 }],
        chain
      })
    )
  }

  const chainAdoption = await readJobSkillAdoption(client, chainJob)
  assert.equal(chainAdoption.sampleSize, 11)
  assert.equal(chainAdoption.chainSampleSize, 10)
  assert.deepEqual(chainAdoption.chains, [
    { skills: ['A', 'B', 'C', 'D'], count: 3 },
    { skills: ['A', null, 'B', null], count: 2 },
    { skills: ['D', 'C', 'B', 'A'], count: 1 },
    { skills: ['E', null, null, null], count: 1 },
    { skills: ['F', null, null, null], count: 1 }
  ])

  const floorJob = { jobId: 'synthetic-adopt-floor-job', jobGrowId: 'synthetic-adopt-floor-grow' }
  for (const [characterId, fame] of [
    ['adopt-at-floor', SKILL_STYLE_SAMPLE_MIN_FAME],
    ['adopt-below-floor', SKILL_STYLE_SAMPLE_MIN_FAME - 1]
  ]) {
    await recordCharacterBasic(client, basic(characterId, fame, floorJob.jobGrowId, floorJob.jobId))
    await recordCharacterSkillStyle(
      client,
      style(characterId, { ...learnedAll, job: floorJob.jobId, grow: floorJob.jobGrowId })
    )
  }

  const floorAdoption = await readJobSkillAdoption(client, floorJob)
  assert.equal(floorAdoption.minFame, SKILL_STYLE_SAMPLE_MIN_FAME)
  assert.equal(floorAdoption.sampleSize, 1)

  const plainJob = { jobId: 'synthetic-adopt-plain-job', jobGrowId: 'synthetic-adopt-plain-grow' }
  await recordCharacterBasic(client, {
    ...basic('adopt-not-awakened', 300000, plainJob.jobGrowId, plainJob.jobId),
    jobGrowName: '합성전직'
  })
  await recordCharacterSkillStyle(
    client,
    style('adopt-not-awakened', { ...learnedAll, job: plainJob.jobId, grow: plainJob.jobGrowId })
  )
  assert.equal((await readJobSkillAdoption(client, plainJob)).sampleSize, 0)
} finally {
  await client.$disconnect()
}

import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { createDatabaseClient } from '@dfragon/database'
import {
  type WorldBossRankingJob,
  worldBossRankingsResponseSchema
} from '@dfragon/lib/world-boss-rankings'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import { DatabaseWorldBossRankingsRepository } from '#infrastructure/database/index.js'
import type { WorldBossRankingsRepository } from '#application/world-boss-rankings/repository.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'

const rankingsPath = '/world-boss/rankings'
const noRankings = { weekStart: null, entries: [] }
const job = { jobName: '합성직업 A', jobGrowName: '합성전직 A' }
const otherGrow = { jobName: job.jobName, jobGrowName: '합성전직 B' }
const otherJob = { jobName: '합성직업 B', jobGrowName: job.jobGrowName }
const oldJob = { jobName: '합성직업 C', jobGrowName: '합성전직 C' }
const characterId = 'a'.repeat(32)
const entry = {
  ...job,
  rank: 2,
  serverId: 'cain',
  characterName: '합성캐릭터',
  characterId
}

async function listen(t: TestContext, worldBossRankings?: WorldBossRankingsRepository) {
  const unused = async (): Promise<never> => assert.fail('Neople을 호출하면 안 된다')
  const catalog = new CatalogService(unused)
  const { app } = await createApiHttpApp({
    search: { searchCharacters: unused },
    details: { fetchDetails: unused, catalog },
    todayGrade: { fetchShopGrade: unused },
    worldBossRankings,
    writeAccessLog: () => undefined
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')

  return app.getUrl()
}

function rankingsQuery(filter: WorldBossRankingJob) {
  return `${rankingsPath}?${new URLSearchParams(filter)}`
}

async function readRankings(origin: string, path = rankingsPath) {
  const response = await fetch(new URL(path, origin))
  assert.equal(response.status, 200)

  return worldBossRankingsResponseSchema.parse(await response.json())
}

test('월드보스 랭킹은 DB 설정이 없으면 빈 응답을 반환한다', async (t) => {
  const origin = await listen(t)

  assert.deepEqual(await readRankings(origin), noRankings)
})

test('월드보스 랭킹은 직업과 전직을 함께 받고 정밀도를 유지한 점수를 반환한다', async (t) => {
  const score = BigInt(Number.MAX_SAFE_INTEGER)
  const origin = await listen(t, {
    async read(filter) {
      assert.deepEqual(filter, job)

      return {
        weekStart: '2026-12-24',
        entries: [{ ...entry, score }]
      }
    }
  })

  assert.deepEqual(await readRankings(origin, rankingsQuery(job)), {
    weekStart: '2026-12-24',
    entries: [{ ...entry, score: Number.MAX_SAFE_INTEGER }]
  })
})

test('월드보스 랭킹은 일부만 지정하거나 비어 있거나 중복된 직업 필터를 거절한다', async (t) => {
  const origin = await listen(t, { read: async () => assert.fail('DB를 조회하면 안 된다') })

  for (const query of [
    'jobName=job',
    'jobGrowName=grow',
    'jobName=&jobGrowName=grow',
    'jobName=job&jobGrowName=%20',
    'jobName=job&jobName=other&jobGrowName=grow'
  ]) {
    const response = await fetch(new URL(`${rankingsPath}?${query}`, origin))
    assert.equal(response.status, 400, query)
    await response.body?.cancel()
  }
})

test('월드보스 랭킹은 안전한 정수 범위를 벗어난 점수를 보내지 않는다', async (t) => {
  const origin = await listen(t, {
    read: async () => ({
      weekStart: '2026-12-24',
      entries: [{ ...entry, score: 9007199254740993n }]
    })
  })
  const response = await fetch(new URL(rankingsPath, origin))

  assert.equal(response.status, 500)
  await response.body?.cancel()
})

const dbPort = process.env.WORLD_BOSS_RANKINGS_TEST_PORT

test('월드보스 랭킹은 최신 주차에서 전체 점수와 전직 순위로 각각 10명을 고르고 유일한 캐릭터만 연결한다', {
  skip: !dbPort
}, async (t) => {
  const databasePort = Number(dbPort)
  const client = createDatabaseClient({
    host: '127.0.0.1',
    port: databasePort,
    database: 'world_boss_test',
    username: 'synthetic',
    password: 'synthetic'
  })
  const origin = await listen(t, new DatabaseWorldBossRankingsRepository(client))
  const weekStart = new Date('2026-12-24')
  const previousWeek = new Date('2026-12-17')
  let adventureId: bigint | undefined

  t.after(async () => {
    try {
      if (adventureId !== undefined) {
        await client.$transaction([
          client.worldBossRanking.deleteMany({
            where: { weekStart: { in: [weekStart, previousWeek] } }
          }),
          client.character.deleteMany({ where: { adventureId } }),
          client.adventure.delete({ where: { id: adventureId } })
        ])
      }
    } finally {
      await client.$disconnect()
    }
  })
  assert.deepEqual(await readRankings(origin), noRankings)

  const adventure = await client.adventure.create({ data: { name: '합성월드보스모험단' } })
  adventureId = adventure.id
  const duplicateId = 'b'.repeat(32)
  const secondDuplicateId = 'c'.repeat(32)
  const otherServerId = 'd'.repeat(32)
  const otherJobId = 'e'.repeat(32)
  const storedCandidates = [
    { characterId, characterName: '합성1', jobName: job.jobName, serverId: 'cain' },
    { characterId: duplicateId, characterName: '합성2', jobName: job.jobName, serverId: 'cain' },
    {
      characterId: secondDuplicateId,
      characterName: '합성2',
      jobName: job.jobName,
      serverId: 'cain'
    },
    { characterId: otherServerId, characterName: '합성3', jobName: job.jobName, serverId: 'prey' },
    {
      characterId: otherJobId,
      characterName: '합성4',
      jobName: otherJob.jobName,
      serverId: 'cain'
    },
    { characterId: 'invalid-id', characterName: '합성5', jobName: job.jobName, serverId: 'cain' }
  ]
  const jobEntries = Array.from({ length: 11 }, (_, index) => {
    const rank = index + 1
    const score = rank === 11 ? 1200n : BigInt(1001 - rank)

    return {
      ...job,
      weekStart,
      rank,
      score,
      serverId: 'cain',
      characterName: `합성${rank}`
    }
  })
  await client.worldBossRanking.create({
    data: {
      ...oldJob,
      weekStart: previousWeek,
      rank: 1,
      score: 5000n,
      serverId: 'cain',
      characterName: '합성이전주'
    }
  })
  await client.$transaction(async (transaction) => {
    const data = storedCandidates.map((candidate) => ({ ...candidate, adventureId: adventure.id }))
    await transaction.character.createMany({ data })
    await transaction.worldBossRanking.createMany({
      data: [
        ...jobEntries,
        {
          ...otherGrow,
          weekStart,
          rank: 1,
          score: 1000n,
          serverId: 'cain',
          characterName: '합성B'
        },
        {
          ...otherGrow,
          weekStart,
          rank: 2,
          score: 1000n,
          serverId: 'cain',
          characterName: '합성D'
        },
        { ...otherJob, weekStart, rank: 1, score: 1000n, serverId: 'cain', characterName: '합성C' }
      ]
    })

    const beforeCommit = await readRankings(origin)
    assert.equal(beforeCommit.weekStart, '2026-12-17')
    assert.deepEqual(
      beforeCommit.entries.map(({ characterName }) => characterName),
      ['합성이전주']
    )
  })

  const overall = await readRankings(origin)
  assert.equal(overall.weekStart, '2026-12-24')
  assert.deepEqual(
    overall.entries.map(({ characterName }) => characterName),
    ['합성11', '합성1', '합성B', '합성C', '합성D', '합성2', '합성3', '합성4', '합성5', '합성6']
  )

  const filtered = await readRankings(origin, rankingsQuery(job))
  assert.deepEqual(
    filtered.entries.map(({ rank }) => rank),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
  )
  assert.deepEqual(
    filtered.entries.map((row) => row.characterId),
    [characterId, null, null, null, null, null, null, null, null, null]
  )

  assert.deepEqual(await readRankings(origin, rankingsQuery(oldJob)), {
    weekStart: '2026-12-24',
    entries: []
  })
})

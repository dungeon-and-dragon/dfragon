import assert from 'node:assert/strict'
import test from 'node:test'
import type {
  CharacterStats,
  CharacterStatsSnapshot,
  JobSkillAdoption,
  JobSkillAdoptionQuery,
  SetAdoptionReplacement,
  SkillAdoptionDateSnapshots,
  SkillAdoptionSampleFilter,
  SkillStyleSampleJob
} from '@dfragon/database'
import type { StatsJobRepository } from '../src/application/ranking-stats/repository.js'
import {
  StatsJobService,
  createCharacterStatsJob,
  createItemAdoptionJob,
  createSetAdoptionJob,
  createSkillAdoptionJob,
  createSkillAdoptionPatchRefreshJob,
  createSkillAdoptionSnapshotJob
} from '../src/application/ranking-stats/stats-jobs.js'

// 합성 값이다. DB 읽기와 저장은 저장 행을 메모리에 두는 fake이며, 실제 DB의 덮어쓰기와 삭제는 container-stats-snapshot-check.mjs가,
// 세트 선택 수의 집계와 교체는 container-set-adoption-check.mjs가, 무기와 유일 장비는 container-item-adoption-check.mjs가 확인한다.
const stats: CharacterStats = {
  total: 3,
  servers: [{ serverId: 'cain', count: 3 }],
  jobs: [
    {
      jobId: 'synthetic-job',
      jobGrowId: 'synthetic-grow',
      jobName: '귀검사(남)',
      jobGrowName: '眞 웨펀마스터',
      count: 2,
      averageFame: 70000.5,
      fameBuckets: [{ from: 70000, to: 80000, count: 2 }]
    },
    {
      jobId: 'synthetic-job',
      jobGrowId: 'synthetic-base',
      jobName: '귀검사(남)',
      jobGrowName: '없음',
      count: 1,
      averageFame: null,
      fameBuckets: []
    }
  ],
  fameDistribution: [{ from: 70000, to: 71000, count: 2 }]
}

// Neople /df/jobs의 프리스트(남)와 眞 크루세이더 ID다.
const maleCrusader = {
  jobId: 'f6a4ad30555b99b499c07835f87ce522',
  jobGrowId: '37495b941da3b1661bc900e68ef3b2c6'
}
const weaponMaster = { jobId: 'synthetic-job', jobGrowId: 'synthetic-grow' }
const blade = { jobId: 'synthetic-job', jobGrowId: 'synthetic-blade' }

const adoptionFor = ({ jobGrowId, role }: JobSkillAdoptionQuery): JobSkillAdoption => {
  const name = `${jobGrowId}:${role ?? 'all'}`

  return {
    minFame: 70000,
    sampleSize: 1,
    skills: [{ name, learned: 1, levels: [[1, 1]] }],
    evolutions: [],
    enhancements: [],
    chainSampleSize: 1,
    chains: [{ skills: [name, null, null, null], count: 1 }]
  }
}

function minutesAfterMidnight(minutes: number): Date {
  return new Date(Date.UTC(2026, 10, 10, 15, minutes))
}

function sequentialClock() {
  let minutes = 0

  return () => minutesAfterMidnight(minutes++)
}

function memoryStatsStore({
  famedJobGrows = [] as SkillStyleSampleJob[],
  failOn = undefined as string | undefined
} = {}) {
  const savedStats: CharacterStatsSnapshot[] = []
  const adoptionRows = new Map<string, { computedAt: Date; adoption: JobSkillAdoption }>()
  const setReplacements: SetAdoptionReplacement[] = []
  const itemReplacements: SetAdoptionReplacement[] = []
  const adoptionFilters: (SkillAdoptionSampleFilter | undefined)[] = []
  const dateSnapshots: SkillAdoptionDateSnapshots[] = []
  const store: StatsJobRepository = {
    readCharacterStats: async () => stats,
    saveCharacterStats: async (snapshot) => {
      savedStats.splice(0, savedStats.length, snapshot)
    },
    readFamedJobGrows: async () => famedJobGrows,
    readJobSkillAdoption: async (job, filter) => {
      if (job.jobGrowId === failOn) {
        throw new Error('synthetic read failure')
      }

      adoptionFilters.push(filter)

      return adoptionFor(job)
    },
    saveJobSkillAdoption: async ({ jobId, jobGrowId, role, computedAt, adoption }) => {
      adoptionRows.set(`${jobId}/${jobGrowId}/${role ?? 'all'}`, { computedAt, adoption })
    },
    replaceSkillAdoptionDateSnapshots: async (snapshots) => {
      dateSnapshots.push(snapshots)
    },
    deleteJobSkillAdoptionComputedBefore: async (before) => {
      let deleted = 0
      for (const [key, { computedAt }] of adoptionRows) {
        if (computedAt < before) {
          adoptionRows.delete(key)
          deleted++
        }
      }

      return deleted
    },
    replaceSetAdoption: async (replacement) => {
      setReplacements.push(replacement)

      return 42
    },
    replaceItemAdoption: async (replacement) => {
      itemReplacements.push(replacement)

      return 7
    }
  }

  return {
    store,
    savedStats,
    adoptionRows,
    adoptionFilters,
    dateSnapshots,
    setReplacements,
    itemReplacements
  }
}

const ignoreProgress = { reportProgress: () => {} }

test('통계 job은 계산을 시작한 시각과 직업별 평균 명성을 반올림한 통계를 저장한다', async () => {
  const { store, savedStats } = memoryStatsStore()
  const clock = sequentialClock()
  // 계산 중에 시계를 한 칸 진행해, 계산을 끝낸 시각을 저장하면 실패하게 한다.
  const readWhileTimePasses = async () => {
    clock()

    return store.readCharacterStats()
  }
  const job = createCharacterStatsJob(
    new StatsJobService({ ...store, readCharacterStats: readWhileTimePasses }, clock)
  )

  const summary = await job.run({}, ignoreProgress)

  assert.deepEqual(savedStats, [
    {
      computedAt: minutesAfterMidnight(0),
      total: 3,
      servers: [{ serverId: 'cain', count: 3 }],
      jobs: [
        { ...stats.jobs[0], averageFame: 70001 },
        { ...stats.jobs[1], averageFame: null }
      ],
      fameDistribution: [{ from: 70000, to: 71000, count: 2 }]
    }
  ])
  assert.deepEqual(summary, { total: 3 })
})

test('스킬 채택률 job은 전직마다 저장하고 남성 크루세이더는 전체, 딜러, 버퍼를 따로 저장한다', async () => {
  const { store, adoptionRows } = memoryStatsStore({ famedJobGrows: [weaponMaster, maleCrusader] })
  const job = createSkillAdoptionJob(new StatsJobService(store, sequentialClock()))
  const progress: [number, number | undefined][] = []

  await job.run({}, { reportProgress: (done, total) => progress.push([done, total]) })

  const crusaderKey = `${maleCrusader.jobId}/${maleCrusader.jobGrowId}`
  assert.deepEqual(
    [...adoptionRows.keys()].sort(),
    [
      `${crusaderKey}/all`,
      `${crusaderKey}/buffer`,
      `${crusaderKey}/dealer`,
      'synthetic-job/synthetic-grow/all'
    ].sort()
  )
  assert.deepEqual(
    adoptionRows.get(`${crusaderKey}/dealer`)?.adoption,
    adoptionFor({ ...maleCrusader, role: 'dealer' })
  )
  assert.deepEqual(progress, [
    [0, 2],
    [1, 2],
    [2, 2]
  ])
})

test('다시 돌리면 행을 덮어쓰고 명성 있는 캐릭터가 없어진 전직의 행만 지운다', async () => {
  const famedJobGrows = [weaponMaster, blade]
  const { store, adoptionRows } = memoryStatsStore({ famedJobGrows })
  const job = createSkillAdoptionJob(new StatsJobService(store, sequentialClock()))
  await job.run({}, ignoreProgress)
  const firstComputedAt = adoptionRows.get('synthetic-job/synthetic-grow/all')?.computedAt

  famedJobGrows.splice(1, 1)
  const summary = await job.run({}, ignoreProgress)

  assert.deepEqual([...adoptionRows.keys()], ['synthetic-job/synthetic-grow/all'])
  assert.notDeepEqual(
    adoptionRows.get('synthetic-job/synthetic-grow/all')?.computedAt,
    firstComputedAt
  )
  assert.deepEqual(summary, { jobGrows: 1, deleted: 1 })
})

test('중간 전직의 계산이 실패하면 지난 실행의 행을 지우지 않는다', async () => {
  const { store, adoptionRows } = memoryStatsStore({
    famedJobGrows: [weaponMaster, blade],
    failOn: blade.jobGrowId
  })
  adoptionRows.set('synthetic-job/old-grow/all', {
    computedAt: minutesAfterMidnight(-60),
    adoption: adoptionFor(blade)
  })

  await assert.rejects(
    createSkillAdoptionJob(new StatsJobService(store, sequentialClock())).run({}, ignoreProgress)
  )

  assert.ok(adoptionRows.has('synthetic-job/old-grow/all'))
})

test('매일 도는 스킬 채택률 job은 패치 뒤 갱신과 같은 상위 500명 중 활성 캐릭터의 패치 이후 기록만 센다', async () => {
  const { store, adoptionFilters } = memoryStatsStore({ famedJobGrows: [weaponMaster] })

  await createSkillAdoptionJob(new StatsJobService(store, sequentialClock())).run(
    {},
    ignoreProgress
  )

  await createSkillAdoptionPatchRefreshJob(new StatsJobService(store, sequentialClock())).run(
    {},
    ignoreProgress
  )

  const filter = {
    activeOnly: true,
    topCount: 500,
    fetchedFrom: new Date('2026-12-02T20:00:00Z'),
    fetchedBefore: undefined
  }

  assert.deepEqual(adoptionFilters, [filter, filter])
})

test('스킬 채택률 날짜 저장 job은 상위 500명 안의 활성 표본과 받은 시각 범위로 세어 전직, 역할마다 한 행을 그 날짜로 한 번에 바꾼다', async () => {
  const { store, adoptionFilters, dateSnapshots, adoptionRows } = memoryStatsStore({
    famedJobGrows: [weaponMaster, maleCrusader]
  })
  const job = createSkillAdoptionSnapshotJob(new StatsJobService(store, sequentialClock()))
  const progress: [number, number | undefined][] = []

  const summary = await job.run(
    {
      snapshotDate: '2026-12-02',
      fetchedFrom: '2026-11-25T05:00:00+09:00',
      fetchedBefore: '2026-12-03T05:00:00+09:00'
    },
    { reportProgress: (done, total) => progress.push([done, total]) }
  )

  const filter = {
    activeOnly: true,
    topCount: 500,
    fetchedFrom: new Date('2026-11-24T20:00:00Z'),
    fetchedBefore: new Date('2026-12-02T20:00:00Z')
  }

  assert.deepEqual(adoptionFilters, [filter, filter, filter, filter])
  assert.equal(dateSnapshots.length, 1)
  assert.equal(dateSnapshots[0]?.snapshotDate, '2026-12-02')
  assert.deepEqual(
    dateSnapshots[0]?.snapshots.map(({ jobGrowId, role, adoption }) => [jobGrowId, role, adoption]),
    [
      [weaponMaster.jobGrowId, undefined, adoptionFor(weaponMaster)],
      [maleCrusader.jobGrowId, undefined, adoptionFor(maleCrusader)],
      [maleCrusader.jobGrowId, 'dealer', adoptionFor({ ...maleCrusader, role: 'dealer' })],
      [maleCrusader.jobGrowId, 'buffer', adoptionFor({ ...maleCrusader, role: 'buffer' })]
    ]
  )
  assert.equal(adoptionRows.size, 0)
  assert.deepEqual(progress, [
    [0, 2],
    [1, 2],
    [2, 2]
  ])
  assert.deepEqual(summary, { jobGrows: 2, rows: 4 })
  assert.equal(job.schedule, undefined)
})

test('스킬 채택률 날짜 저장 job은 받은 시각 범위를 주지 않으면 상위 500명 안의 활성 표본만 고른다', async () => {
  const { store, adoptionFilters } = memoryStatsStore({ famedJobGrows: [weaponMaster] })

  await createSkillAdoptionSnapshotJob(new StatsJobService(store, sequentialClock())).run(
    { snapshotDate: '2026-12-10' },
    ignoreProgress
  )

  assert.deepEqual(adoptionFilters, [
    { activeOnly: true, topCount: 500, fetchedFrom: undefined, fetchedBefore: undefined }
  ])
})

test('패치 뒤 스킬 채택률 갱신 job은 매시 30분에 패치 뒤 받은 스킬 스타일로 세어 패치 날짜의 값을 바꾼다', async () => {
  const { store, adoptionFilters, dateSnapshots } = memoryStatsStore({
    famedJobGrows: [weaponMaster]
  })
  const job = createSkillAdoptionPatchRefreshJob(new StatsJobService(store, sequentialClock()))

  const summary = await job.run({}, ignoreProgress)

  assert.equal(job.schedule, '30 * * * *')
  assert.deepEqual(adoptionFilters, [
    {
      activeOnly: true,
      topCount: 500,
      fetchedFrom: new Date('2026-12-02T20:00:00Z'),
      fetchedBefore: undefined
    }
  ])
  assert.deepEqual(
    dateSnapshots.map(({ snapshotDate }) => snapshotDate),
    ['2026-12-03']
  )
  assert.deepEqual(summary, { jobGrows: 1, rows: 1 })
  assert.equal(job.argsSchema.safeParse({ snapshotDate: '2026-12-03' }).success, false)
})

test('스킬 채택률 날짜 저장 job은 날짜 없이, 시간대 없는 시각, 모르는 인자, 빈 시각 범위로 실행하지 않는다', () => {
  const { store } = memoryStatsStore()
  const { argsSchema } = createSkillAdoptionSnapshotJob(new StatsJobService(store))

  assert.equal(argsSchema.safeParse({}).success, false)
  assert.equal(argsSchema.safeParse({ snapshotDate: '2026-12-02T00:00:00Z' }).success, false)
  assert.equal(
    argsSchema.safeParse({ snapshotDate: '2026-12-02', fetchedBefore: '2026-12-03T05:00:00' })
      .success,
    false
  )
  assert.equal(
    argsSchema.safeParse({ snapshotDate: '2026-12-02', fetchBefore: '2026-12-03T05:00:00+09:00' })
      .success,
    false
  )
  assert.equal(
    argsSchema.safeParse({
      snapshotDate: '2026-12-10',
      fetchedFrom: '2026-12-03T05:00:00+09:00',
      fetchedBefore: '2026-12-02T20:00:00Z'
    }).success,
    false
  )
  assert.equal(
    argsSchema.safeParse({
      snapshotDate: '2026-12-10',
      fetchedFrom: '2026-12-03T05:00:00+09:00',
      fetchedBefore: '2026-12-02T20:00:00.001Z'
    }).success,
    true
  )
})

test('스킬 채택률 날짜 저장 job은 중간 전직의 계산이 실패하면 그 날짜의 행을 바꾸지 않는다', async () => {
  const { store, dateSnapshots } = memoryStatsStore({
    famedJobGrows: [weaponMaster, blade],
    failOn: blade.jobGrowId
  })

  await assert.rejects(
    createSkillAdoptionSnapshotJob(new StatsJobService(store, sequentialClock())).run(
      { snapshotDate: '2026-12-02' },
      ignoreProgress
    )
  )

  assert.deepEqual(dateSnapshots, [])
})

test('세트 선택 비율 job은 매일 0시에 돌며 계산을 시작한 시각과 남성 크루세이더 전직으로 표를 바꾸고 조합 수를 남긴다', async () => {
  const { store, setReplacements } = memoryStatsStore()
  const job = createSetAdoptionJob(new StatsJobService(store, sequentialClock()))

  const summary = await job.run({}, ignoreProgress)

  assert.equal(job.name, 'set-adoption')
  assert.equal(job.schedule, '0 0 * * *')
  assert.deepEqual(setReplacements, [{ computedAt: minutesAfterMidnight(0), maleCrusader }])
  assert.deepEqual(summary, { combinations: 42 })
})

test('무기, 유일 장비 선택 비율 job은 매일 0시에 돌며 계산을 시작한 시각과 남성 크루세이더 전직으로 표를 바꾸고 아이템 행 수를 남긴다', async () => {
  const { store, itemReplacements } = memoryStatsStore()
  const job = createItemAdoptionJob(new StatsJobService(store, sequentialClock()))

  const summary = await job.run({}, ignoreProgress)

  assert.equal(job.name, 'item-adoption')
  assert.equal(job.schedule, '0 0 * * *')
  assert.deepEqual(itemReplacements, [{ computedAt: minutesAfterMidnight(0), maleCrusader }])
  assert.deepEqual(summary, { items: 7 })
})

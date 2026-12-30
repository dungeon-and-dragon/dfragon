import assert from 'node:assert/strict'
import test from 'node:test'
import type {
  JobSkillAdoption,
  JobSkillAdoptionQuery,
  SetAdoptionReplacement,
  SkillAdoptionSampleFilter,
  SkillStyleSampleJob
} from '@dfragon/database'
import { DEFAULT_STATS_SETTINGS } from '@dfragon/lib/stats-settings'
import type { StatsJobRepository } from '../src/application/ranking-stats/repository.js'
import {
  StatsJobService,
  createItemAdoptionJob,
  createSetAdoptionJob,
  createSkillAdoptionJob
} from '../src/application/ranking-stats/stats-jobs.js'

// 합성 값이다. DB 읽기와 저장은 저장 행을 메모리에 두는 fake이며, 실제 DB의 덮어쓰기와 삭제는 container-stats-snapshot-check.mjs가,
// 세트 선택 수의 집계와 교체는 container-set-adoption-check.mjs가, 무기와 유일 장비는 container-item-adoption-check.mjs가 확인한다.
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
  const adoptionRows = new Map<string, { computedAt: Date; adoption: JobSkillAdoption }>()
  const setReplacements: SetAdoptionReplacement[] = []
  const itemReplacements: SetAdoptionReplacement[] = []
  const adoptionFilters: (SkillAdoptionSampleFilter | undefined)[] = []
  const store: StatsJobRepository = {
    readStatsSetting: async () => ({ ...DEFAULT_STATS_SETTINGS, updatedAt: null }),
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

  return { store, adoptionRows, adoptionFilters, setReplacements, itemReplacements }
}

const ignoreProgress = { reportProgress: () => {} }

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

test('스킬 채택률 job은 매일 0시에 상위 500명 중 활성 캐릭터의 패치 이후 기록으로 현재 통계를 갱신한다', async () => {
  const { store, adoptionFilters } = memoryStatsStore({
    famedJobGrows: [weaponMaster]
  })
  const job = createSkillAdoptionJob(new StatsJobService(store, sequentialClock()))

  await job.run({}, ignoreProgress)

  assert.equal(job.schedule, '0 0 * * *')
  assert.deepEqual(adoptionFilters, [
    {
      activeOnly: true,
      topCount: 500,
      minFame: 117014,
      chainTopCount: 5,
      fetchedFrom: new Date('2026-12-02T20:00:00Z')
    }
  ])
})

test('채택률 job마다 설정을 한 번 읽고 전직과 역할이 바뀌어도 시작할 때 읽은 기준을 쓴다', async () => {
  const { store, adoptionFilters, setReplacements, itemReplacements } = memoryStatsStore({
    famedJobGrows: [weaponMaster, maleCrusader]
  })
  let reads = 0
  const patch = new Date('2026-12-10T05:00:00+09:00')
  store.readStatsSetting = async () => {
    reads++

    return {
      ...DEFAULT_STATS_SETTINGS,
      skillTopCount: 300,
      setTopCount: 600 + reads,
      minFame: 120000 + reads,
      skillChainTopCount: 7,
      lastPatchStartedAt: patch,
      updatedAt: patch
    }
  }
  const service = new StatsJobService(store, sequentialClock())

  await createSkillAdoptionJob(service).run({}, ignoreProgress)
  assert.equal(reads, 1)
  assert.equal(adoptionFilters.length, 4)
  for (const filter of adoptionFilters) {
    assert.deepEqual(filter, {
      activeOnly: true,
      topCount: 300,
      minFame: 120001,
      chainTopCount: 7,
      fetchedFrom: patch
    })
  }

  await createSetAdoptionJob(service).run({}, ignoreProgress)
  assert.equal(reads, 2)
  assert.equal(setReplacements[0].topCount, 602)
  assert.equal(setReplacements[0].minFame, 120002)

  await createItemAdoptionJob(service).run({}, ignoreProgress)
  assert.equal(reads, 3)
  assert.equal(itemReplacements[0].topCount, 603)
  assert.equal(itemReplacements[0].minFame, 120003)
})

test('세트 선택 비율 job은 매일 0시에 돌며 계산을 시작한 시각과 남성 크루세이더 전직으로 표를 바꾸고 조합 수를 남긴다', async () => {
  const { store, setReplacements } = memoryStatsStore()
  const job = createSetAdoptionJob(new StatsJobService(store, sequentialClock()))

  const summary = await job.run({}, ignoreProgress)

  assert.equal(job.name, 'set-adoption')
  assert.equal(job.schedule, '0 0 * * *')
  assert.deepEqual(setReplacements, [
    { computedAt: minutesAfterMidnight(0), maleCrusader, topCount: 500, minFame: 117014 }
  ])
  assert.deepEqual(summary, { combinations: 42 })
})

test('무기, 유일 장비 선택 비율 job은 매일 0시에 돌며 계산을 시작한 시각과 남성 크루세이더 전직으로 표를 바꾸고 아이템 행 수를 남긴다', async () => {
  const { store, itemReplacements } = memoryStatsStore()
  const job = createItemAdoptionJob(new StatsJobService(store, sequentialClock()))

  const summary = await job.run({}, ignoreProgress)

  assert.equal(job.name, 'item-adoption')
  assert.equal(job.schedule, '0 0 * * *')
  assert.deepEqual(itemReplacements, [
    { computedAt: minutesAfterMidnight(0), maleCrusader, topCount: 500, minFame: 117014 }
  ])
  assert.deepEqual(summary, { items: 7 })
})

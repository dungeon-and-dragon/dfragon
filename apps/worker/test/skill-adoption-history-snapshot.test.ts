import assert from 'node:assert/strict'
import test from 'node:test'
import type {
  CharacterSkillStyleHistorySource,
  JobSkillAdoptionQuery,
  SkillAdoptionDateSnapshots,
  SkillAdoptionStyle,
  SkillStyleSampleCharacter,
  SkillStyleSampleJob
} from '@dfragon/database'
import { parseCharacterSkillStyle } from '@dfragon/server-core/infrastructure/neople/index.js'
import type { SkillAdoptionHistorySnapshotRepository } from '../src/application/ranking-stats/repository.js'
import {
  SkillAdoptionHistorySnapshotService,
  createSkillAdoptionHistorySnapshotJob
} from '../src/application/ranking-stats/skill-adoption-history-snapshot.js'

// 합성 값이다. 원문은 Neople 스킬 스타일 응답 모양만 따른 값이고, DB 읽기와 저장은 메모리 fake다.
// 이력의 시각 선택과 채택 수 계산은 packages/database/test/skill-adoption-snapshot.test.mjs가 확인한다.

// Neople /df/jobs의 프리스트(남)와 眞 크루세이더 ID다.
const maleCrusader = {
  jobId: 'f6a4ad30555b99b499c07835f87ce522',
  jobGrowId: '37495b941da3b1661bc900e68ef3b2c6'
}
const weaponMaster = { jobId: 'synthetic-job', jobGrowId: 'synthetic-grow' }
const OBSERVED_AT = new Date('2026-12-01T00:00:00Z')

const key = (characterId: string): SkillStyleSampleCharacter => ({ serverId: 'cain', characterId })

const body = (skillName: string) => ({
  skill: {
    hash: 'synthetic-hash',
    style: {
      active: [{ skillId: 'active-a', name: skillName, level: 13, requiredLevel: 1 }],
      passive: [],
      evolution: [{ skillId: 'active-a', type: 2 }],
      enhancement: [],
      chain: null
    }
  }
})

type Source = Omit<CharacterSkillStyleHistorySource, 'serverId' | 'characterId'>

const source = (skillName: string, job: SkillStyleSampleJob | null = weaponMaster): Source => ({
  observedAt: OBSERVED_AT,
  jobId: job?.jobId ?? null,
  jobGrowId: job?.jobGrowId ?? null,
  body: body(skillName)
})

function memoryStore({
  famedJobGrows = [weaponMaster] as SkillStyleSampleJob[],
  sample = [] as string[],
  sources = new Map<string, Source>()
} = {}) {
  const sampleOptions: { topCount: number }[] = []
  const sourceOptions: { observedBefore: Date }[] = []
  const sourceBatches: number[] = []
  const counted: SkillAdoptionStyle[][] = []
  const replaced: SkillAdoptionDateSnapshots[] = []
  const store: SkillAdoptionHistorySnapshotRepository = {
    readFamedJobGrows: async () => famedJobGrows,
    readSample: async (_query: JobSkillAdoptionQuery, options) => {
      sampleOptions.push(options)

      return { minFame: 117014, characters: sample.map(key) }
    },
    readSources: async (characters, options) => {
      sourceOptions.push(options)
      sourceBatches.push(characters.length)

      return characters.flatMap((character) => {
        const found = sources.get(character.characterId)

        if (found === undefined) {
          return []
        }

        return [{ ...character, ...found }]
      })
    },
    readAdoptionOfStyles: async (styles) => {
      counted.push([...styles])

      return {
        sampleSize: styles.length,
        skills: [],
        evolutions: [],
        enhancements: [],
        chainSampleSize: 0,
        chains: []
      }
    },
    replaceSnapshots: async (snapshots) => {
      replaced.push(snapshots)
    }
  }

  return { store, sampleOptions, sourceOptions, sourceBatches, counted, replaced }
}

const ports = { parseSkillStyle: parseCharacterSkillStyle, now: () => new Date(0) }
const args = { snapshotDate: '2026-12-02', observedBefore: '2026-12-03T05:00:00+09:00' }
const ignoreProgress = { reportProgress: () => {} }

test('스킬 채택률 이력 날짜 저장 job은 상위 1000명 표본의 이력 원문을 기준 시각으로 읽어 전직, 역할마다 한 행을 그 날짜로 한 번에 바꾼다', async () => {
  const { store, sampleOptions, sourceOptions, replaced } = memoryStore({
    famedJobGrows: [weaponMaster, maleCrusader],
    sample: ['a'],
    sources: new Map([['a', source('원문 스킬')]])
  })
  const job = createSkillAdoptionHistorySnapshotJob(
    new SkillAdoptionHistorySnapshotService(store, ports)
  )
  const progress: [number, number | undefined][] = []

  const summary = await job.run(args, {
    reportProgress: (done, total) => progress.push([done, total])
  })

  const observedBefore = new Date('2026-12-02T20:00:00Z')

  assert.deepEqual(sampleOptions, Array(4).fill({ topCount: 1000 }))
  assert.deepEqual(sourceOptions, Array(4).fill({ observedBefore }))
  assert.equal(replaced.length, 1)
  assert.equal(replaced[0]?.snapshotDate, '2026-12-02')
  assert.deepEqual(
    replaced[0]?.snapshots.map(({ jobGrowId, role, adoption }) => [
      jobGrowId,
      role,
      adoption.minFame,
      adoption.sampleSize
    ]),
    [
      [weaponMaster.jobGrowId, undefined, 117014, 1],
      [maleCrusader.jobGrowId, undefined, 117014, 0],
      [maleCrusader.jobGrowId, 'dealer', 117014, 0],
      [maleCrusader.jobGrowId, 'buffer', 117014, 0]
    ]
  )
  assert.deepEqual(progress, [
    [0, 2],
    [1, 2],
    [2, 2]
  ])
  assert.deepEqual(summary, { jobGrows: 2, rows: 4 })
  assert.equal(job.schedule, undefined)
  assert.equal(job.neopleApi, null)
})

test('원문을 이름 기준 스킬 스타일로 바꿔 세고, 원문이 없거나 그때 전직이 다르거나 읽지 못한 캐릭터는 세지 않는다', async () => {
  const otherJob = { jobId: 'synthetic-job', jobGrowId: 'previous-grow' }
  const { store, counted } = memoryStore({
    sample: ['kept', 'no-history', 'job-changed', 'no-job', 'unreadable'],
    sources: new Map([
      ['kept', source('원문 스킬')],
      ['job-changed', source('예전 전직 스킬', otherJob)],
      ['no-job', source('전직 모름', null)],
      ['unreadable', { ...source('읽지 못함'), body: { skill: null } }]
    ])
  })
  const job = createSkillAdoptionHistorySnapshotJob(
    new SkillAdoptionHistorySnapshotService(store, ports)
  )

  await job.run(args, ignoreProgress)

  assert.deepEqual(
    counted.map((styles) =>
      styles.map(({ skills, evolutions, enhancements, chain }) => ({
        skills,
        evolutions,
        enhancements,
        chain
      }))
    ),
    [
      [
        {
          skills: [{ name: '원문 스킬', level: 13 }],
          evolutions: [{ name: '원문 스킬', type: 2 }],
          enhancements: [],
          chain: null
        }
      ]
    ]
  )
})

test('표본을 500명씩 나눠 이력을 읽고 모든 캐릭터를 센다', async () => {
  const sample = Array.from({ length: 1001 }, (_, index) => `character-${index}`)
  const sources = new Map(sample.map((characterId) => [characterId, source('원문 스킬')]))
  const { store, sourceBatches, counted } = memoryStore({ sample, sources })
  const job = createSkillAdoptionHistorySnapshotJob(
    new SkillAdoptionHistorySnapshotService(store, ports)
  )

  await job.run(args, ignoreProgress)

  assert.deepEqual(sourceBatches, [500, 500, 1])
  assert.equal(counted[0]?.length, 1001)
})

test('스킬 채택률 이력 날짜 저장 job은 날짜나 기준 시각 없이, 시간대 없는 시각, 모르는 인자로 실행하지 않는다', () => {
  const { store } = memoryStore()
  const { argsSchema } = createSkillAdoptionHistorySnapshotJob(
    new SkillAdoptionHistorySnapshotService(store, ports)
  )

  assert.equal(argsSchema.safeParse(args).success, true)
  assert.equal(argsSchema.safeParse({ snapshotDate: '2026-12-02' }).success, false)
  assert.equal(argsSchema.safeParse({ observedBefore: '2026-12-03T05:00:00+09:00' }).success, false)
  assert.equal(
    argsSchema.safeParse({ ...args, observedBefore: '2026-12-03T05:00:00' }).success,
    false
  )
  assert.equal(
    argsSchema.safeParse({ ...args, fetchedBefore: '2026-12-03T05:00:00+09:00' }).success,
    false
  )
})

test('스킬 채택률 이력 날짜 저장 job은 중간 전직의 계산이 실패하면 그 날짜의 행을 바꾸지 않는다', async () => {
  const { store, replaced } = memoryStore({
    famedJobGrows: [weaponMaster, maleCrusader],
    sample: ['a'],
    sources: new Map([['a', source('원문 스킬')]])
  })
  const failing: SkillAdoptionHistorySnapshotRepository = {
    ...store,
    readSample: async (query, options) => {
      if (query.jobGrowId === maleCrusader.jobGrowId) {
        throw new Error('synthetic read failure')
      }

      return store.readSample(query, options)
    }
  }
  const job = createSkillAdoptionHistorySnapshotJob(
    new SkillAdoptionHistorySnapshotService(failing, ports)
  )

  await assert.rejects(job.run(args, ignoreProgress), /synthetic read failure/)
  assert.deepEqual(replaced, [])
})

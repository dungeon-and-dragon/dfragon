import assert from 'node:assert/strict'
import test from 'node:test'
import type { CharacterSkillStyleInput, SkillStyleSampleCharacter } from '@dfragon/database'
import { type NeopleCharacterSkillStyle, NeopleRequestFailure } from '@dfragon/neople'
import { createNeopleSkillStyle } from '../src/infrastructure/neople/skill-style-collection.js'
import type { SkillStyleCollectionPorts } from '../src/application/ranking-stats/ports.js'
import type { SkillStyleCollectionRepository } from '../src/application/ranking-stats/repository.js'
import {
  SkillStyleCollectionService,
  createSkillStyleCollectionJob
} from '../src/application/ranking-stats/skill-style-collection.js'
import { createSkillStyleRefetchJob } from '../src/application/ranking-stats/skill-style-refetch.js'

type SkillStyleCollectionDependencies = SkillStyleCollectionPorts & {
  store: SkillStyleCollectionRepository
  reportProgress: (done: number, total: number) => void
}

function collectSkillStyles({ store, reportProgress, ...ports }: SkillStyleCollectionDependencies) {
  return new SkillStyleCollectionService(store, ports).collect({}, reportProgress)
}

const NOW = new Date('2026-11-10T03:00:00Z')

// 합성 캐릭터와 스킬 스타일이다. DB는 대상 목록과 저장한 행을 메모리에 두는 fake다.
const character = (characterId: string): SkillStyleSampleCharacter => ({
  serverId: 'cain',
  characterId
})
const styleOf = (characterId: string): NeopleCharacterSkillStyle => ({
  jobId: 'synthetic-job',
  jobGrowId: 'synthetic-grow',
  skills: [{ name: `스킬-${characterId}`, level: 10 }],
  evolutions: [],
  enhancements: [],
  chain: [`스킬-${characterId}`, null, null, null]
})

type Respond = (characterId: string, attempt: number) => NeopleCharacterSkillStyle

function collection(targets: readonly SkillStyleSampleCharacter[], respond: Respond) {
  const saved: CharacterSkillStyleInput[] = []
  const pauses: number[] = []
  const progress: [number, number][] = []
  const attempts = new Map<string, number>()
  const targetReads: { refetchBefore?: Date }[] = []
  const refetchTargetReads: { topCount: number }[] = []
  const dependencies: SkillStyleCollectionDependencies = {
    store: {
      readTargets: async (options) => {
        targetReads.push(options)

        return [...targets]
      },
      readRefetchTargets: async (options) => {
        refetchTargetReads.push(options)

        return [...targets]
      },
      recordSkillStyle: async (style) => {
        saved.push(style)
      }
    },
    fetchSkillStyle: createNeopleSkillStyle({
      characterSkillStyle: async ({ characterId }) => {
        const attempt = (attempts.get(characterId) ?? 0) + 1
        attempts.set(characterId, attempt)

        return respond(characterId, attempt)
      }
    }),
    readConcurrency: () => 2,
    now: () => NOW,
    pause: async (ms) => {
      pauses.push(ms)
    },
    report: () => {},
    reportProgress: (done, total) => {
      progress.push([done, total])
    }
  }

  return { dependencies, saved, pauses, progress, attempts, targetReads, refetchTargetReads }
}

test('대상 캐릭터의 스킬 스타일을 받아 받은 시각과 함께 저장하고, 없는 캐릭터는 건너뛴다', async () => {
  const { dependencies, saved, pauses, progress } = collection(
    [character('a'), character('deleted'), character('c')],
    (characterId) => {
      if (characterId === 'deleted') {
        throw new NeopleRequestFailure('api', { characterNotFound: true })
      }

      return styleOf(characterId)
    }
  )

  const summary = await collectSkillStyles(dependencies)

  assert.deepEqual(saved, [
    { ...character('a'), ...styleOf('a'), fetchedAt: NOW },
    { ...character('c'), ...styleOf('c'), fetchedAt: NOW }
  ])
  assert.deepEqual(summary, { characters: 3, saved: 2, skipped: 1 })
  assert.deepEqual(pauses, [])
  assert.deepEqual(progress.at(-1), [3, 3])
})

for (const kind of ['unavailable', 'timeout'] as const) {
  test(`Neople ${kind}로 두 번 실패한 캐릭터만 쉬지 않고 세 번째까지 다시 받아 저장한다`, async () => {
    const { dependencies, saved, pauses, attempts } = collection(
      [character('a'), character('b'), character('c')],
      (characterId, attempt) => {
        if (characterId === 'b' && attempt < 3) {
          throw new NeopleRequestFailure(kind)
        }

        return styleOf(characterId)
      }
    )

    const summary = await collectSkillStyles(dependencies)

    assert.deepEqual(
      saved.map(({ characterId }) => characterId),
      ['a', 'b', 'c']
    )
    assert.deepEqual(summary, { characters: 3, saved: 3, skipped: 0 })
    assert.deepEqual(
      attempts,
      new Map([
        ['a', 1],
        ['b', 3],
        ['c', 1]
      ])
    )
    assert.deepEqual(pauses, [])
  })
}

test('묶음의 다른 캐릭터는 받았는데 한 캐릭터만 세 번 연속 unavailable이면 쉬지 않고 그 캐릭터만 건너뛰고 다음 묶음으로 넘어간다', async () => {
  const { dependencies, saved, pauses, progress, attempts } = collection(
    [character('a'), character('stuck'), character('c')],
    (characterId) => {
      if (characterId === 'stuck') {
        throw new NeopleRequestFailure('unavailable')
      }

      return styleOf(characterId)
    }
  )
  const reports: [string, Readonly<Record<string, string | number>>][] = []

  const summary = await collectSkillStyles({
    ...dependencies,
    report: (code, details) => {
      reports.push([code, details])
    }
  })

  assert.deepEqual(summary, { characters: 3, saved: 2, skipped: 1 })
  assert.deepEqual(
    saved.map(({ characterId }) => characterId),
    ['a', 'c']
  )
  assert.deepEqual(
    attempts,
    new Map([
      ['a', 1],
      ['stuck', 3],
      ['c', 1]
    ])
  )
  assert.deepEqual(pauses, [])
  assert.deepEqual(
    reports.filter(([code]) => code === 'SKILL_STYLE_NEOPLE_UNAVAILABLE'),
    [2, 1, 1].map((characters) => [
      'SKILL_STYLE_NEOPLE_UNAVAILABLE',
      { done: 0, characters, unavailable: 1, paused: 0 }
    ])
  )
  assert.deepEqual(
    reports.filter(([code]) => code === 'SKILL_STYLE_CHARACTER_SKIPPED'),
    [['SKILL_STYLE_CHARACTER_SKIPPED', { position: 1 }]]
  )
  assert.deepEqual(progress.at(-1), [3, 3])
})

test('묶음마다 처음 세 번 전체가 unavailable이어도 네 번째에 회복하면 캐릭터를 모두 저장한다', async () => {
  const { dependencies, saved, pauses, progress, attempts } = collection(
    [character('a'), character('b'), character('c'), character('d')],
    (characterId, attempt) => {
      if (attempt <= 3) {
        throw new NeopleRequestFailure('unavailable')
      }

      return styleOf(characterId)
    }
  )

  const summary = await collectSkillStyles(dependencies)

  assert.deepEqual(summary, { characters: 4, saved: 4, skipped: 0 })
  assert.deepEqual(
    saved.map(({ characterId }) => characterId),
    ['a', 'b', 'c', 'd']
  )
  assert.deepEqual([...attempts.values()], [4, 4, 4, 4])
  assert.deepEqual(pauses, [60_000, 120_000, 240_000, 60_000, 120_000, 240_000])
  assert.deepEqual(progress, [
    [0, 4],
    [2, 4],
    [4, 4]
  ])
})

test('Neople 실패가 아닌 오류는 수집을 실패로 끝낸다', async () => {
  const { dependencies, saved } = collection([character('a')], () => {
    throw new TypeError('합성 내부 오류')
  })

  await assert.rejects(collectSkillStyles(dependencies), TypeError)
  assert.deepEqual(saved, [])
})

test('스킬 스타일 수집 job은 매주 금요일 00:00에 돈다', () => {
  const { dependencies } = collection([], styleOf)
  const { store, reportProgress, ...ports } = dependencies

  const job = createSkillStyleCollectionJob(new SkillStyleCollectionService(store, ports))

  assert.equal(job.name, 'skill-style-collection')
  assert.equal(job.schedule, '0 0 * * 5')
})

test('스킬 스타일 수집 job은 refetchBefore를 받은 시각으로 바꿔 대상 읽기에 넘기고, 정기 실행은 인자 없이 읽는다', async () => {
  const { dependencies, targetReads } = collection([], styleOf)
  const { store, reportProgress: _progress, ...ports } = dependencies
  const job = createSkillStyleCollectionJob(new SkillStyleCollectionService(store, ports))

  await job.run(job.argsSchema.parse({}), { reportProgress: () => {} })
  await job.run(job.argsSchema.parse({ refetchBefore: '2026-12-03T05:00:00+09:00' }), {
    reportProgress: () => {}
  })

  assert.deepEqual(targetReads, [
    { refetchBefore: undefined },
    { refetchBefore: new Date('2026-12-02T20:00:00Z') }
  ])
})

test('스킬 스타일 수집 job은 시간대 없는 시각이나 모르는 인자로 실행하지 않는다', () => {
  const { dependencies } = collection([], styleOf)
  const { store, reportProgress: _progress, ...ports } = dependencies
  const { argsSchema } = createSkillStyleCollectionJob(
    new SkillStyleCollectionService(store, ports)
  )

  assert.equal(argsSchema.safeParse({ refetchBefore: '2026-12-03T05:00:00' }).success, false)
  assert.equal(argsSchema.safeParse({ refetchAfter: '2026-12-03T05:00:00+09:00' }).success, false)
})

test('스킬 스타일 다시 받기 job은 수동으로 실행하며 전직별 상위 500명으로 읽은 대상 전체를 그 순서대로 받아 저장한다', async () => {
  const { dependencies, saved, refetchTargetReads } = collection(
    [character('missing'), character('oldest'), character('older')],
    styleOf
  )
  const { store, reportProgress: _progress, ...ports } = dependencies
  const job = createSkillStyleRefetchJob(new SkillStyleCollectionService(store, ports))

  const summary = await job.run(job.argsSchema.parse({}), { reportProgress: () => {} })

  assert.equal(job.name, 'skill-style-refetch')
  assert.equal(job.schedule, undefined)
  assert.deepEqual(refetchTargetReads, [{ topCount: 500 }])
  assert.deepEqual(
    saved.map(({ characterId, fetchedAt }) => [characterId, fetchedAt]),
    [
      ['missing', NOW],
      ['oldest', NOW],
      ['older', NOW]
    ]
  )
  assert.deepEqual(summary, { characters: 3, saved: 3, skipped: 0 })
})

test('스킬 스타일 다시 받기 job은 대상이 없으면 Neople을 부르지 않고 끝난다', async () => {
  const { dependencies, attempts, saved } = collection([], styleOf)
  const { store, reportProgress: _progress, ...ports } = dependencies
  const job = createSkillStyleRefetchJob(new SkillStyleCollectionService(store, ports))

  const summary = await job.run(job.argsSchema.parse({}), { reportProgress: () => {} })

  assert.deepEqual(summary, { characters: 0, saved: 0, skipped: 0 })
  assert.equal(attempts.size, 0)
  assert.deepEqual(saved, [])
})

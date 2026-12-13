import assert from 'node:assert/strict'
import test from 'node:test'
import type {
  ClearContentWeekSamples,
  ClearJobFameSample,
  ClearWeekMoveSelection,
  ClearWeekComparison,
  ClearWeekGroupSample,
  ClearWeekRatioCount,
  ClearWeekSelection,
  ContentClearSetting,
  StoredClearPopulation
} from '@dfragon/database'
import type { HttpAppHandle } from '@dfragon/http-server'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import { formatResetDate } from '@dfragon/server-core/domain/seoul-time.js'
import type { ClearStats } from '../src/domain/content-clears/stats.js'
import type { ClearStatsRepository } from '@dfragon/server-core/application/content-clears/repository.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'

// 합성 집계다. DB 읽기는 fake이며 SQL의 주 고르기, 직업과 모험단 묶기는 container-content-clear-check.mjs가 실제 DB로 확인한다.
const at = (time: string) => new Date(`${time}+09:00`)
const week = (date: string) => at(`${date}T06:00:00`)
const job = { jobId: 'synthetic-job', jobGrowId: 'synthetic-grow', jobName: '합성직업' }
const population = (
  contentId: string,
  date: string,
  size: number,
  closed = true,
  collectedAt = '2026-11-10T06:30:00'
): StoredClearPopulation => ({
  contentId,
  weekStart: week(date),
  population: size,
  adventurePopulation: null,
  minFame: 126000,
  jobs: [{ ...job, jobGrowName: '합성전직', count: size }],
  collectedAt: at(collectedAt),
  closed
})
const count = (
  contentId: string,
  date: string,
  ratio: number | null,
  cleared: number
): ClearWeekRatioCount => ({ contentId, weekStart: week(date), ratio, cleared })

const noScores = { equipment: null, buff: null }

const populations = [
  { ...population('michaela-hard', '2026-11-05', 1000), adventurePopulation: 400 },
  population('michaela-hard', '2026-10-29', 900),
  population('diregie-hard', '2026-02-05', 800),
  population('diregie-hard', '2026-02-12', 850),
  population('engraved-nightmare-1', '2026-11-05', 1000)
]
const counts = [
  count('michaela-hard', '2026-11-05', 500, 3),
  count('michaela-hard', '2026-11-05', null, 10),
  count('michaela-hard', '2026-11-05', 50, 2),
  count('michaela-hard', '2026-10-29', null, 7),
  count('diregie-hard', '2026-02-05', null, 4),
  count('diregie-hard', '2026-02-12', null, 6),
  // 챌린지는 분모를 저장하지 않은 출시 전 구간에도 기록이 있을 수 있다.
  count('engraved-nightmare-1', '2026-10-29', null, 1),
  count('engraved-nightmare-1', '2026-11-05', null, 5),
  count('engraved-nightmare-1', '2026-11-12', null, 100)
]

function fakeReader(overrides: Partial<ClearStatsRepository> = {}): ClearStatsRepository {
  return {
    readCollectedAt: async () => at('2026-11-10T06:30:00'),
    readSettings: async () => [],
    readPopulations: async () => populations,
    readWeekRatioCounts: async () => counts,
    readContentWeekSamples: async () => null,
    readOverviewSamples: async () => null,
    readAdventureSizes: async () => [],
    readContentJobFames: async () => [],
    readContentTimes: async () => [],
    readFirstWeeks: async () => [],
    readFameBands: async () => [],
    readWeekGroups: async () => [],
    readWeekMoves: async () => [],
    readStreaks: async () => [],
    readContentJobScores: async () => [],
    readWeekGroupScores: async () => [],
    readScoreBands: async () => [],
    readScores: async () => [],
    readJobScores: async () => [],
    readFames: async () => [],
    readJobFames: async () => [],
    readRaidTimes: async () => [],
    ...overrides
  }
}

async function listen(clearStats?: ClearStatsRepository): Promise<{
  app: HttpAppHandle
  origin: string
  refreshClearStats: () => Promise<void>
}> {
  const unused = async (): Promise<never> => assert.fail('Neople을 부르면 안 된다')
  const { app, refreshClearStats } = await createApiHttpApp({
    search: { searchCharacters: unused },
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    todayGrade: { fetchShopGrade: unused },
    clearStats,
    writeAccessLog: () => undefined
  })
  await app.listen(0, '127.0.0.1')

  return { app, origin: await app.getUrl(), refreshClearStats }
}

function gate() {
  let open!: () => void
  let reached!: () => void
  const opened = new Promise<void>((resolve) => {
    open = resolve
  })
  const arrived = new Promise<void>((resolve) => {
    reached = resolve
  })

  return {
    open,
    arrived,
    async pass() {
      reached()
      await opened
    }
  }
}

async function getJson(origin: string, path: string) {
  const response = await fetch(new URL(path, origin))
  const body = await response.json()

  return { status: response.status, body }
}

function contentOf(body: ClearStats, id: string) {
  const content = body.contents.find((candidate) => candidate.id === id)
  assert.ok(content, id)

  return content
}

test('클리어 목록은 레이드를 주마다 세고 배율별 수의 합이 클리어 수와 같으며 저장한 모험단 분모를 그대로 보인다', async () => {
  const { app, origin } = await listen(fakeReader())
  try {
    const { status, body } = await getJson(origin, '/stats/clears')

    assert.equal(status, 200)
    assert.deepEqual(contentOf(body, 'michaela-hard'), {
      id: 'michaela-hard',
      kind: 'raid',
      name: '무너진 성자 미카엘라 (하드)',
      releasedAt: '2026-08-05T21:00:00.000Z',
      entryFame: 104_292,
      latest: true,
      weeks: [
        {
          weekStart: '2026-10-29',
          closed: true,
          collectedAt: '2026-11-09T21:30:00.000Z',
          population: 900,
          adventurePopulation: null,
          minFame: 126000,
          cleared: 7,
          newlyCleared: null,
          ratios: [{ ratio: null, cleared: 7 }]
        },
        {
          weekStart: '2026-11-05',
          closed: true,
          collectedAt: '2026-11-09T21:30:00.000Z',
          population: 1000,
          adventurePopulation: 400,
          minFame: 126000,
          cleared: 15,
          newlyCleared: null,
          ratios: [
            { ratio: null, cleared: 10 },
            { ratio: 50, cleared: 2 },
            { ratio: 500, cleared: 3 }
          ]
        }
      ]
    })
  } finally {
    await app.close()
  }
})

test('마감하지 않은 주는 클리어 목록에 넣지 않고 전체 개요의 기본 주로 고르지 않는다', async () => {
  const { app, origin } = await listen(
    fakeReader({
      readPopulations: async () => [
        ...populations,
        population('michaela-hard', '2026-11-12', 1100, false)
      ]
    })
  )
  try {
    const { body: stats } = await getJson(origin, '/stats/clears')
    const { body: overview } = await getJson(origin, '/stats/clears/overview')

    assert.deepEqual(
      contentOf(stats, 'michaela-hard').weeks.map(({ weekStart }) => weekStart),
      ['2026-10-29', '2026-11-05']
    )
    assert.equal(overview.weekStart, '2026-11-05')
  } finally {
    await app.close()
  }
})

const liveSetting = (contentId: string, live: boolean): ContentClearSetting => ({
  contentId,
  collected: true,
  shown: true,
  scoreBandMinPopulation: 0,
  live,
  updatedAt: at('2026-11-12T10:00:00')
})

test('실시간 집계 컨텐츠는 마감하지 않은 주를 목록에 넣어 상세의 기본 주로 열고, 다른 컨텐츠와 전체 개요는 마감한 주만 쓴다', async () => {
  const { app, origin } = await listen(
    fakeReader({
      readSettings: async () => [liveSetting('engraved-nightmare-1', true)],
      readPopulations: async () => [
        ...populations,
        population('engraved-nightmare-1', '2026-11-12', 1100, false),
        population('michaela-hard', '2026-11-12', 1100, false)
      ]
    })
  )
  try {
    const { body: stats } = await getJson(origin, '/stats/clears')
    const { body: nightmare } = await getJson(origin, '/stats/clears/engraved-nightmare-1')
    const { body: overview } = await getJson(origin, '/stats/clears/overview')

    assert.deepEqual(
      contentOf(stats, 'engraved-nightmare-1').weeks.map(({ weekStart, closed }) => [
        weekStart,
        closed
      ]),
      [
        ['2026-11-05', true],
        ['2026-11-12', false]
      ]
    )
    assert.deepEqual(
      contentOf(stats, 'michaela-hard').weeks.map(({ weekStart }) => weekStart),
      ['2026-10-29', '2026-11-05']
    )
    assert.equal(nightmare.week.weekStart, '2026-11-12')
    assert.equal(overview.weekStart, '2026-11-05')
    assert.equal((await getJson(origin, '/stats/clears/overview?week=2026-11-12')).status, 400)
  } finally {
    await app.close()
  }
})

test('실시간 집계를 끄면 다음 갱신부터 마감하지 않은 주를 목록에서 뺀다', async () => {
  let live = true
  const { app, origin, refreshClearStats } = await listen(
    fakeReader({
      readSettings: async () => [liveSetting('engraved-nightmare-1', live)],
      readPopulations: async () => [
        ...populations,
        population('engraved-nightmare-1', '2026-11-12', 1100, false)
      ]
    })
  )
  const nightmareWeeks = async () => {
    const { body } = await getJson(origin, '/stats/clears')

    return contentOf(body, 'engraved-nightmare-1').weeks.map(({ weekStart }) => weekStart)
  }
  try {
    assert.deepEqual(await nightmareWeeks(), ['2026-11-05', '2026-11-12'])

    live = false
    await refreshClearStats()

    assert.deepEqual(await nightmareWeeks(), ['2026-11-05'])
  } finally {
    await app.close()
  }
})

test('컨텐츠 상세는 그 주 분모의 수집 시각 이후에 계산한 집계만 읽는다', async () => {
  const computedSince: string[] = []
  const { app, origin } = await listen(
    fakeReader({
      readSettings: async () => [liveSetting('engraved-nightmare-1', true)],
      readPopulations: async () => [
        ...populations,
        population('engraved-nightmare-1', '2026-11-12', 1100, false, '2026-11-14T00:20:00')
      ],
      readContentWeekSamples: async (_week, since) => {
        computedSince.push(since.toISOString())

        return null
      }
    })
  )
  try {
    await getJson(origin, '/stats/clears/engraved-nightmare-1')

    assert.deepEqual(computedSince, [at('2026-11-14T00:20:00').toISOString()])
  } finally {
    await app.close()
  }
})

test('각인된 악몽 상세의 전직별 분포는 명성 119,414, 장비 점수 200,000 아래 클리어를 빼고 읽고, 다른 컨텐츠는 거르지 않는다', async () => {
  const fameFloors: Record<string, number | undefined> = {}
  const scoreFloors: Record<string, number | undefined> = {}
  const { app, origin } = await listen(
    fakeReader({
      readContentJobFames: async ({ contentId }, minFame) => {
        fameFloors[contentId] = minFame

        return []
      },
      readContentJobScores: async ({ contentId }, minEquipmentScore) => {
        scoreFloors[contentId] = minEquipmentScore

        return []
      }
    })
  )
  try {
    await getJson(origin, '/stats/clears/engraved-nightmare-1')
    await getJson(origin, '/stats/clears/michaela-hard')

    assert.deepEqual(fameFloors, { 'engraved-nightmare-1': 119_414, 'michaela-hard': undefined })
    assert.deepEqual(scoreFloors, { 'engraved-nightmare-1': 200_000, 'michaela-hard': undefined })
  } finally {
    await app.close()
  }
})

test('챌린지의 클리어 수는 그 주 끝까지의 누적이고 그 주 신규를 따로 준다', async () => {
  const { app, origin } = await listen(fakeReader())
  try {
    const { body } = await getJson(origin, '/stats/clears')
    const [weekSummary] = contentOf(body, 'engraved-nightmare-1').weeks

    assert.deepEqual(
      {
        cleared: weekSummary.cleared,
        newlyCleared: weekSummary.newlyCleared,
        ratios: weekSummary.ratios
      },
      { cleared: 6, newlyCleared: 5, ratios: [{ ratio: null, cleared: 6 }] }
    )
  } finally {
    await app.close()
  }
})

test('구 컨텐츠도 저장된 주를 모두 주고, 수집 기록이 없는 컨텐츠는 weeks가 빈 배열이다', async () => {
  const { app, origin } = await listen(fakeReader())
  try {
    const { body } = await getJson(origin, '/stats/clears')
    const diregie = contentOf(body, 'diregie-hard')

    assert.equal(diregie.latest, false)
    assert.deepEqual(
      diregie.weeks.map(({ weekStart, cleared }) => [weekStart, cleared]),
      [
        ['2026-02-05', 4],
        ['2026-02-12', 6]
      ]
    )
    assert.deepEqual(contentOf(body, 'nabel-normal').weeks, [])
  } finally {
    await app.close()
  }
})

test('컨텐츠 상세는 week가 없으면 가장 최근 주를 읽고, 저장된 주면 구 컨텐츠라도 그 주를 읽는다', async () => {
  const selections: ClearWeekSelection[] = []
  const { app, origin } = await listen(
    fakeReader({
      readContentJobFames: async (selection) => {
        selections.push(selection)

        return []
      }
    })
  )
  try {
    const latest = await getJson(origin, '/stats/clears/michaela-hard')
    const old = await getJson(origin, '/stats/clears/diregie-hard?week=2026-02-05')

    assert.equal(latest.status, 200)
    assert.equal(latest.body.week.weekStart, '2026-11-05')
    assert.equal(old.status, 200)
    assert.equal(old.body.week.weekStart, '2026-02-05')
    assert.deepEqual(selections, [
      { contentId: 'michaela-hard', kind: 'raid', weekStart: week('2026-11-05') },
      { contentId: 'diregie-hard', kind: 'raid', weekStart: week('2026-02-05') }
    ])
  } finally {
    await app.close()
  }
})

const storedContentSamples: ClearContentWeekSamples = {
  jobFames: [],
  jobScores: [],
  adventures: [{ characters: 2, adventures: 3 }],
  fameBands: [],
  scoreBands: [],
  times: [],
  weekGroups: [],
  weekGroupScores: [],
  weekMoves: [
    { from: 'normal', to: 'hard', characters: 4 },
    { from: 'hard', to: 'hard', characters: 9 }
  ],
  streaks: [{ weeks: 2, characters: 5 }]
}

test('저장한 집계가 있는 주의 상세와 전체 개요는 다시 계산하지 않고, 첫 클리어 주는 컨텐츠마다 한 번 읽는다', async () => {
  const notComputed = async (): Promise<never> => assert.fail('저장한 주를 다시 계산하면 안 된다')
  const firstWeekReads: string[] = []
  // 함께 깬 컨텐츠 수를 지우기 전에 저장한 집계 행에는 그 키가 남아 있다.
  const legacyOverviewSamples = {
    fames: [],
    jobFames: [],
    scores: [],
    jobScores: [],
    coClears: [{ contentId: 'michaela-hard', otherContentId: 'engraved-nightmare-1', cleared: 4 }],
    raidTimes: []
  }
  const { app, origin } = await listen(
    fakeReader({
      readContentWeekSamples: async ({ contentId }) =>
        contentId === 'michaela-hard' ? storedContentSamples : null,
      readOverviewSamples: async () => legacyOverviewSamples,
      readFirstWeeks: async (contentId) => {
        firstWeekReads.push(contentId)

        return [{ weekStart: week('2026-10-29'), characters: 7 }]
      },
      readContentJobFames: notComputed,
      readStreaks: notComputed,
      readFames: notComputed
    })
  )
  try {
    const latest = await getJson(origin, '/stats/clears/michaela-hard?week=2026-11-05')
    const previous = await getJson(origin, '/stats/clears/michaela-hard?week=2026-10-29')
    const overview = await getJson(origin, '/stats/clears/overview?week=2026-11-05')

    assert.equal(latest.status, 200)
    assert.deepEqual(latest.body.adventures, [{ characters: 2, adventures: 3 }])
    assert.deepEqual(latest.body.streaks, [{ weeks: 2, characters: 5 }])
    assert.deepEqual(latest.body.weekMoves, [
      { from: 'hard', to: 'hard', characters: 9 },
      { from: 'normal', to: 'hard', characters: 4 }
    ])
    assert.equal(previous.status, 200)
    assert.deepEqual(
      previous.body.weeklyClears.map(
        ({ weekStart, firstCleared }: { weekStart: string; firstCleared: number }) => [
          weekStart,
          firstCleared
        ]
      ),
      [
        ['2026-10-29', 7],
        ['2026-11-05', 0]
      ]
    )
    assert.deepEqual(firstWeekReads, ['michaela-hard'])
    assert.equal(overview.status, 200)
    const hardContent = overview.body.contents.find(
      ({ id }: { id: string }) => id === 'michaela-hard'
    )

    assert.deepEqual(Object.keys(hardContent), ['id', 'cleared', 'fame', 'scores', 'jobs'])
  } finally {
    await app.close()
  }
})

test('컨텐츠 상세의 직업별 클리어 수는 분모에 없는 전직도 넣어 합이 그 주 클리어 수와 같다', async () => {
  const noFame = { contentId: 'michaela-hard', characters: 0, quantiles: null, max: null }
  const jobFames: ClearJobFameSample[] = [
    { ...noFame, ...job, jobGrowName: '합성전직', cleared: 12 },
    { ...noFame, ...job, jobGrowId: 'synthetic-other', jobGrowName: '합성다른전직', cleared: 2 },
    { ...noFame, jobId: null, jobGrowId: null, jobName: null, jobGrowName: null, cleared: 1 }
  ]
  const adventures = [
    { characters: 1, adventures: 5 },
    { characters: 2, adventures: 5 }
  ]
  const { app, origin } = await listen(
    fakeReader({
      readContentJobFames: async () => jobFames,
      readAdventureSizes: async () => adventures
    })
  )
  try {
    const { status, body } = await getJson(origin, '/stats/clears/michaela-hard?week=2026-11-05')

    assert.equal(status, 200)
    const jobs = [...body.jobs].sort((left, right) => right.cleared - left.cleared)
    assert.deepEqual(jobs, [
      {
        ...job,
        jobGrowName: '합성전직',
        population: 1000,
        cleared: 12,
        fame: null,
        scores: noScores
      },
      {
        ...job,
        jobGrowId: 'synthetic-other',
        jobGrowName: '합성다른전직',
        population: 0,
        cleared: 2,
        fame: null,
        scores: noScores
      },
      {
        jobId: null,
        jobGrowId: null,
        jobName: null,
        jobGrowName: null,
        population: 0,
        cleared: 1,
        fame: null,
        scores: noScores
      }
    ])
    assert.deepEqual(body.adventures, adventures)
    assert.equal(body.week.cleared, 15)
  } finally {
    await app.close()
  }
})

test('컨텐츠 상세는 저장되지 않은 주와 잘못된 week를 400, 모르는 컨텐츠를 404로 거절한다', async () => {
  const { app, origin } = await listen(fakeReader())
  try {
    for (const path of [
      '/stats/clears/michaela-hard?week=2026-11-12',
      '/stats/clears/diregie-hard?week=2026-02-19',
      '/stats/clears/michaela-hard?week=2026-11-05T06:00:00%2B09:00',
      '/stats/clears/michaela-hard?week=2026-11-05&week=2026-10-29'
    ]) {
      const { status, body } = await getJson(origin, path)
      assert.equal(status, 400, path)
      assert.equal(body.error.code, 'INVALID_CHARACTER_QUERY', path)
    }

    const unknown = await getJson(origin, '/stats/clears/legion-unknown')
    assert.equal(unknown.status, 404)
    assert.equal(unknown.body.error.code, 'CHARACTER_NOT_FOUND')
  } finally {
    await app.close()
  }
})

test('클리어 집계는 마지막 수집 시각이 같으면 캐시를 쓰고, 바뀌면 새 값을 미리 계산하는 동안 이전 값을 준다', async () => {
  let collectedAt = at('2026-11-10T06:30:00')
  let cleared = 10
  let reads = 0
  const { app, origin, refreshClearStats } = await listen(
    fakeReader({
      readCollectedAt: async () => collectedAt,
      readWeekRatioCounts: async () => {
        reads += 1

        return [count('michaela-hard', '2026-11-05', null, cleared)]
      }
    })
  )
  const michaelaCleared = async () => {
    const { body } = await getJson(origin, '/stats/clears')

    return contentOf(body, 'michaela-hard').weeks.at(-1)?.cleared
  }
  try {
    assert.equal(await michaelaCleared(), 10)
    cleared = 20
    assert.equal(await michaelaCleared(), 10)
    assert.equal(reads, 1)

    collectedAt = at('2026-11-11T06:30:00')
    assert.equal(await michaelaCleared(), 10)
    await refreshClearStats()
    assert.equal(await michaelaCleared(), 20)
    assert.equal((await getJson(origin, '/stats/clears/michaela-hard')).body.week.cleared, 20)
    assert.equal(reads, 2)
  } finally {
    await app.close()
  }
})

test('노출을 끈 컨텐츠는 목록, 전체 개요, 상세에서 빠지고, 노출 설정이 바뀌면 다시 계산한 값을 준다', async () => {
  const hidden = (contentId: string): ContentClearSetting => ({
    contentId,
    collected: true,
    shown: false,
    scoreBandMinPopulation: 0,
    live: false,
    updatedAt: at('2026-11-12T10:00:00')
  })
  let settings = [hidden('michaela-hard'), hidden('legion-venus')]
  const { app, origin, refreshClearStats } = await listen(
    fakeReader({
      readSettings: async () => settings,
      readPopulations: async () => [...populations, population('legion-venus', '2026-11-05', 900)]
    })
  )
  const shownIds = async () => {
    const { body } = await getJson(origin, '/stats/clears')
    const overview = await getJson(origin, '/stats/clears/overview')

    return {
      contents: body.contents.map(({ id }: { id: string }) => id),
      legions: body.legions.map(({ id }: { id: string }) => id),
      overview: overview.body.contents.map(({ id }: { id: string }) => id)
    }
  }
  try {
    const before = await shownIds()
    assert.equal(before.contents.includes('michaela-hard'), false)
    assert.deepEqual(before.legions, ['legion-apocalypse'])
    assert.deepEqual(before.overview, ['engraved-nightmare-1'])
    assert.equal((await getJson(origin, '/stats/clears/michaela-hard')).status, 404)
    assert.equal((await getJson(origin, '/stats/clears/legion-venus')).status, 404)

    settings = []
    await refreshClearStats()
    const after = await shownIds()
    assert.equal(after.contents.includes('michaela-hard'), true)
    assert.deepEqual(after.legions, ['legion-apocalypse', 'legion-venus'])
    assert.deepEqual(after.overview, ['michaela-hard', 'engraved-nightmare-1'])
    assert.equal((await getJson(origin, '/stats/clears/michaela-hard')).status, 200)
  } finally {
    await app.close()
  }
})

test('컨텐츠 상세는 그 컨텐츠의 점수 구간 최소 인원을 지금 설정값으로 주고, 설정이 바뀌면 다음 갱신부터 바뀐 값을 준다', async () => {
  const minPopulation = (contentId: string, scoreBandMinPopulation: number) => ({
    contentId,
    collected: true,
    shown: true,
    scoreBandMinPopulation,
    live: false,
    updatedAt: at('2026-11-12T10:00:00')
  })
  let settings: ContentClearSetting[] = [minPopulation('michaela-hard', 30)]
  const { app, origin, refreshClearStats } = await listen(
    fakeReader({ readSettings: async () => settings })
  )
  const minPopulationOf = async (contentId: string, week?: string) => {
    const query = week !== undefined ? `?week=${week}` : ''
    const { body } = await getJson(origin, `/stats/clears/${contentId}${query}`)

    return body.scoreBandMinPopulation
  }

  try {
    assert.equal(await minPopulationOf('michaela-hard'), 30)
    assert.equal(await minPopulationOf('michaela-hard', '2026-10-29'), 30)
    assert.equal(await minPopulationOf('michaela-normal'), 0)

    settings = [minPopulation('michaela-hard', 50)]
    await refreshClearStats()
    assert.equal(await minPopulationOf('michaela-hard'), 50)
  } finally {
    await app.close()
  }
})

test('클리어 목록은 읽기 실패를 캐시하지 않는다', async () => {
  let failing = true
  const { app, origin } = await listen(
    fakeReader({
      readPopulations: async () => {
        if (failing) {
          throw new Error('synthetic database failure')
        }

        return populations
      }
    })
  )
  try {
    assert.equal((await getJson(origin, '/stats/clears')).status, 500)
    failing = false
    assert.equal((await getJson(origin, '/stats/clears')).status, 200)
  } finally {
    await app.close()
  }
})

test('DB 설정이 없는 API는 모든 컨텐츠의 weeks를 빈 배열로, 상세의 week를 null로 준다', async () => {
  const { app, origin } = await listen()
  try {
    const list = await getJson(origin, '/stats/clears')
    const detail = await getJson(origin, '/stats/clears/michaela-hard')

    assert.equal(list.status, 200)
    assert.ok(list.body.contents.length > 0)
    assert.ok(list.body.contents.every(({ weeks }: { weeks: unknown[] }) => weeks.length === 0))
    assert.equal(detail.status, 200)
    const { weeks: _weeks, ...header } = contentOf(list.body, 'michaela-hard')
    assert.deepEqual(detail.body, {
      ...header,
      week: null,
      jobs: [],
      adventures: [],
      weeklyClears: [],
      fameBands: [],
      weekOverWeek: null,
      weekMoves: null,
      streaks: null,
      scoreBands: { equipment: [], buff: [] },
      scoreBandMinPopulation: 0,
      weekdays: [],
      hours: []
    })
  } finally {
    await app.close()
  }
})

const fameSample = (characters: number, low: number) => ({
  characters,
  quantiles: [low, low + 1, low + 2, low + 3, low + 4],
  max: low + 5
})

test('전체 개요는 week가 없으면 가장 최근 주를 모든 컨텐츠에 읽고, 그 주를 저장한 컨텐츠만 준다', async () => {
  const weekStarts: Date[] = []
  const { app, origin } = await listen(
    fakeReader({
      readFames: async (weekStart) => {
        weekStarts.push(weekStart)

        return []
      }
    })
  )
  try {
    const latest = await getJson(origin, '/stats/clears/overview')
    const old = await getJson(origin, '/stats/clears/overview?week=2026-02-05')

    assert.equal(latest.status, 200)
    assert.equal(latest.body.weekStart, '2026-11-05')
    assert.deepEqual(
      latest.body.contents.map(({ id }: { id: string }) => id),
      ['michaela-hard', 'engraved-nightmare-1']
    )
    assert.equal(old.body.weekStart, '2026-02-05')
    assert.deepEqual(
      old.body.contents.map(({ id }: { id: string }) => id),
      ['diregie-hard']
    )
    assert.deepEqual(weekStarts, [week('2026-11-05'), week('2026-02-05')])
  } finally {
    await app.close()
  }
})

test('전체 개요의 명성 분포는 분위수에 이름을 붙이고, 명성 있는 캐릭터가 20명 미만인 줄은 null이다', async () => {
  const jobFames: ClearJobFameSample[] = [
    {
      contentId: 'michaela-hard',
      ...job,
      jobGrowName: '합성전직',
      cleared: 21,
      ...fameSample(20, 110_000)
    },
    {
      contentId: 'michaela-hard',
      ...job,
      jobGrowId: 'synthetic-other',
      jobGrowName: '합성다른전직',
      cleared: 19,
      ...fameSample(19, 120_000)
    },
    {
      contentId: 'michaela-hard',
      jobId: null,
      jobGrowId: null,
      jobName: null,
      jobGrowName: null,
      cleared: 1,
      characters: 0,
      quantiles: null,
      max: null
    }
  ]
  const { app, origin } = await listen(
    fakeReader({
      readFames: async () => [
        { contentId: 'michaela-hard', ...fameSample(40, 100_000) },
        { contentId: 'engraved-nightmare-1', ...fameSample(19, 130_000) }
      ],
      readJobFames: async () => jobFames
    })
  )
  try {
    const { status, body } = await getJson(origin, '/stats/clears/overview?week=2026-11-05')
    const [michaela, challenge] = body.contents

    assert.equal(status, 200)
    assert.deepEqual(michaela.fame, {
      p5: 100_000,
      p25: 100_001,
      median: 100_002,
      p75: 100_003,
      p95: 100_004,
      max: 100_005
    })
    assert.equal(challenge.fame, null)
    const jobs = [...michaela.jobs].sort((left, right) => right.cleared - left.cleared)
    assert.deepEqual(
      jobs.map(({ jobGrowId, population, cleared, fame }: Record<string, unknown>) => [
        jobGrowId,
        population,
        cleared,
        fame === null ? null : (fame as { median: number }).median
      ]),
      [
        ['synthetic-grow', 1000, 21, 110_002],
        ['synthetic-other', 0, 19, null],
        [null, 0, 1, null]
      ]
    )
    assert.equal(michaela.cleared, 41)
  } finally {
    await app.close()
  }
})

test('쿼리로 계산한 전체 개요의 컨텐츠는 함께 깬 컨텐츠 수를 주지 않는다', async () => {
  const { app, origin } = await listen(fakeReader())
  try {
    const { status, body } = await getJson(origin, '/stats/clears/overview')

    assert.equal(status, 200)
    assert.ok(body.contents.length > 0)

    for (const content of body.contents) {
      assert.deepEqual(Object.keys(content), ['id', 'cleared', 'fame', 'scores', 'jobs'])
    }
  } finally {
    await app.close()
  }
})

test('요일은 목요일부터 일곱 칸, 시간대는 0시부터 스물네 칸이고 각 합이 레이드 클리어 수의 합과 같다', async () => {
  const raidTimes = [
    { weekday: 4, hour: 21, cleared: 3 },
    { weekday: 6, hour: 21, cleared: 5 },
    { weekday: 4, hour: 2, cleared: 2 },
    { weekday: 3, hour: 0, cleared: 1 }
  ]
  const { app, origin } = await listen(fakeReader({ readRaidTimes: async () => raidTimes }))
  try {
    const { body } = await getJson(origin, '/stats/clears/overview')
    const hours = new Array(24).fill(0)
    hours[0] = 1
    hours[2] = 2
    hours[21] = 8

    assert.deepEqual(body.weekdays, [
      { weekday: 4, cleared: 5 },
      { weekday: 5, cleared: 0 },
      { weekday: 6, cleared: 5 },
      { weekday: 7, cleared: 0 },
      { weekday: 1, cleared: 0 },
      { weekday: 2, cleared: 0 },
      { weekday: 3, cleared: 1 }
    ])
    assert.deepEqual(
      body.hours,
      hours.map((cleared, hour) => ({ hour, cleared }))
    )
  } finally {
    await app.close()
  }
})

test('전체 개요는 저장되지 않은 주와 잘못된 week를 400으로 거절하고, DB 설정이 없으면 빈 개요를 준다', async () => {
  const { app, origin } = await listen(fakeReader())
  try {
    for (const path of [
      '/stats/clears/overview?week=2026-11-12',
      '/stats/clears/overview?week=2026-11-05T06:00:00%2B09:00'
    ]) {
      const { status, body } = await getJson(origin, path)
      assert.equal(status, 400, path)
      assert.equal(body.error.code, 'INVALID_CHARACTER_QUERY', path)
    }
  } finally {
    await app.close()
  }

  const empty = await listen()
  try {
    const { status, body } = await getJson(empty.origin, '/stats/clears/overview')

    assert.equal(status, 200)
    assert.deepEqual(body, { weekStart: null, contents: [], weekdays: [], hours: [] })
  } finally {
    await empty.app.close()
  }
})

test('레이드 분모 없이 레기온 분모만 있는 주는 전체 개요가 고를 주로 두지 않아 400으로 거절한다', async () => {
  const { app, origin } = await listen(
    fakeReader({
      readPopulations: async () => [...populations, population('legion-venus', '2025-02-06', 900)]
    })
  )
  try {
    const { status, body } = await getJson(origin, '/stats/clears/overview?week=2025-02-06')

    assert.equal(status, 400)
    assert.equal(body.error.code, 'INVALID_CHARACTER_QUERY')
  } finally {
    await app.close()
  }
})

test('전체 개요는 마지막 수집 시각이 같으면 다시 읽지 않고, 바뀌면 미리 계산한 새 값을 준다', async () => {
  let collectedAt = at('2026-11-10T06:30:00')
  let reads = 0
  const { app, origin, refreshClearStats } = await listen(
    fakeReader({
      readCollectedAt: async () => collectedAt,
      readRaidTimes: async () => {
        reads += 1

        return [{ weekday: 4, hour: 21, cleared: reads }]
      }
    })
  )
  const thursdayCleared = async () =>
    (await getJson(origin, '/stats/clears/overview')).body.weekdays[0].cleared
  try {
    assert.equal(await thursdayCleared(), 1)
    assert.equal(await thursdayCleared(), 1)
    assert.equal(reads, 1)

    collectedAt = at('2026-11-11T06:30:00')
    assert.equal(await thursdayCleared(), 1)
    await refreshClearStats()
    assert.equal(reads, 2)
    assert.equal(await thursdayCleared(), 2)
    assert.equal(reads, 2)
  } finally {
    await app.close()
  }
})

test('미리 계산은 최신 주의 전체 개요와 컨텐츠마다 가장 최근 주의 상세를 계산해, 그 뒤 요청은 다시 계산하지 않는다', async () => {
  const overviewWeeks: string[] = []
  const detailWeeks: string[] = []
  const { app, origin, refreshClearStats } = await listen(
    fakeReader({
      readFames: async (weekStart) => {
        overviewWeeks.push(formatResetDate(weekStart))

        return []
      },
      readContentJobFames: async ({ contentId, weekStart }) => {
        detailWeeks.push(`${contentId}/${formatResetDate(weekStart)}`)

        return []
      }
    })
  )
  try {
    await refreshClearStats()
    const expectedDetails = [
      'diregie-hard/2026-02-12',
      'engraved-nightmare-1/2026-11-05',
      'michaela-hard/2026-11-05'
    ]

    assert.deepEqual(overviewWeeks, ['2026-11-05'])
    assert.deepEqual(detailWeeks.toSorted(), expectedDetails)

    for (const path of [
      '/stats/clears',
      '/stats/clears/overview',
      '/stats/clears/michaela-hard',
      '/stats/clears/diregie-hard',
      '/stats/clears/engraved-nightmare-1'
    ]) {
      assert.equal((await getJson(origin, path)).status, 200, path)
    }
    assert.deepEqual(overviewWeeks, ['2026-11-05'])
    assert.deepEqual(detailWeeks.toSorted(), expectedDetails)
  } finally {
    await app.close()
  }
})

// 운영 장애(2026-11-14): 상세 하나가 쿼리 12개를 함께 보내고 상세 요청 여러 개가 함께 돌아 DB 연결을 모두 잡았다.
test('목록, 전체 개요, 컨텐츠 상세 요청이 함께 와도 DB 읽기는 한 번에 하나씩 보낸다', async () => {
  let running = 0
  let maxRunning = 0
  const counted =
    <Args extends unknown[], T>(read: (...args: Args) => Promise<T>) =>
    async (...args: Args): Promise<T> => {
      running += 1
      maxRunning = Math.max(maxRunning, running)
      await new Promise((resolve) => setImmediate(resolve))
      const value = await read(...args)
      running -= 1

      return value
    }
  const base = fakeReader()
  const reader: ClearStatsRepository = {
    readCollectedAt: base.readCollectedAt,
    readSettings: base.readSettings,
    readPopulations: counted(base.readPopulations),
    readWeekRatioCounts: counted(base.readWeekRatioCounts),
    readContentWeekSamples: counted(base.readContentWeekSamples),
    readOverviewSamples: counted(base.readOverviewSamples),
    readAdventureSizes: counted(base.readAdventureSizes),
    readContentJobFames: counted(base.readContentJobFames),
    readContentTimes: counted(base.readContentTimes),
    readFirstWeeks: counted(base.readFirstWeeks),
    readFameBands: counted(base.readFameBands),
    readWeekGroups: counted(base.readWeekGroups),
    readWeekMoves: counted(base.readWeekMoves),
    readStreaks: counted(base.readStreaks),
    readContentJobScores: counted(base.readContentJobScores),
    readWeekGroupScores: counted(base.readWeekGroupScores),
    readScoreBands: counted(base.readScoreBands),
    readScores: counted(base.readScores),
    readJobScores: counted(base.readJobScores),
    readFames: counted(base.readFames),
    readJobFames: counted(base.readJobFames),
    readRaidTimes: counted(base.readRaidTimes)
  }

  const { app, origin } = await listen(reader)
  try {
    const paths = [
      '/stats/clears',
      '/stats/clears/overview',
      '/stats/clears/overview?week=2026-02-05',
      '/stats/clears/michaela-hard',
      '/stats/clears/michaela-hard?week=2026-10-29',
      '/stats/clears/diregie-hard?week=2026-02-05',
      '/stats/clears/engraved-nightmare-1'
    ]
    const responses = await Promise.all(paths.map((path) => getJson(origin, path)))

    assert.deepEqual(
      responses.map(({ status }) => status),
      paths.map(() => 200)
    )
    assert.equal(maxRunning, 1)
  } finally {
    await app.close()
  }
})

test('새 값을 미리 계산하는 동안 이전 결과에 없는 주를 고른 요청은 남은 미리 계산을 다 기다리지 않고 지금 도는 계산 다음에 계산한다', async () => {
  let collectedAt = at('2026-11-10T06:30:00')
  const overviewGate = gate()
  let gated = false
  let requestArrived: () => void = () => undefined
  const detailWeeks: string[] = []
  const { app, origin, refreshClearStats } = await listen(
    fakeReader({
      readCollectedAt: async () => {
        requestArrived()

        return collectedAt
      },
      readFames: async () => {
        if (gated) {
          await overviewGate.pass()
        }

        return []
      },
      readContentJobFames: async ({ contentId, weekStart }) => {
        detailWeeks.push(`${contentId}/${formatResetDate(weekStart)}`)

        return []
      }
    })
  )
  try {
    await refreshClearStats()
    detailWeeks.length = 0
    gated = true
    collectedAt = at('2026-11-11T06:30:00')
    const refreshed = refreshClearStats()
    await overviewGate.arrived

    const arrived = new Promise<void>((resolve) => {
      requestArrived = resolve
    })
    const old = getJson(origin, '/stats/clears/diregie-hard?week=2026-02-05')
    await arrived
    // 마지막 수집 시각을 읽은 요청이 줄에 들어갈 때까지 한 번 양보한 뒤 미리 계산을 이어 가게 한다.
    await new Promise((resolve) => setImmediate(resolve))
    overviewGate.open()

    assert.equal((await old).status, 200)
    await refreshed
    assert.equal(detailWeeks[0], 'diregie-hard/2026-02-05')
    assert.deepEqual(detailWeeks.slice(1).toSorted(), [
      'diregie-hard/2026-02-12',
      'engraved-nightmare-1/2026-11-05',
      'michaela-hard/2026-11-05'
    ])
  } finally {
    await app.close()
  }
})

// 운영 DB에서 한 주의 모든 컨텐츠 읽기를 함께 보내면 병렬 worker의 공유 메모리가 모자라 실패했다.
test('전체 개요는 한 주의 모든 컨텐츠를 읽는 쿼리를 동시에 보내지 않는다', async () => {
  let running = 0
  let maxRunning = 0
  const reading = async (): Promise<never[]> => {
    running += 1
    maxRunning = Math.max(maxRunning, running)
    await new Promise((resolve) => setImmediate(resolve))
    running -= 1

    return []
  }

  const { app, origin } = await listen(
    fakeReader({
      readFames: reading,
      readJobFames: reading,
      readScores: reading,
      readJobScores: reading,
      readRaidTimes: reading
    })
  )

  try {
    const { status } = await getJson(origin, '/stats/clears/overview')

    assert.equal(status, 200)
    assert.equal(maxRunning, 1)
  } finally {
    await app.close()
  }
})

// reader 행이 식별 필드를 함께 가져와도 응답으로 옮기지 않는지 본다. 값은 합성이다.
const identifying = {
  serverId: 'synthetic-server',
  characterId: 'synthetic-character',
  characterName: '합성캐릭터',
  adventureName: '합성모험단',
  guildName: '합성길드'
}

test('전체 개요 응답은 reader 행에 섞인 캐릭터, 모험단, 길드 값을 옮기지 않는다', async () => {
  const fames = [{ contentId: 'michaela-hard', ...fameSample(40, 100_000), ...identifying }]
  const jobFames = [
    {
      contentId: 'michaela-hard',
      ...job,
      jobGrowName: '합성전직',
      cleared: 40,
      ...fameSample(40, 100_000),
      ...identifying
    }
  ]
  const raidTimes = [{ weekday: 4, hour: 21, cleared: 40, ...identifying }]
  const { app, origin } = await listen(
    fakeReader({
      readFames: async () => fames,
      readJobFames: async () => jobFames,
      readRaidTimes: async () => raidTimes
    })
  )
  try {
    const response = await fetch(new URL('/stats/clears/overview', origin))
    const text = await response.text()

    assert.equal(response.status, 200)
    for (const [field, value] of Object.entries(identifying)) {
      assert.ok(!text.includes(field), field)
      assert.ok(!text.includes(value), value)
    }
  } finally {
    await app.close()
  }
})

const groupSample = (group: ClearWeekGroupSample['group'], cleared: number, famed: number) => ({
  group,
  cleared,
  ...fameSample(famed, 110_000)
})

test('레이드 상세는 이번 주와 지난주로 그룹, 연속 주 수를 읽고 일반과 하드 짝, 싱글/매칭 modeName으로 이동을 읽는다', async () => {
  const comparisons: ClearWeekComparison[] = []
  const moveSelections: ClearWeekMoveSelection[] = []
  const { app, origin } = await listen(
    fakeReader({
      readWeekGroups: async (comparison) => {
        comparisons.push(comparison)

        return [
          groupSample('both', 9, 20),
          groupSample('returned', 3, 3),
          groupSample('first', 3, 3)
        ]
      },
      readWeekMoves: async (selection) => {
        moveSelections.push(selection)

        return [
          { from: 'first', to: 'normal', characters: 1 },
          { from: 'normal', to: 'left', characters: 3 },
          { from: 'hard', to: 'hard', characters: 9 },
          { from: 'returned', to: 'hard', characters: 2 },
          { from: 'normal', to: 'hard', characters: 4 }
        ]
      },
      readStreaks: async () => [
        { weeks: 1, characters: 6 },
        { weeks: 2, characters: 9 }
      ]
    })
  )
  try {
    const { status, body } = await getJson(origin, '/stats/clears/michaela-hard?week=2026-11-05')

    assert.equal(status, 200)
    assert.deepEqual(comparisons, [
      {
        contentId: 'michaela-hard',
        weekStart: week('2026-11-05'),
        previousWeekStart: week('2026-10-29')
      }
    ])
    assert.deepEqual(moveSelections, [
      {
        hardContentId: 'michaela-hard',
        normalContentId: 'michaela-normal',
        raidName: '무너진 성자 미카엘라',
        matchingModeNames: ['미카엘라 : 균열서', '무의지의 장벽'],
        weekStart: week('2026-11-05'),
        previousWeekStart: week('2026-10-29')
      }
    ])
    assert.deepEqual(
      Object.fromEntries(
        Object.entries(body.weekOverWeek).map(([group, stats]) => {
          const { cleared, fame } = stats as { cleared: number; fame: { median: number } | null }

          return [group, [cleared, fame?.median ?? null]]
        })
      ),
      { both: [9, 110_002], returned: [3, null], left: [0, null], first: [3, null] }
    )
    assert.deepEqual(body.weekMoves, [
      { from: 'hard', to: 'hard', characters: 9 },
      { from: 'normal', to: 'hard', characters: 4 },
      { from: 'normal', to: 'left', characters: 3 },
      { from: 'returned', to: 'hard', characters: 2 },
      { from: 'first', to: 'normal', characters: 1 }
    ])
    assert.deepEqual(body.streaks, [
      { weeks: 1, characters: 6 },
      { weeks: 2, characters: 9 }
    ])
  } finally {
    await app.close()
  }
})

test('챌린지 상세는 지난주 대비, 이동, 연속 주 수를 읽지 않고 null로 준다', async () => {
  const unread = async (): Promise<never> => assert.fail('챌린지에서 읽으면 안 된다')
  const { app, origin } = await listen(
    fakeReader({ readWeekGroups: unread, readWeekMoves: unread, readStreaks: unread })
  )
  try {
    const { status, body } = await getJson(origin, '/stats/clears/engraved-nightmare-1')

    assert.equal(status, 200)
    assert.deepEqual(
      { weekOverWeek: body.weekOverWeek, weekMoves: body.weekMoves, streaks: body.streaks },
      { weekOverWeek: null, weekMoves: null, streaks: null }
    )
  } finally {
    await app.close()
  }
})

test('일반과 하드가 따로 없는 레이드 상세는 이동을 읽지 않고 null로 준다', async () => {
  const unread = async (): Promise<never> => assert.fail('짝이 없는 레이드에서 읽으면 안 된다')
  const { app, origin } = await listen(
    fakeReader({
      readPopulations: async () => [...populations, population('inae-twilight', '2026-11-05', 700)],
      readWeekMoves: unread
    })
  )
  try {
    const { status, body } = await getJson(origin, '/stats/clears/inae-twilight')

    assert.equal(status, 200)
    assert.equal(body.weekMoves, null)
    assert.notEqual(body.weekOverWeek, null)
  } finally {
    await app.close()
  }
})

test('주차별 첫 클리어와 다시 클리어의 합은 그 주 클리어 수이고, 한 번이라도 깬 수는 그 주까지 처음 깬 수의 합이며 그 주 분모를 함께 준다', async () => {
  const firstWeeks = [
    { weekStart: week('2026-10-22'), characters: 2 },
    { weekStart: week('2026-10-29'), characters: 5 },
    { weekStart: week('2026-11-05'), characters: 4 }
  ]
  const { app, origin } = await listen(
    fakeReader({
      readFirstWeeks: async (contentId) =>
        contentId === 'michaela-hard'
          ? firstWeeks
          : [
              { weekStart: week('2026-10-29'), characters: 1 },
              { weekStart: week('2026-11-05'), characters: 5 },
              { weekStart: week('2026-11-12'), characters: 100 }
            ]
    })
  )
  try {
    const raid = await getJson(origin, '/stats/clears/michaela-hard')
    const challenge = await getJson(origin, '/stats/clears/engraved-nightmare-1')

    assert.deepEqual(raid.body.weeklyClears, [
      {
        weekStart: '2026-10-29',
        population: 900,
        firstCleared: 5,
        repeatCleared: 2,
        everCleared: 7
      },
      {
        weekStart: '2026-11-05',
        population: 1000,
        firstCleared: 4,
        repeatCleared: 11,
        everCleared: 11
      }
    ])
    assert.deepEqual(challenge.body.weeklyClears, [
      {
        weekStart: '2026-11-05',
        population: 1000,
        firstCleared: 5,
        repeatCleared: 1,
        everCleared: 6
      }
    ])
  } finally {
    await app.close()
  }
})

test('명성 구간은 그 주 분모의 기준 명성으로 읽고, 요일과 시간대는 그 컨텐츠와 그 주로 골라 읽는다', async () => {
  const bandSelections: [ClearWeekSelection, number][] = []
  const timeSelections: ClearWeekSelection[] = []
  const fameBands = [
    { fame: 124_000, population: 0, cleared: 2 },
    { fame: 126_000, population: 40, cleared: 10 }
  ]
  const { app, origin } = await listen(
    fakeReader({
      readFameBands: async (selection, minFame) => {
        bandSelections.push([selection, minFame])

        return fameBands
      },
      readContentTimes: async (selection) => {
        timeSelections.push(selection)

        return [{ weekday: 5, hour: 21, cleared: 15 }]
      }
    })
  )
  try {
    const { body } = await getJson(origin, '/stats/clears/michaela-hard?week=2026-11-05')
    const selection = { contentId: 'michaela-hard', kind: 'raid', weekStart: week('2026-11-05') }

    assert.deepEqual(bandSelections, [[selection, 126000]])
    assert.deepEqual(timeSelections, [selection])
    assert.deepEqual(body.fameBands, fameBands)
    assert.deepEqual(body.weekdays[1], { weekday: 5, cleared: 15 })
    assert.equal(body.hours[21].cleared, 15)
  } finally {
    await app.close()
  }
})

test('각인된 악몽 그래프 구간은 명성 118,000 아래를 빼고, 장비점수 400,000 아래와 400,000~500,000을 막대 하나씩으로 묶는다', async () => {
  const { app, origin } = await listen(
    fakeReader({
      readFameBands: async () => [
        { fame: 116_000, population: 0, cleared: 2 },
        { fame: 118_000, population: 30, cleared: 3 }
      ],
      readScoreBands: async () => [
        { kind: 'equipment', score: 290_000, population: 40, cleared: 1 },
        { kind: 'equipment', score: 300_000, population: 50, cleared: 2 },
        { kind: 'equipment', score: 390_000, population: 15, cleared: 1 },
        { kind: 'equipment', score: 400_000, population: 25, cleared: 4 },
        { kind: 'equipment', score: 490_000, population: 20, cleared: 3 },
        { kind: 'equipment', score: 500_000, population: 10, cleared: 5 },
        { kind: 'buff', score: 100_000, population: 60, cleared: 4 }
      ]
    })
  )
  try {
    const { body } = await getJson(origin, '/stats/clears/engraved-nightmare-1?week=2026-11-05')

    assert.deepEqual(body.fameBands, [{ fame: 118_000, population: 30, cleared: 3 }])
    assert.deepEqual(body.scoreBands, {
      equipment: [
        { score: 0, population: 105, cleared: 4 },
        { score: 400_000, population: 45, cleared: 7 },
        { score: 500_000, population: 10, cleared: 5 }
      ],
      buff: [{ score: 100_000, population: 60, cleared: 4 }]
    })
  } finally {
    await app.close()
  }
})

test('분모 기준 명성이 저장되지 않은 주의 명성 구간은 지금 컨텐츠 목록의 분모 기준 명성으로 읽는다', async () => {
  const minFames: number[] = []
  const { app, origin } = await listen(
    fakeReader({
      readPopulations: async () => [
        { ...population('michaela-hard', '2026-11-05', 1000), minFame: null }
      ],
      readFameBands: async (_selection, minFame) => {
        minFames.push(minFame)

        return []
      }
    })
  )
  try {
    await getJson(origin, '/stats/clears/michaela-hard')

    assert.deepEqual(minFames, [104_292])
  } finally {
    await app.close()
  }
})

test('목록은 레기온을 contents와 따로 주고, 레기온 분모가 없으면 그 레기온의 weeks가 빈 배열이다', async () => {
  const { app, origin } = await listen(fakeReader())
  try {
    const { body } = await getJson(origin, '/stats/clears')

    assert.ok(body.contents.every(({ kind }: { kind: string }) => kind !== 'legion'))
    assert.deepEqual(
      body.legions.map(({ id, kind, entryFame, latest, weeks }: Record<string, unknown>) => [
        id,
        kind,
        entryFame,
        latest,
        weeks
      ]),
      [
        ['legion-apocalypse', 'legion', 73_993, true, []],
        ['legion-venus', 'legion', 41_929, false, []]
      ]
    )
  } finally {
    await app.close()
  }
})

test('레기온 주는 저장한 레기온 분모마다 두고 클리어 수는 그 주에 깬 캐릭터 수다', async () => {
  const { app, origin } = await listen(
    fakeReader({
      readPopulations: async () => [
        ...populations,
        population('legion-venus', '2026-10-29', 900),
        population('legion-venus', '2026-11-05', 1500)
      ],
      readWeekRatioCounts: async () => [
        ...counts,
        count('legion-venus', '2026-10-29', null, 3),
        count('legion-venus', '2026-11-05', null, 7)
      ]
    })
  )
  try {
    const { body } = await getJson(origin, '/stats/clears')
    const venus = contentOf({ contents: body.legions, legions: [] }, 'legion-venus')

    assert.deepEqual(
      venus.weeks.map(({ weekStart, population, cleared, newlyCleared, ratios }) => ({
        weekStart,
        population,
        cleared,
        newlyCleared,
        ratios
      })),
      [
        {
          weekStart: '2026-10-29',
          population: 900,
          cleared: 3,
          newlyCleared: null,
          ratios: [{ ratio: null, cleared: 3 }]
        },
        {
          weekStart: '2026-11-05',
          population: 1500,
          cleared: 7,
          newlyCleared: null,
          ratios: [{ ratio: null, cleared: 7 }]
        }
      ]
    )
  } finally {
    await app.close()
  }
})

test('레기온 상세는 레이드처럼 그 주 레기온 클리어로 직업, 지난주 대비, 연속 주를 읽고 단계 기록은 읽지 않으며, 입장 명성이 수집 하한보다 낮은 베누스의 기준 명성은 입장 명성이다', async () => {
  const selections: ClearWeekSelection[] = []
  const comparisons: ClearWeekComparison[] = []
  const { app, origin } = await listen(
    fakeReader({
      readPopulations: async () => [
        ...populations,
        population('legion-venus', '2026-10-29', 900),
        population('legion-venus', '2026-11-05', 1500)
      ],
      readWeekRatioCounts: async () => [...counts, count('legion-venus', '2026-11-05', null, 7)],
      readContentJobFames: async (selection) => {
        selections.push(selection)

        return []
      },
      readWeekGroups: async (comparison) => {
        comparisons.push(comparison)

        return [{ group: 'both', cleared: 7, characters: 7, quantiles: null, max: null }]
      },
      readStreaks: async () => [{ weeks: 2, characters: 7 }]
    })
  )
  try {
    const detail = await getJson(origin, '/stats/clears/legion-venus')
    const rejected = await getJson(origin, '/stats/clears/legion-venus?week=2026-10-22')

    assert.equal(detail.status, 200)
    assert.deepEqual(selections, [
      { contentId: 'legion-venus', kind: 'legion', weekStart: week('2026-11-05') }
    ])
    assert.deepEqual(comparisons, [
      {
        contentId: 'legion-venus',
        weekStart: week('2026-11-05'),
        previousWeekStart: week('2026-10-29')
      }
    ])
    assert.deepEqual(
      {
        kind: detail.body.kind,
        entryFame: detail.body.entryFame,
        minFame: detail.body.week.minFame,
        weekStart: detail.body.week.weekStart,
        cleared: detail.body.week.cleared,
        bothCleared: detail.body.weekOverWeek?.both.cleared,
        streaks: detail.body.streaks,
        weekMoves: detail.body.weekMoves
      },
      {
        kind: 'legion',
        entryFame: 41_929,
        // 저장한 분모 기준 명성은 126,000이지만 베누스 입장 명성이 수집 하한보다 낮아 입장 명성을 준다.
        minFame: 41_929,
        weekStart: '2026-11-05',
        cleared: 7,
        bothCleared: 7,
        streaks: [{ weeks: 2, characters: 7 }],
        weekMoves: null
      }
    )
    assert.equal(rejected.status, 400)
  } finally {
    await app.close()
  }
})

const scoreSample = (kind: 'equipment' | 'buff', characters: number, low: number) => ({
  kind,
  ...fameSample(characters, low)
})

test('점수 분포는 장비 점수와 버프 점수를 따로 두고 20명 미만이거나 점수가 없으면 null이다', async () => {
  const { app, origin } = await listen(
    fakeReader({
      readScores: async () => [
        { contentId: 'michaela-hard', ...scoreSample('equipment', 30, 900_000) },
        { contentId: 'michaela-hard', ...scoreSample('buff', 19, 150_000) }
      ],
      readJobScores: async () => [
        {
          contentId: 'michaela-hard',
          jobId: job.jobId,
          jobGrowId: job.jobGrowId,
          ...scoreSample('buff', 25, 160_000)
        }
      ]
    })
  )
  try {
    const { body } = await getJson(origin, '/stats/clears/overview')
    const michaela = body.contents.find(({ id }: { id: string }) => id === 'michaela-hard')
    const challenge = body.contents.find(({ id }: { id: string }) => id === 'engraved-nightmare-1')

    assert.equal(michaela.scores.equipment.median, 900_002)
    assert.equal(michaela.scores.buff, null)
    assert.deepEqual(challenge.scores, noScores)
    const grow = michaela.jobs.find(
      ({ jobGrowId }: { jobGrowId: string }) => jobGrowId === job.jobGrowId
    )
    assert.deepEqual(
      { equipment: grow.scores.equipment, buffMedian: grow.scores.buff.median },
      { equipment: null, buffMedian: 160_002 }
    )
  } finally {
    await app.close()
  }
})

test('상세의 그룹별 점수 분포와 점수 구간은 점수 종류마다 나누어 준다', async () => {
  const { app, origin } = await listen(
    fakeReader({
      // 지난주 대비 그룹 점수는 지난주도 각인된 악몽 1주차 뒤여야 나오므로 11-12 주를 연다.
      readPopulations: async () => [
        ...populations,
        population('michaela-hard', '2026-11-12', 1100)
      ],
      readWeekGroups: async () => [groupSample('both', 30, 30)],
      readWeekGroupScores: async () => [
        { group: 'both', ...scoreSample('equipment', 22, 800_000) },
        { group: 'first', ...scoreSample('buff', 21, 140_000) }
      ],
      readScoreBands: async () => [
        { kind: 'buff', score: 140_000, population: 30, cleared: 21 },
        { kind: 'equipment', score: 800_000, population: 50, cleared: 22 }
      ]
    })
  )
  try {
    const { body } = await getJson(origin, '/stats/clears/michaela-hard')

    assert.equal(body.weekOverWeek.both.scores.equipment.median, 800_002)
    assert.equal(body.weekOverWeek.both.scores.buff, null)
    assert.equal(body.weekOverWeek.first.cleared, 0)
    assert.equal(body.weekOverWeek.first.scores.buff.median, 140_002)
    assert.deepEqual(body.scoreBands, {
      equipment: [{ score: 800_000, population: 50, cleared: 22 }],
      buff: [{ score: 140_000, population: 30, cleared: 21 }]
    })
  } finally {
    await app.close()
  }
})

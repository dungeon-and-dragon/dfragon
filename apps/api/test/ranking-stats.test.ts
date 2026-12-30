import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay, setImmediate as nextTurn } from 'node:timers/promises'
import type {
  EquipmentAdoptionDateQuery,
  FameRankingFilter,
  ItemAdoption,
  JobSkillAdoption,
  JobSkillAdoptionQuery,
  JobSkillAdoptionSnapshot,
  PatchSkillGrow,
  SetAdoption,
  RankedStoredCharacter,
  SetAdoptionQuery,
  SkillAdoptionDateQuery
} from '@dfragon/database'
import { DEFAULT_STATS_SETTINGS } from '@dfragon/lib/stats-settings'
import type { HttpAppHandle } from '@dfragon/http-server'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'
import type { RankingStatsRepository } from '../src/application/ranking-stats/repository.js'
import { RankingStatsService } from '../src/application/ranking-stats/service.js'

// 합성 캐릭터다. DB 읽기는 fake이며 필터와 정렬은 container-ranking-stats-check.mjs가 실제 DB로 확인한다.
const fetchedAt = new Date('2026-11-06T00:00:00.000Z')
function character(characterId: string, fame: number): RankedStoredCharacter {
  return {
    serverId: 'cain',
    characterId,
    characterName: `합성${characterId}`,
    adventureName: '합성모험단',
    level: 115,
    jobId: 'synthetic-job',
    jobGrowId: 'synthetic-grow',
    jobName: '귀검사(남)',
    jobGrowName: '眞 웨펀마스터',
    fame,
    guildId: null,
    guildName: null,
    fetchedAt,
    dealerSkillLearned: null,
    score: null,
    equipmentSet: null,
    oathSet: null
  }
}

// Neople /df/jobs의 프리스트(남), 프리스트(여)와 眞 크루세이더 ID다.
const malePriestJobId = 'f6a4ad30555b99b499c07835f87ce522'
const femalePriestJobId = '0c1b401bb09241570d364420b3ba3fd7'
const crusaderGrowId = '37495b941da3b1661bc900e68ef3b2c6'
const maleCrusaderQuery = `jobId=${malePriestJobId}&jobGrowId=${crusaderGrowId}`

const adoption: JobSkillAdoption = {
  minFame: 70000,
  sampleSize: 2,
  skills: [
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
  chainSampleSize: 2,
  chains: [{ skills: ['발도', null, '맹룡단공참', null], count: 1 }]
}

const computedAt = new Date('2026-11-06T15:00:00.000Z')

function adoptionSnapshot(job: JobSkillAdoptionQuery): JobSkillAdoptionSnapshot {
  return { ...job, computedAt, adoption }
}

const unusedReader: RankingStatsRepository = {
  readStatsSetting: async () => ({ ...DEFAULT_STATS_SETTINGS, updatedAt: null }),
  readFameRanking: async () => assert.fail('랭킹을 읽으면 안 된다'),
  countFameRanking: async () => assert.fail('랭킹 수를 세면 안 된다'),
  readJobSkillAdoptionSnapshot: async () => assert.fail('스킬 채택률을 읽으면 안 된다'),
  readSkillAdoptionDateSnapshot: async () => assert.fail('날짜별 스킬 채택률을 읽으면 안 된다'),
  readSetAdoption: async () => assert.fail('세트 선택 수를 읽으면 안 된다'),
  readShownSearchFilters: async () => assert.fail('검색 선택지 노출 설정을 읽으면 안 된다'),
  readItemAdoption: async () => assert.fail('아이템 선택 수를 읽으면 안 된다'),
  readSetAdoptionDateSnapshot: async () => assert.fail('날짜별 세트 선택 수를 읽으면 안 된다'),
  readItemAdoptionDateSnapshot: async () => assert.fail('날짜별 아이템 선택 수를 읽으면 안 된다'),
  readPatchSkillVisibility: async () => assert.fail('패치 스킬 노출 설정을 읽으면 안 된다'),
  readSkillLevelCaps: async () => []
}

// 필터를 넘기는지 보는 테스트가 빈 결과로 끝나지 않게 한 페이지만큼 있다고 센다.
const rankedReader: RankingStatsRepository = {
  ...unusedReader,
  countFameRanking: async () => 1
}

async function listen(
  rankingStats?: RankingStatsRepository
): Promise<{ app: HttpAppHandle; origin: string }> {
  const unused = async (): Promise<never> => assert.fail('Neople을 부르면 안 된다')
  const { app } = await createApiHttpApp({
    search: { searchCharacters: unused },
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    todayGrade: { fetchShopGrade: unused },
    rankingStats,
    writeAccessLog: () => undefined
  })
  await app.listen(0, '127.0.0.1')

  return { app, origin: await app.getUrl() }
}

async function getJson(origin: string, path: string) {
  const response = await fetch(new URL(path, origin))
  const body = await response.json()

  return { status: response.status, body }
}

test('명성 랭킹은 page 없이 부르면 query의 직업과 전직으로 첫 20명을 읽고 serverId는 무시하며 행에 rank를 붙이지 않는다', async () => {
  const reads: [FameRankingFilter, number, number][] = []
  const characters = [
    {
      ...character('a', 80000),
      score: { kind: 'equipment', value: 1234567, approximateSource: null },
      equipmentSet: { id: 'set-fairy', name: '소울 페어리 세트' },
      oathSet: { id: 16204, name: '야망의 용투 서약', option: '용투 : 세계를 태우는 불꽃' }
    },
    character('b', 70000)
  ] satisfies RankedStoredCharacter[]
  const scores = [{ calculator: 'equipment', value: 1234567, approximate: null }, null]
  const { app, origin } = await listen({
    ...rankedReader,
    readFameRanking: async (filter, limit, offset) => {
      reads.push([filter, limit, offset])

      return characters
    }
  })
  try {
    const answer = await getJson(
      origin,
      '/rankings/fame?serverId=cain&jobId=synthetic-job&jobGrowId=synthetic-grow'
    )
    const all = await getJson(origin, '/rankings/fame')

    assert.equal(answer.status, 200)
    assert.deepEqual(answer.body, {
      characters: characters.map(({ dealerSkillLearned, ...character }, index) => ({
        ...character,
        fetchedAt: '2026-11-06T00:00:00.000Z',
        role: 'dealer',
        score: scores[index]
      })),
      pageCount: 1
    })
    assert.equal(all.status, 200)
    assert.deepEqual(reads, [
      [{ jobId: 'synthetic-job', jobGrowId: 'synthetic-grow' }, 20, 0],
      [{}, 20, 0]
    ])
  } finally {
    await app.close()
  }
})

test('명성 랭킹은 세트 필터를 직업 필터와 함께 넘긴다', async () => {
  const reads: FameRankingFilter[] = []
  const { app, origin } = await listen({
    ...rankedReader,
    readFameRanking: async (filter) => {
      reads.push(filter)

      return []
    }
  })
  try {
    const query =
      'jobId=synthetic-job&jobGrowId=synthetic-grow&equipmentSetId=set-fairy&oathSetId=16204&oathSetOption=용투'
    const { status } = await getJson(origin, `/rankings/fame?${encodeURI(query)}`)

    assert.equal(status, 200)
    assert.deepEqual(reads, [
      {
        jobId: 'synthetic-job',
        jobGrowId: 'synthetic-grow',
        equipmentSetId: 'set-fairy',
        oathSetId: 16204,
        oathSetOption: '용투'
      }
    ])
  } finally {
    await app.close()
  }
})

test('명성 랭킹은 쉼표로 이은 itemIds를 목록으로 바꿔 세트, 직업 필터와 함께 넘긴다', async () => {
  const reads: FameRankingFilter[] = []
  const { app, origin } = await listen({
    ...rankedReader,
    readFameRanking: async (filter) => {
      reads.push(filter)

      return []
    }
  })
  try {
    const one = await getJson(origin, '/rankings/fame?itemIds=weapon-a')
    const five = await getJson(
      origin,
      '/rankings/fame?jobId=synthetic-job&equipmentSetId=set-fairy&itemIds=a,b,c,d,e'
    )

    assert.equal(one.status, 200)
    assert.deepEqual(one.body, { characters: [], pageCount: 1 })
    assert.equal(five.status, 200)
    assert.deepEqual(reads, [
      { itemIds: ['weapon-a'] },
      { jobId: 'synthetic-job', equipmentSetId: 'set-fairy', itemIds: ['a', 'b', 'c', 'd', 'e'] }
    ])
  } finally {
    await app.close()
  }
})

test('명성 랭킹은 fameFrom, fameTo를 숫자로 바꿔 직업 필터와 함께 넘긴다', async () => {
  const reads: FameRankingFilter[] = []
  const { app, origin } = await listen({
    ...rankedReader,
    readFameRanking: async (filter) => {
      reads.push(filter)

      return []
    }
  })

  try {
    const range = await getJson(
      origin,
      '/rankings/fame?jobId=synthetic-job&fameFrom=136000&fameTo=138000'
    )
    const same = await getJson(origin, '/rankings/fame?fameFrom=0&fameTo=0')
    const from = await getJson(origin, '/rankings/fame?fameFrom=136000')

    assert.deepEqual([range.status, same.status, from.status], [200, 200, 200])
    assert.deepEqual(reads, [
      { jobId: 'synthetic-job', fameFrom: 136000, fameTo: 138000 },
      { fameFrom: 0, fameTo: 0 },
      { fameFrom: 136000 }
    ])
  } finally {
    await app.close()
  }
})

test('명성 랭킹은 음수, 소수, 0으로 시작하는 수, 10자리 이상, 빈 값, 중복, fameTo보다 큰 fameFrom을 400으로 거절한다', async () => {
  const { app, origin } = await listen(unusedReader)

  try {
    for (const query of [
      'fameFrom=-1',
      'fameFrom=1.5',
      'fameFrom=0136000',
      'fameTo=1000000000',
      'fameFrom=',
      'fameTo=1&fameTo=2',
      'fameFrom=138000&fameTo=136000'
    ]) {
      const { status, body } = await getJson(origin, `/rankings/fame?${query}`)
      assert.equal(status, 400, query)
      assert.equal(body.error.code, 'INVALID_CHARACTER_QUERY', query)
    }
  } finally {
    await app.close()
  }
})

test('명성 랭킹은 빈 itemIds와 빈 항목, 같은 itemId의 중복, 여섯 개 이상, 같은 key의 중복을 400으로 거절한다', async () => {
  const { app, origin } = await listen(unusedReader)
  try {
    for (const query of [
      'itemIds=',
      'itemIds=a,',
      'itemIds=a,,b',
      'itemIds=a,a',
      'itemIds=a,b,c,d,e,f',
      'itemIds=a&itemIds=b'
    ]) {
      const { status, body } = await getJson(origin, `/rankings/fame?${query}`)
      assert.equal(status, 400, query)
      assert.equal(body.error.code, 'INVALID_CHARACTER_QUERY', query)
    }
  } finally {
    await app.close()
  }
})

test('명성 랭킹은 쉼표로 이은 스킬 이름~개화 종류 쌍을 개화 목록으로 바꿔 직업, 전직, 세트, 아이템 필터와 함께 넘긴다', async () => {
  const reads: FameRankingFilter[] = []
  const { app, origin } = await listen({
    ...rankedReader,
    readFameRanking: async (filter) => {
      reads.push(filter)

      return []
    }
  })

  try {
    const job = 'jobId=synthetic-job&jobGrowId=synthetic-grow'
    // 운영 데이터의 스킬 이름에 쓰이는 공백, 괄호, 쌍점, 대괄호, 느낌표를 넣은 합성 이름이다.
    const names = ['발도', '귀참 : 나락 (각성) [EX]!', '삼', '사', '오']
    const fivePairs = names.map((name, index) => `${name}~${(index % 2) + 1}`).join(',')
    const one = await getJson(
      origin,
      `/rankings/fame?${job}&evolutions=${encodeURIComponent(`${names[0]}~2`)}`
    )
    const five = await getJson(
      origin,
      `/rankings/fame?${job}&equipmentSetId=set-fairy&itemIds=weapon-a&evolutions=${encodeURIComponent(fivePairs)}`
    )

    assert.deepEqual([one.status, five.status], [200, 200])
    assert.deepEqual(reads, [
      {
        jobId: 'synthetic-job',
        jobGrowId: 'synthetic-grow',
        evolutions: [{ name: '발도', type: 2 }]
      },
      {
        jobId: 'synthetic-job',
        jobGrowId: 'synthetic-grow',
        equipmentSetId: 'set-fairy',
        itemIds: ['weapon-a'],
        evolutions: [
          { name: '발도', type: 1 },
          { name: '귀참 : 나락 (각성) [EX]!', type: 2 },
          { name: '삼', type: 1 },
          { name: '사', type: 2 },
          { name: '오', type: 1 }
        ]
      }
    ])
  } finally {
    await app.close()
  }
})

test('명성 랭킹은 전직 없는 개화, 빈 값과 빈 쌍, 종류가 1, 2가 아니거나 빠진 쌍, 같은 스킬의 중복, 여섯 쌍 이상, 같은 key의 중복을 400으로 거절한다', async () => {
  const { app, origin } = await listen(unusedReader)

  try {
    const job = 'jobId=synthetic-job&jobGrowId=synthetic-grow'

    for (const query of [
      'evolutions=발도~1',
      'jobId=synthetic-job&evolutions=발도~1',
      `${job}&evolutions=`,
      `${job}&evolutions=발도~1,`,
      `${job}&evolutions=~1`,
      `${job}&evolutions=발도~3`,
      `${job}&evolutions=발도~0`,
      `${job}&evolutions=발도`,
      `${job}&evolutions=발도~1~2`,
      `${job}&evolutions=발도~1,발도~2`,
      `${job}&evolutions=가~1,나~1,다~1,라~1,마~1,바~1`,
      `${job}&evolutions=발도~1&evolutions=삼~1`
    ]) {
      const { status, body } = await getJson(origin, `/rankings/fame?${encodeURI(query)}`)
      assert.equal(status, 400, query)
      assert.equal(body.error.code, 'INVALID_CHARACTER_QUERY', query)
    }
  } finally {
    await app.close()
  }
})

test('명성 랭킹은 page 번호의 20명을 읽고, 센 수로 페이지 수를 주며 마지막 페이지 뒤는 읽지 않는다', async () => {
  const sorted = Array.from({ length: 45 }, (_, index) =>
    character(`p${String(index).padStart(3, '0')}`, 90000 - index)
  )
  const offsets: number[] = []
  const { app, origin } = await listen({
    ...unusedReader,
    countFameRanking: async () => sorted.length,
    readFameRanking: async (_filter, limit, offset) => {
      offsets.push(offset)

      return sorted.slice(offset, offset + limit)
    }
  })
  try {
    const second = await getJson(origin, '/rankings/fame?page=2')
    const last = await getJson(origin, '/rankings/fame?page=3')
    const beyond = await getJson(origin, '/rankings/fame?page=4')
    const idsOf = ({ body }: { body: { characters: { characterId: string }[] } }) =>
      body.characters.map(({ characterId }) => characterId)

    assert.deepEqual(
      idsOf(second),
      sorted.slice(20, 40).map(({ characterId }) => characterId)
    )
    assert.deepEqual(idsOf(last), ['p040', 'p041', 'p042', 'p043', 'p044'])
    assert.deepEqual(beyond.body, { characters: [], pageCount: 3 })
    assert.deepEqual(
      [second, last].map(({ body }) => body.pageCount),
      [3, 3]
    )
    assert.deepEqual(offsets, [20, 40])
  } finally {
    await app.close()
  }
})

test('랭킹 수는 같은 필터면 한 번만 세고 필터가 다르면 따로 센다', async () => {
  const counted: FameRankingFilter[] = []
  const { app, origin } = await listen({
    ...unusedReader,
    countFameRanking: async (filter) => {
      counted.push(filter)

      return 0
    }
  })
  try {
    await getJson(origin, '/rankings/fame?jobId=synthetic-job')
    await getJson(origin, '/rankings/fame?jobId=synthetic-job&page=2')
    await getJson(origin, '/rankings/fame?sort=buffScore')

    assert.deepEqual(counted, [{ jobId: 'synthetic-job' }, { sort: 'buffScore' }])
  } finally {
    await app.close()
  }
})

// 실제 시계로 TTL을 넘기므로 TTL은 1ms로 줄이고 그보다 넉넉히 기다린다.
const SHORT_COUNT_TTL_MS = 1
const PAST_COUNT_TTL_MS = 20

// 정한 수를 다 쓴 뒤 뒤에서 다시 센 값이 응답에 섞이면 드러나게 어느 테스트의 수와도 다른 값으로 둔다.
const UNPLANNED_COUNT = 1_000

function countsInTurn(
  ...totals: (() => Promise<number>)[]
): RankingStatsRepository['countFameRanking'] {
  return () => (totals.shift() ?? (async () => UNPLANNED_COUNT))()
}

// 다시 세는 동안 기다리면 수를 끝내 주지 않아 멈추므로 시간 제한으로 실패하게 한다.
test('TTL이 지난 필터 랭킹은 기억한 수로 먼저 답하고 뒤에서 다시 센 수를 다음 요청에 쓴다', {
  timeout: 5_000
}, async () => {
  let finishRecount: (count: number) => void = () => assert.fail('다시 세기 전이다')
  const recount = new Promise<number>((resolve) => {
    finishRecount = resolve
  })
  const service = new RankingStatsService(
    {
      ...unusedReader,
      countFameRanking: countsInTurn(
        async () => 40,
        () => recount
      ),
      readFameRanking: async () => []
    },
    SHORT_COUNT_TTL_MS
  )
  const filter = { jobId: 'synthetic-job' }

  const counted = await service.fameRanking(filter, 1)
  await delay(PAST_COUNT_TTL_MS)
  const stale = await service.fameRanking(filter, 1)
  finishRecount(100)
  await nextTurn()
  const recounted = await service.fameRanking(filter, 1)

  assert.deepEqual(
    [counted, stale, recounted].map(({ pageCount }) => pageCount),
    [2, 2, 5]
  )
})

test('필터 없는 랭킹은 정렬이 달라도 TTL이 지난 뒤 다시 세지 않는다', async () => {
  const counted: FameRankingFilter[] = []
  const service = new RankingStatsService(
    {
      ...unusedReader,
      countFameRanking: async (filter) => {
        counted.push(filter)

        return 40
      },
      readFameRanking: async () => []
    },
    SHORT_COUNT_TTL_MS
  )

  await service.fameRanking({}, 1)
  await service.fameRanking({ sort: 'buffScore' }, 1)
  await delay(PAST_COUNT_TTL_MS)
  await service.fameRanking({}, 2)
  await service.fameRanking({ sort: 'buffScore' }, 2)
  await nextTurn()

  assert.deepEqual(counted, [{}, { sort: 'buffScore' }])
})

test('기억한 수가 낡았을 때 그 수를 넘는 페이지는 다시 센 수로 답한다', async () => {
  const offsets: number[] = []
  const service = new RankingStatsService(
    {
      ...unusedReader,
      countFameRanking: countsInTurn(
        async () => 20,
        async () => 40
      ),
      readFameRanking: async (_filter, _limit, offset) => {
        offsets.push(offset)

        return []
      }
    },
    SHORT_COUNT_TTL_MS
  )
  const filter = { jobId: 'synthetic-job' }

  await service.fameRanking(filter, 1)
  await delay(PAST_COUNT_TTL_MS)
  const second = await service.fameRanking(filter, 2)

  assert.equal(second.pageCount, 2)
  assert.deepEqual(offsets, [0, 20])
})

test('필터 없는 랭킹을 0명으로 셌으면 TTL이 지난 뒤 다시 센 수로 페이지 수를 준다', async () => {
  const service = new RankingStatsService(
    {
      ...unusedReader,
      countFameRanking: countsInTurn(
        async () => 0,
        async () => 40
      ),
      readFameRanking: async () => []
    },
    SHORT_COUNT_TTL_MS
  )

  const empty = await service.fameRanking({ sort: 'buffScore' }, 1)
  await delay(PAST_COUNT_TTL_MS)
  const filled = await service.fameRanking({ sort: 'buffScore' }, 1)

  assert.deepEqual(
    [empty, filled].map(({ pageCount }) => pageCount),
    [0, 2]
  )
})

test('TTL이 지난 뒤 다시 세다 실패해도 다음 요청은 기억한 수로 답한다', async () => {
  const service = new RankingStatsService(
    {
      ...unusedReader,
      countFameRanking: countsInTurn(
        async () => 40,
        async () => {
          throw new Error('synthetic database failure')
        },
        async () => 60
      ),
      readFameRanking: async () => []
    },
    SHORT_COUNT_TTL_MS
  )
  const filter = { jobId: 'synthetic-job' }

  await service.fameRanking(filter, 1)
  await delay(PAST_COUNT_TTL_MS)
  await service.fameRanking(filter, 1)
  await nextTurn()
  const afterFailure = await service.fameRanking(filter, 1)

  assert.equal(afterFailure.pageCount, 2)
})

test('랭킹은 sort와 scoreFrom, scoreTo를 숫자로 바꿔 직업 필터와 함께 넘긴다', async () => {
  const reads: FameRankingFilter[] = []
  const { app, origin } = await listen({
    ...rankedReader,
    readFameRanking: async (filter) => {
      reads.push(filter)

      return []
    }
  })

  try {
    const job = 'jobId=synthetic-job&jobGrowId=synthetic-grow'
    const statuses = await Promise.all(
      [
        `sort=equipmentScore&${job}&scoreFrom=1000000&scoreTo=1200000`,
        'sort=buffScore&scoreFrom=0',
        `sort=fame&${job}&fameFrom=136000`
      ].map(async (query) => (await getJson(origin, `/rankings/fame?${query}`)).status)
    )

    assert.deepEqual(statuses, [200, 200, 200])
    assert.deepEqual(
      reads.toSorted((left, right) => String(left.sort).localeCompare(String(right.sort))),
      [
        { sort: 'buffScore', scoreFrom: 0 },
        {
          sort: 'equipmentScore',
          jobId: 'synthetic-job',
          jobGrowId: 'synthetic-grow',
          scoreFrom: 1000000,
          scoreTo: 1200000
        },
        { sort: 'fame', jobId: 'synthetic-job', jobGrowId: 'synthetic-grow', fameFrom: 136000 }
      ]
    )
  } finally {
    await app.close()
  }
})

test('랭킹은 모르는 sort, 기준과 맞지 않는 범위, scoreTo보다 큰 scoreFrom, 잘못된 점수를 400으로 거절한다', async () => {
  const { app, origin } = await listen(unusedReader)

  try {
    for (const query of [
      'sort=score',
      'sort=',
      'scoreFrom=1',
      'sort=fame&scoreTo=1',
      'sort=equipmentScore&fameFrom=1',
      'sort=buffScore&fameTo=1',
      'sort=equipmentScore&scoreFrom=2&scoreTo=1',
      'sort=equipmentScore&scoreFrom=-1',
      'sort=equipmentScore&scoreFrom=1.5',
      'sort=equipmentScore&scoreTo=1000000000',
      'sort=equipmentScore&sort=buffScore'
    ]) {
      const { status, body } = await getJson(origin, `/rankings/fame?${query}`)
      assert.equal(status, 400, query)
      assert.equal(body.error.code, 'INVALID_CHARACTER_QUERY', query)
    }
  } finally {
    await app.close()
  }
})

test('명성 랭킹은 oathSetId 없는 oathSetOption, 숫자가 아닌 oathSetId, 1보다 작거나 정수가 아닌 page와 빈 세트 값을 400으로 거절한다', async () => {
  const { app, origin } = await listen(unusedReader)
  try {
    for (const query of [
      'oathSetOption=%EC%9A%A9%ED%88%AC',
      'oathSetId=abc',
      'oathSetId=0',
      'oathSetId=16204&oathSetId=16205',
      'equipmentSetId=',
      'equipmentSetId=set-a&equipmentSetId=set-b',
      'page=',
      'page=0',
      'page=-1',
      'page=1.5',
      'page=01',
      'page=1&page=2'
    ]) {
      const { status, body } = await getJson(origin, `/rankings/fame?${query}`)
      assert.equal(status, 400, query)
      assert.equal(body.error.code, 'INVALID_CHARACTER_QUERY', query)
    }
  } finally {
    await app.close()
  }
})

test('명성 랭킹과 세트, 아이템 선택 수는 빈 값, 중복 query와 jobId 없는 jobGrowId를 400으로 거절한다', async () => {
  const { app, origin } = await listen(unusedReader)
  try {
    for (const query of [
      'jobId=synthetic-job&jobId=other-job',
      'jobId=',
      'jobGrowId=synthetic-grow'
    ]) {
      for (const path of ['/rankings/fame', '/stats/sets', '/stats/items']) {
        const { status, body } = await getJson(origin, `${path}?${query}`)
        assert.equal(status, 400, `${path}?${query}`)
        assert.equal(body.error.code, 'INVALID_CHARACTER_QUERY', `${path}?${query}`)
      }
    }
  } finally {
    await app.close()
  }
})

test('세트, 아이템 선택 수는 목록에 없거나 비었거나 중복인 sample을 400으로 거절한다', async () => {
  const { app, origin } = await listen(unusedReader)
  try {
    for (const query of ['sample=top500', 'sample=', 'sample=top&sample=all']) {
      for (const path of ['/stats/sets', '/stats/items']) {
        const { status, body } = await getJson(origin, `${path}?${query}`)
        assert.equal(status, 400, `${path}?${query}`)
        assert.equal(body.error.code, 'INVALID_CHARACTER_QUERY', `${path}?${query}`)
      }
    }
  } finally {
    await app.close()
  }
})

test('명성 랭킹과 스킬 채택률은 남성 크루세이더의 role을 그대로 넘긴다', async () => {
  const rankingReads: FameRankingFilter[] = []
  const adoptionReads: JobSkillAdoptionQuery[] = []
  const { app, origin } = await listen({
    ...rankedReader,
    readFameRanking: async (filter) => {
      rankingReads.push(filter)

      return []
    },
    readJobSkillAdoptionSnapshot: async (job) => {
      adoptionReads.push(job)

      return adoptionSnapshot(job)
    }
  })
  try {
    for (const role of ['dealer', 'buffer']) {
      assert.equal(
        (await getJson(origin, `/rankings/fame?${maleCrusaderQuery}&role=${role}`)).status,
        200
      )
      assert.equal(
        (await getJson(origin, `/stats/skills?${maleCrusaderQuery}&role=${role}`)).status,
        200
      )
    }

    const maleCrusader = { jobId: malePriestJobId, jobGrowId: crusaderGrowId }
    assert.deepEqual(rankingReads, [
      { ...maleCrusader, role: 'dealer' },
      { ...maleCrusader, role: 'buffer' }
    ])
    assert.deepEqual(adoptionReads, [
      { ...maleCrusader, role: 'dealer' },
      { ...maleCrusader, role: 'buffer' }
    ])
  } finally {
    await app.close()
  }
})

test('role은 남성 크루세이더 전직이 아니거나 값이 다르거나 중복이면 400으로 거절한다', async () => {
  const { app, origin } = await listen(unusedReader)
  try {
    for (const query of [
      `jobId=${femalePriestJobId}&jobGrowId=${crusaderGrowId}&role=dealer`,
      `jobId=${malePriestJobId}&jobGrowId=618326026de1a1f1cfba5dbd0b8396e7&role=dealer`,
      `jobId=${malePriestJobId}&role=buffer`,
      'role=dealer',
      `${maleCrusaderQuery}&role=synergy`,
      `${maleCrusaderQuery}&role=`,
      `${maleCrusaderQuery}&role=dealer&role=buffer`
    ]) {
      for (const path of ['/rankings/fame', '/stats/skills', '/stats/sets', '/stats/items']) {
        const { status, body } = await getJson(origin, `${path}?${query}`)
        assert.equal(status, 400, `${path}?${query}`)
        assert.equal(body.error.code, 'INVALID_CHARACTER_QUERY', `${path}?${query}`)
      }
    }
  } finally {
    await app.close()
  }
})

test('명성 랭킹 수를 세지 못하면 목록을 읽지 않고 500 INTERNAL_SERVER_ERROR를 준다', async () => {
  const { app, origin } = await listen({
    ...unusedReader,
    countFameRanking: async () => {
      throw new Error('synthetic database failure')
    }
  })
  try {
    const { status, body } = await getJson(origin, '/rankings/fame')

    assert.equal(status, 500)
    assert.equal(body.error.code, 'INTERNAL_SERVER_ERROR')
  } finally {
    await app.close()
  }
})

test('명성 랭킹 DB 읽기가 실패하면 500 INTERNAL_SERVER_ERROR를 준다', async () => {
  const { app, origin } = await listen({
    ...rankedReader,
    readFameRanking: async () => {
      throw new Error('synthetic database failure')
    }
  })
  try {
    const { status, body } = await getJson(origin, '/rankings/fame')

    assert.equal(status, 500)
    assert.equal(body.error.code, 'INTERNAL_SERVER_ERROR')
  } finally {
    await app.close()
  }
})

const setAdoption: SetAdoption = {
  computedAt,
  sampleSize: 3,
  equipmentSets: [
    { setId: 'set-fairy', name: '소울 페어리 세트', count: 2 },
    { setId: null, name: null, count: 1 }
  ],
  oathSets: [
    {
      setId: 16204,
      name: '야망의 용투 서약',
      count: 2,
      options: [{ name: '용투 : 세계를 태우는 불꽃', count: 2 }]
    },
    { setId: null, name: null, count: 1, options: [{ name: null, count: 1 }] }
  ],
  combos: [
    { equipmentSetId: 'set-fairy', oathSetId: 16204, count: 2 },
    { equipmentSetId: null, oathSetId: null, count: 1 }
  ]
}

test('세트 선택 수는 요청마다 query의 표본, 직업, 전직, 남성 크루세이더 role로 저장분을 읽어 계산 시각과 함께 준다', async () => {
  const reads: SetAdoptionQuery[] = []
  const { app, origin } = await listen({
    ...unusedReader,
    readSetAdoption: async (query) => {
      reads.push(query)

      return setAdoption
    }
  })
  try {
    const all = await getJson(origin, '/stats/sets')
    const job = await getJson(origin, '/stats/sets?jobId=synthetic-job&sample=fame')
    const dealer = await getJson(origin, `/stats/sets?${maleCrusaderQuery}&role=dealer&sample=top`)

    assert.deepEqual(all, {
      status: 200,
      body: { ...setAdoption, computedAt: '2026-11-06T15:00:00.000Z' }
    })
    assert.equal(job.status, 200)
    assert.equal(dealer.status, 200)
    assert.deepEqual(reads, [
      { sample: 'all' },
      { jobId: 'synthetic-job', sample: 'fame' },
      { jobId: malePriestJobId, jobGrowId: crusaderGrowId, role: 'dealer', sample: 'top' }
    ])
  } finally {
    await app.close()
  }
})

const itemAdoption: ItemAdoption = {
  computedAt,
  sampleSize: 3,
  slots: [
    {
      slotId: 'WEAPON',
      items: [
        {
          itemId: 'weapon-a',
          name: '합성 무기',
          typeDetail: '도',
          rarity: '태초',
          level: 115,
          count: 2
        },
        {
          itemId: 'weapon-b',
          name: '합성 다른 무기',
          typeDetail: '낫',
          rarity: null,
          level: null,
          count: 1
        }
      ]
    },
    {
      slotId: 'SUPPORT',
      items: [
        {
          itemId: 'support-a',
          name: '합성 보조장비',
          typeDetail: '보조장비',
          rarity: '에픽',
          level: null,
          count: 1
        }
      ]
    }
  ],
  oathUpgrades: [
    {
      step: 1,
      options: [
        { name: '강인한 통찰', count: 2 },
        { name: '고요한 호흡', count: 1 }
      ]
    }
  ]
}

test('무기, 유일 장비, 묵언의 진의 선택 수는 요청마다 query의 표본, 직업, 전직, 남성 크루세이더 role로 저장분을 읽어 계산 시각과 함께 준다', async () => {
  const reads: SetAdoptionQuery[] = []
  const { app, origin } = await listen({
    ...unusedReader,
    readItemAdoption: async (query) => {
      reads.push(query)

      return itemAdoption
    }
  })
  try {
    const all = await getJson(origin, '/stats/items')
    const dealer = await getJson(origin, `/stats/items?${maleCrusaderQuery}&role=dealer&sample=top`)

    assert.deepEqual(all, {
      status: 200,
      body: { ...itemAdoption, computedAt: '2026-11-06T15:00:00.000Z' }
    })
    assert.equal(dealer.status, 200)
    assert.deepEqual(reads, [
      { sample: 'all' },
      { jobId: malePriestJobId, jobGrowId: crusaderGrowId, role: 'dealer', sample: 'top' }
    ])
  } finally {
    await app.close()
  }
})

test('세트, 아이템 선택 수는 snapshotDate를 주면 그 날짜, 전직, 역할의 저장분을 같은 응답 모양으로 준다', async () => {
  const setReads: EquipmentAdoptionDateQuery[] = []
  const itemReads: EquipmentAdoptionDateQuery[] = []
  const snapshotComputedAt = new Date('2026-12-02T21:00:00.000Z')
  const datedSets = { ...setAdoption, computedAt: snapshotComputedAt, combos: [] }
  const datedItems = { ...itemAdoption, computedAt: snapshotComputedAt }
  const { app, origin } = await listen({
    ...unusedReader,
    readSetAdoptionDateSnapshot: async (query) => {
      setReads.push(query)

      return datedSets
    },
    readItemAdoptionDateSnapshot: async (query) => {
      itemReads.push(query)

      return datedItems
    }
  })

  try {
    const sets = await getJson(
      origin,
      `/stats/sets?${maleCrusaderQuery}&role=dealer&snapshotDate=2026-12-02`
    )
    const items = await getJson(
      origin,
      '/stats/items?jobId=synthetic-job&jobGrowId=synthetic-grow&snapshotDate=2026-12-10'
    )

    assert.deepEqual(sets, {
      status: 200,
      body: { ...datedSets, computedAt: '2026-12-02T21:00:00.000Z' }
    })
    assert.deepEqual(items, {
      status: 200,
      body: { ...datedItems, computedAt: '2026-12-02T21:00:00.000Z' }
    })
    assert.deepEqual(setReads, [
      {
        snapshotDate: '2026-12-02',
        jobId: malePriestJobId,
        jobGrowId: crusaderGrowId,
        role: 'dealer'
      }
    ])
    assert.deepEqual(itemReads, [
      { snapshotDate: '2026-12-10', jobId: 'synthetic-job', jobGrowId: 'synthetic-grow' }
    ])
  } finally {
    await app.close()
  }
})

test('세트, 아이템 선택 수는 전직이 없거나 표본과 함께 준 snapshotDate와 날짜 형식이 아닌 snapshotDate를 400으로 거절한다', async () => {
  const { app, origin } = await listen(unusedReader)
  const grow = 'jobId=synthetic-job&jobGrowId=synthetic-grow'

  try {
    for (const query of [
      'snapshotDate=2026-12-02',
      'jobId=synthetic-job&snapshotDate=2026-12-02',
      `${grow}&sample=all&snapshotDate=2026-12-02`,
      `${grow}&snapshotDate=2026-12-2`,
      `${grow}&snapshotDate=2026-12-02T00:00:00Z`,
      `${grow}&snapshotDate=`
    ]) {
      for (const path of ['/stats/sets', '/stats/items']) {
        const { status, body } = await getJson(origin, `${path}?${query}`)
        assert.equal(status, 400, `${path}?${query}`)
        assert.equal(body.error.code, 'INVALID_CHARACTER_QUERY', `${path}?${query}`)
      }
    }
  } finally {
    await app.close()
  }
})

test('DB 설정이 없으면 랭킹은 비어 있고 세트, 아이템 통계의 표본 수는 0, computedAt은 null이다', async () => {
  const { app, origin } = await listen()
  try {
    assert.deepEqual(await getJson(origin, '/rankings/fame'), {
      status: 200,
      body: { characters: [], pageCount: 0 }
    })
    assert.deepEqual(await getJson(origin, '/stats/sets?jobId=synthetic-job'), {
      status: 200,
      body: { computedAt: null, sampleSize: 0, equipmentSets: [], oathSets: [], combos: [] }
    })
    assert.deepEqual(await getJson(origin, '/stats/items?jobId=synthetic-job'), {
      status: 200,
      body: { computedAt: null, sampleSize: 0, slots: [], oathUpgrades: [] }
    })
  } finally {
    await app.close()
  }
})

test('통계 설정은 공개 항목만 반환하고 재집계 전에도 스킬 응답에 변경된 상위 인원을 반영한다', async () => {
  const settings = {
    skillTopCount: 240,
    setTopCount: 640,
    minFame: 120000,
    minSample: 30,
    nightmareMergedRankingSize: 50
  }
  const { app, origin } = await listen({
    ...unusedReader,
    readStatsSetting: async () => ({
      ...settings,
      skillChainTopCount: 8,
      lastPatchStartedAt: computedAt,
      updatedAt: computedAt
    }),
    readJobSkillAdoptionSnapshot: async (job) => adoptionSnapshot(job)
  })

  try {
    const path = '/stats/skills?jobId=synthetic-job&jobGrowId=synthetic-grow'
    assert.deepEqual(await getJson(origin, '/stats/settings'), { status: 200, body: settings })
    assert.equal((await getJson(origin, path)).body.topCount, 240)

    settings.skillTopCount = 300
    assert.deepEqual(await getJson(origin, '/stats/settings'), { status: 200, body: settings })
    assert.equal((await getJson(origin, path)).body.topCount, 300)
  } finally {
    await app.close()
  }
})

test('스킬 채택률은 요청마다 그 전직의 저장분을 읽어 저장된 값, 계산 시각과 topCount를 준다', async () => {
  const reads: JobSkillAdoptionQuery[] = []
  let sampleSize = adoption.sampleSize
  const { app, origin } = await listen({
    ...unusedReader,
    readJobSkillAdoptionSnapshot: async (job) => {
      reads.push(job)

      return { ...job, computedAt, adoption: { ...adoption, sampleSize } }
    }
  })
  try {
    const path = '/stats/skills?jobId=synthetic-job&jobGrowId=synthetic-grow'
    const first = await getJson(origin, path)
    sampleSize = 3
    const next = await getJson(origin, path)

    assert.deepEqual(first, {
      status: 200,
      body: { computedAt: '2026-11-06T15:00:00.000Z', topCount: 500, levelCaps: [], ...adoption }
    })
    assert.equal(next.body.sampleSize, 3)
    const job = { jobId: 'synthetic-job', jobGrowId: 'synthetic-grow' }
    assert.deepEqual(reads, [job, job])
  } finally {
    await app.close()
  }
})

test('스킬 채택률은 snapshotDate를 주면 그 날짜에 고정 저장한 값과 기존 상위 500명을, 최신 조회에는 설정한 300명을 준다', async () => {
  const dateReads: SkillAdoptionDateQuery[] = []
  const snapshotComputedAt = new Date('2026-12-02T10:00:00.000Z')
  const { app, origin } = await listen({
    ...unusedReader,
    readStatsSetting: async () => ({
      ...DEFAULT_STATS_SETTINGS,
      skillTopCount: 300,
      updatedAt: computedAt
    }),
    readJobSkillAdoptionSnapshot: async (job) => adoptionSnapshot(job),
    readSkillAdoptionDateSnapshot: async (query) => {
      dateReads.push(query)
      const { snapshotDate: _snapshotDate, ...job } = query

      return { ...job, computedAt: snapshotComputedAt, adoption: { ...adoption, sampleSize: 7 } }
    }
  })

  try {
    const latest = await getJson(origin, `/stats/skills?${maleCrusaderQuery}&role=dealer`)
    const dated = await getJson(
      origin,
      `/stats/skills?${maleCrusaderQuery}&role=dealer&snapshotDate=2026-12-02`
    )

    assert.deepEqual(latest, {
      status: 200,
      body: { computedAt: '2026-11-06T15:00:00.000Z', topCount: 300, levelCaps: [], ...adoption }
    })
    assert.deepEqual(dated, {
      status: 200,
      body: {
        computedAt: '2026-12-02T10:00:00.000Z',
        topCount: 500,
        levelCaps: [],
        ...adoption,
        sampleSize: 7
      }
    })
    assert.deepEqual(dateReads, [
      {
        snapshotDate: '2026-12-02',
        jobId: malePriestJobId,
        jobGrowId: crusaderGrowId,
        role: 'dealer'
      }
    ])
  } finally {
    await app.close()
  }
})

test('스킬 채택률은 저장한 적 없는 날짜면 날짜 저장의 표본 수와 빈 값을 준다', async () => {
  const { app, origin } = await listen({
    ...unusedReader,
    readSkillAdoptionDateSnapshot: async () => null
  })

  try {
    assert.deepEqual(
      await getJson(
        origin,
        '/stats/skills?jobId=synthetic-job&jobGrowId=synthetic-grow&snapshotDate=2026-01-01'
      ),
      {
        status: 200,
        body: {
          computedAt: null,
          topCount: 500,
          levelCaps: [],
          minFame: null,
          sampleSize: 0,
          skills: [],
          evolutions: [],
          enhancements: [],
          chainSampleSize: 0,
          chains: []
        }
      }
    )
  } finally {
    await app.close()
  }
})

test('스킬 채택률은 전직의 차트 끝 레벨을 스킬 이름과 함께 주고, 역할이나 날짜와 관계없이 전직 설정을 읽는다', async () => {
  const reads: PatchSkillGrow[] = []
  const { app, origin } = await listen({
    ...unusedReader,
    readJobSkillAdoptionSnapshot: async (job) => adoptionSnapshot(job),
    readSkillAdoptionDateSnapshot: async () => null,
    readSkillLevelCaps: async (grow) => {
      reads.push(grow)

      return [{ skillName: '합성 공격', maxLevel: 43 }]
    }
  })

  try {
    const latest = await getJson(origin, `/stats/skills?${maleCrusaderQuery}&role=dealer`)
    const dated = await getJson(
      origin,
      `/stats/skills?${maleCrusaderQuery}&role=buffer&snapshotDate=2026-12-02`
    )
    const grow = { jobId: malePriestJobId, jobGrowId: crusaderGrowId }

    assert.deepEqual(latest.body.levelCaps, [{ name: '합성 공격', maxLevel: 43 }])
    assert.deepEqual(dated.body.levelCaps, [{ name: '합성 공격', maxLevel: 43 }])
    assert.deepEqual(reads, [grow, grow])
  } finally {
    await app.close()
  }
})

test('스킬 채택률 저장분이 없는 전직은 표본 0인 빈 값과 computedAt null을 준다', async () => {
  const { app, origin } = await listen({
    ...unusedReader,
    readJobSkillAdoptionSnapshot: async () => null
  })
  try {
    assert.deepEqual(
      await getJson(origin, '/stats/skills?jobId=unknown-job&jobGrowId=unknown-grow'),
      {
        status: 200,
        body: {
          computedAt: null,
          topCount: 500,
          levelCaps: [],
          minFame: null,
          sampleSize: 0,
          skills: [],
          evolutions: [],
          enhancements: [],
          chainSampleSize: 0,
          chains: []
        }
      }
    )
  } finally {
    await app.close()
  }
})

test('스킬 채택률 저장분 읽기가 실패하면 500 INTERNAL_SERVER_ERROR를 준다', async () => {
  const { app, origin } = await listen({
    ...unusedReader,
    readJobSkillAdoptionSnapshot: async () => {
      throw new Error('synthetic database failure')
    }
  })
  try {
    const { status, body } = await getJson(
      origin,
      '/stats/skills?jobId=synthetic-job&jobGrowId=synthetic-grow'
    )

    assert.equal(status, 500)
    assert.equal(body.error.code, 'INTERNAL_SERVER_ERROR')
  } finally {
    await app.close()
  }
})

test('스킬 채택률은 빈 값, 중복 query와 빠진 jobId, jobGrowId를 400으로 거절한다', async () => {
  const { app, origin } = await listen(unusedReader)
  try {
    for (const query of [
      'jobId=synthetic-job',
      'jobGrowId=synthetic-grow',
      'jobId=&jobGrowId=synthetic-grow',
      'jobId=synthetic-job&jobGrowId=',
      'jobId=synthetic-job&jobId=other-job&jobGrowId=synthetic-grow',
      'jobId=synthetic-job&jobGrowId=synthetic-grow&jobGrowId=other-grow',
      'jobId=synthetic-job&jobGrowId=synthetic-grow&snapshotDate=',
      'jobId=synthetic-job&jobGrowId=synthetic-grow&snapshotDate=2026-12-2',
      'jobId=synthetic-job&jobGrowId=synthetic-grow&snapshotDate=2026-12-02T00:00:00Z',
      'jobId=synthetic-job&jobGrowId=synthetic-grow&snapshotDate=2026-13-01',
      'jobId=synthetic-job&jobGrowId=synthetic-grow&snapshotDate=2026-12-02&snapshotDate=2026-12-10',
      `jobId=${femalePriestJobId}&jobGrowId=${crusaderGrowId}&role=dealer&snapshotDate=2026-12-02`
    ]) {
      const { status, body } = await getJson(origin, `/stats/skills?${query}`)
      assert.equal(status, 400, query)
      assert.equal(body.error.code, 'INVALID_CHARACTER_QUERY', query)
    }
  } finally {
    await app.close()
  }
})

test('DB 설정이 없는 API는 표본 0인 빈 스킬 채택률과 computedAt null을 준다', async () => {
  const { app, origin } = await listen()
  try {
    assert.deepEqual(
      await getJson(origin, '/stats/skills?jobId=synthetic-job&jobGrowId=synthetic-grow'),
      {
        status: 200,
        body: {
          computedAt: null,
          topCount: 500,
          levelCaps: [],
          minFame: null,
          sampleSize: 0,
          skills: [],
          evolutions: [],
          enhancements: [],
          chainSampleSize: 0,
          chains: []
        }
      }
    )
  } finally {
    await app.close()
  }
})

test('패치 스킬 노출 설정은 요청마다 그 전직의 저장분을 읽어 숨김, 노출 목록을 캐시하지 않게 준다', async () => {
  const reads: PatchSkillGrow[] = []
  let hidden = ['합성 숨김 스킬']
  const { app, origin } = await listen({
    ...unusedReader,
    readPatchSkillVisibility: async (grow) => {
      reads.push(grow)

      return { hidden, shown: ['합성 노출 스킬'] }
    }
  })

  try {
    const url = new URL(`/stats/skills/patch-visibility?${maleCrusaderQuery}`, origin)
    const grow = { jobId: malePriestJobId, jobGrowId: crusaderGrowId }

    const first = await fetch(url)
    hidden = []
    const next = await getJson(origin, url.pathname + url.search)

    assert.equal(first.status, 200)
    assert.equal(first.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await first.json(), { hidden: ['합성 숨김 스킬'], shown: ['합성 노출 스킬'] })
    assert.deepEqual(next, { status: 200, body: { hidden: [], shown: ['합성 노출 스킬'] } })
    assert.deepEqual(reads, [grow, grow])
  } finally {
    await app.close()
  }
})

test('패치 스킬 노출 설정은 빈 값, 중복 query와 빠진 jobId, jobGrowId를 400으로 거절한다', async () => {
  const { app, origin } = await listen(unusedReader)

  try {
    for (const query of [
      `jobGrowId=${crusaderGrowId}`,
      `jobId=${malePriestJobId}`,
      `jobId=&jobGrowId=${crusaderGrowId}`,
      `jobId=${malePriestJobId}&jobGrowId=`,
      `jobId=${malePriestJobId}&jobId=${femalePriestJobId}&jobGrowId=${crusaderGrowId}`,
      `${maleCrusaderQuery}&jobGrowId=${crusaderGrowId}`
    ]) {
      const { status, body } = await getJson(origin, `/stats/skills/patch-visibility?${query}`)
      assert.equal(status, 400, query)
      assert.equal(body.error.code, 'INVALID_CHARACTER_QUERY', query)
    }
  } finally {
    await app.close()
  }
})

test('DB 설정이 없는 API는 빈 패치 스킬 노출 설정을 준다', async () => {
  const { app, origin } = await listen()

  try {
    assert.deepEqual(await getJson(origin, `/stats/skills/patch-visibility?${maleCrusaderQuery}`), {
      status: 200,
      body: { hidden: [], shown: [] }
    })
  } finally {
    await app.close()
  }
})

test('캐릭터 제거로 랭킹 캐시를 비워도 진행 중인 요청은 끝나고 다음 요청은 새 개수를 쓴다', async () => {
  const countFameRanking = countsInTurn(
    async () => 21,
    async () => 20
  )

  const service = new RankingStatsService({
    ...rankedReader,
    countFameRanking,
    readFameRanking: async () => []
  })

  const before = service.fameRanking({}, 1)
  service.invalidateCounts()

  assert.equal((await before).pageCount, 2)
  assert.equal((await service.fameRanking({}, 1)).pageCount, 1)
})

test('조건 검색 선택지 공개 목록은 다음 요청에서 저장된 변경을 다시 읽는다', async (t) => {
  let choices: Awaited<ReturnType<RankingStatsRepository['readShownSearchFilters']>> = [
    { kind: 'equipmentSet', id: 'set-fairy', option: null },
    { kind: 'oathSet', id: '16204', option: null },
    { kind: 'oathOption', id: '16204', option: '용투 : 용제 강림' }
  ]
  const { app, origin } = await listen({
    ...unusedReader,
    readShownSearchFilters: async () => choices
  })
  t.after(() => app.close())
  assert.deepEqual(await getJson(origin, '/rankings/filter-visibility'), {
    status: 200,
    body: { choices }
  })

  choices = [{ kind: 'equipmentSet', id: 'set-fairy', option: null }]

  assert.deepEqual(await getJson(origin, '/rankings/filter-visibility'), {
    status: 200,
    body: { choices }
  })
})

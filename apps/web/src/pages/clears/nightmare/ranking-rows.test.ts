import { describe, expect, it } from 'vitest'
import type { ListScore } from '#entities/character'
import type { GrowRanking, NightmareRanking } from './nightmare-ranking'
import { type GrowTop, growTopsOf, rankingRowsOf, rankingWithTrials, trendOf } from './ranking-rows'

const WEAPON_MASTER = {
  jobId: '41f1cdc2ff58bb5fdc287be0db2a8df3',
  jobGrowId: '37495b941da3b1661bc900e68ef3b2c6'
}
const SOUL_BRINGER = {
  jobId: '41f1cdc2ff58bb5fdc287be0db2a8df3',
  jobGrowId: '618326026de1a1f1cfba5dbd0b8396e7'
}
const ENCHANTRESS = {
  jobId: '3909d0b188e9c95311399f776e331da5',
  jobGrowId: '92da05ec93fb43406e193ffb9a2a629b'
}
const MALE_CRUSADER = {
  jobId: 'f6a4ad30555b99b499c07835f87ce522',
  jobGrowId: '37495b941da3b1661bc900e68ef3b2c6'
}

function growOf(
  ids: Pick<GrowRanking, 'jobId' | 'jobGrowId'>,
  name: string,
  actionPoints: readonly number[],
  scoreOf: (actionPoint: number, index: number) => ListScore = () => null
): GrowRanking {
  const characters = actionPoints.map((actionPoint, index) => ({
    rank: index + 1,
    actionPoint,
    serverId: 'cain' as const,
    characterId: null,
    characterName: `${name}${index + 1}`,
    trials: [3, 3, 3, 0],
    maxFame: null,
    maxScore: scoreOf(actionPoint, index),
    cleared: true
  }))

  return { ...ids, characters }
}

function rankingOf(grows: readonly GrowRanking[]): NightmareRanking {
  return { season: '20261105', collectedAt: '2026-12-02T18:27:53.000Z', grows: [...grows] }
}

describe('rankingRowsOf', () => {
  it('직업을 고르지 않으면 모든 전직을 액션 포인트 순으로 합치고 같은 값은 같은 순위로 둔다', () => {
    const ranking = rankingOf([
      growOf(WEAPON_MASTER, '웨펀', [300, 200]),
      growOf(SOUL_BRINGER, '소울', [300, 100])
    ])

    const rows = rankingRowsOf(ranking, {})

    expect(rows.map(({ characterName, rank }) => [characterName, rank])).toEqual([
      ['웨펀1', 1],
      ['소울1', 1],
      ['웨펀2', 3],
      ['소울2', 4]
    ])
    expect(rows[0]?.growName).toBe('웨펀마스터')
  })

  it('합친 순위는 상위 100명까지만 둔다', () => {
    const actionPoints = Array.from({ length: 300 }, (_, index) => 1_000_000 - index)
    const ranking = rankingOf([
      growOf(WEAPON_MASTER, '웨펀', actionPoints),
      growOf(SOUL_BRINGER, '소울', actionPoints)
    ])

    expect(rankingRowsOf(ranking, {})).toHaveLength(100)
  })

  it('설정한 인원은 전직을 합쳐 정렬한 뒤에만 적용한다', () => {
    const ranking = rankingOf([
      growOf(WEAPON_MASTER, '웨펀', [300, 200, 100]),
      growOf(SOUL_BRINGER, '소울', [400, 150])
    ])

    expect(rankingRowsOf(ranking, {}, 2).map((row) => row.characterName)).toEqual([
      '소울1',
      '웨펀1'
    ])
    expect(rankingRowsOf(ranking, WEAPON_MASTER, 2)).toHaveLength(3)
  })

  it('전직을 고르면 게임 랭킹의 그 전직 순위를 그대로 쓴다', () => {
    const ranking = rankingOf([
      growOf(WEAPON_MASTER, '웨펀', [300, 200]),
      growOf(SOUL_BRINGER, '소울', [400, 100])
    ])

    const rows = rankingRowsOf(ranking, WEAPON_MASTER)

    expect(rows.map(({ characterName, rank }) => [characterName, rank])).toEqual([
      ['웨펀1', 1],
      ['웨펀2', 2]
    ])
  })

  it('남자 크루세이더는 장비 점수가 있으면 딜러, 없으면 버퍼 칩에 두고 게임 순위를 그대로 쓴다', () => {
    const scores = [equipment(1_000_000), buff(4_000_000), null, equipment(900_000)]
    const ranking = rankingOf([
      growOf(MALE_CRUSADER, '크루', [500, 400, 300, 200], (_, index) => scores[index] ?? null)
    ])

    function namesOf(role: 'dealer' | 'buffer'): (string | number)[][] {
      return rankingRowsOf(ranking, { ...MALE_CRUSADER, role }).map(({ characterName, rank }) => [
        characterName,
        rank
      ])
    }

    expect(namesOf('dealer')).toEqual([
      ['크루1', 1],
      ['크루4', 4]
    ])
    expect(namesOf('buffer')).toEqual([
      ['크루2', 2],
      ['크루3', 3]
    ])
  })
})

function equipment(value: number): ListScore {
  return { calculator: 'equipment', value, approximate: null }
}

function buff(value: number): ListScore {
  return { calculator: 'buff', value, approximate: null }
}

function allTrialsMax(
  grow: GrowRanking,
  trialsOf: (index: number) => number[] = () => [3, 3, 3, 3]
): GrowRanking {
  const characters = grow.characters.map((character, index) => ({
    ...character,
    trials: trialsOf(index)
  }))

  return { ...grow, characters }
}

describe('growTopsOf', () => {
  it('전직마다 그 종류의 점수가 있는 가장 높은 순위 캐릭터의 점수와 액션 포인트를 낸다', () => {
    const ranking = rankingOf([
      allTrialsMax(
        growOf(WEAPON_MASTER, '웨펀', [1_300_000, 1_200_000], () => equipment(1_000_000))
      ),
      allTrialsMax(growOf(ENCHANTRESS, '인챈', [1_250_000], () => buff(4_000_000)))
    ])

    expect(growTopsOf(ranking, 'equipment')).toEqual([
      {
        key: `${WEAPON_MASTER.jobId}/${WEAPON_MASTER.jobGrowId}`,
        ...WEAPON_MASTER,
        name: '웨펀마스터',
        actionPoint: 1_300_000,
        score: 1_000_000,
        trials: [3, 3, 3, 3]
      }
    ])
    expect(growTopsOf(ranking, 'buff').map(({ name, score }) => [name, score])).toEqual([
      ['인챈트리스', 4_000_000]
    ])
  })

  it('남자 크루세이더는 장비에서는 가장 높은 딜러, 버프에서는 가장 높은 버퍼를 쓴다', () => {
    const scores = [buff(5_000_000), equipment(1_100_000), equipment(1_000_000)]
    const ranking = rankingOf([
      allTrialsMax(
        growOf(
          MALE_CRUSADER,
          '크루',
          [1_300_000, 1_200_000, 1_100_000],
          (_, index) => scores[index] ?? null
        )
      )
    ])

    expect(growTopsOf(ranking, 'equipment').map(({ actionPoint }) => actionPoint)).toEqual([
      1_200_000
    ])
    expect(growTopsOf(ranking, 'buff').map(({ actionPoint }) => actionPoint)).toEqual([1_300_000])
  })

  it('목록 순서가 아니라 게임 순위가 가장 높은 캐릭터를 쓴다', () => {
    const grow = allTrialsMax(
      growOf(WEAPON_MASTER, '웨펀', [1_200_000, 1_300_000], () => equipment(1_000_000))
    )
    const characters = grow.characters.map((character, index) => ({
      ...character,
      rank: 2 - index
    }))
    const ranking = rankingOf([{ ...grow, characters }])

    expect(growTopsOf(ranking, 'equipment').map(({ actionPoint }) => actionPoint)).toEqual([
      1_300_000
    ])
  })

  it('장비 점수 30만 미만인 캐릭터는 건너뛴다', () => {
    const scores = [equipment(299_999), equipment(900_000)]
    const ranking = rankingOf([
      allTrialsMax(
        growOf(WEAPON_MASTER, '웨펀', [1_300_000, 1_200_000], (_, index) => scores[index] ?? null)
      )
    ])

    expect(growTopsOf(ranking, 'equipment').map(({ score }) => score)).toEqual([900_000])
  })

  it('고른 캐릭터의 시련이 모두 3단계가 아니어도 그 캐릭터를 쓰고 시련을 함께 낸다', () => {
    const ranking = rankingOf([
      allTrialsMax(
        growOf(WEAPON_MASTER, '웨펀', [1_300_000, 1_200_000], () => equipment(1_000_000)),
        (index) => (index === 0 ? [3, 3, 3, 2] : [3, 3, 3, 3])
      )
    ])

    expect(
      growTopsOf(ranking, 'equipment').map(({ actionPoint, trials }) => [actionPoint, trials])
    ).toEqual([[1_300_000, [3, 3, 3, 2]]])
  })
})

function topOf(
  score: number,
  actionPoint: number,
  trials: readonly number[] = [3, 3, 3, 3]
): GrowTop {
  return { key: `${score}`, ...WEAPON_MASTER, name: '웨펀마스터', score, actionPoint, trials }
}

describe('trendOf', () => {
  it('점수와 액션 포인트의 최소제곱 직선을 낸다', () => {
    const trend = trendOf([
      topOf(1_000_000, 1_200_000),
      topOf(1_200_000, 1_300_000),
      topOf(1_400_000, 1_500_000),
      topOf(1_600_000, 1_400_000)
    ])

    expect(trend?.slope).toBeCloseTo(0.4)
    expect(trend?.intercept).toBeCloseTo(830_000)
  })

  it('시련이 모두 3단계가 아닌 1위는 선을 긋는 데 쓰지 않는다', () => {
    const trend = trendOf([
      topOf(1_000_000, 1_200_000),
      topOf(1_200_000, 1_300_000),
      topOf(1_400_000, 1_500_000),
      topOf(1_600_000, 1_400_000),
      topOf(2_000_000, 500_000, [3, 3, 3, 1])
    ])

    expect(trend?.slope).toBeCloseTo(0.4)
    expect(trend?.intercept).toBeCloseTo(830_000)
  })

  it('점이 둘 미만이거나 점수가 모두 같으면 선을 내지 않는다', () => {
    expect(trendOf([topOf(1_000_000, 1_200_000)])).toBeNull()
    expect(trendOf([topOf(1_000_000, 1_200_000), topOf(1_000_000, 1_300_000)])).toBeNull()
  })
})

describe('rankingWithTrials', () => {
  it('고른 시련은 그 단계와 같은 캐릭터만 남기고, 고르지 않은 시련은 단계를 가리지 않는다', () => {
    const trials = [
      [3, 3, 3, 0],
      [3, 3, 3, 3],
      [0, 3, 0, 3]
    ]
    const grow = growOf(WEAPON_MASTER, '웨펀', [300, 200, 100])
    const characters = grow.characters.map((character, index) => ({
      ...character,
      trials: trials[index] ?? []
    }))
    const ranking = rankingOf([{ ...grow, characters }])

    function namesOf(pattern: readonly (number | null)[]): string[] {
      return rankingWithTrials(ranking, pattern).grows.flatMap((one) =>
        one.characters.map(({ characterName }) => characterName)
      )
    }

    expect(namesOf([3, 3, 3, 0])).toEqual(['웨펀1'])
    expect(namesOf([null, 3, null, 3])).toEqual(['웨펀2', '웨펀3'])
    expect(namesOf([null, null, null, null])).toEqual(['웨펀1', '웨펀2', '웨펀3'])
    expect(namesOf([1, null, null, null])).toEqual([])
  })
})

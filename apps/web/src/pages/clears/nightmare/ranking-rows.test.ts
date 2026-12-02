import { describe, expect, it } from 'vitest'
import { type ListScore, RANKING_JOBS } from '#entities/character'
import type { GrowRanking, NightmareRanking } from './nightmare-ranking'
import {
  clearedRanking,
  dealerEfficiencyOf,
  growEfficienciesOf,
  growMediansOf,
  growScoresOf,
  MERGED_RANKING_SIZE,
  rankingRowsOf,
  rankingWithTrials
} from './ranking-rows'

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

    expect(rankingRowsOf(ranking, {})).toHaveLength(MERGED_RANKING_SIZE)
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

  it('남자 크루세이더는 딜러와 버퍼 칩 모두 같은 랭킹을 보인다', () => {
    const ranking = rankingOf([growOf(MALE_CRUSADER, '크루', [500, 400])])
    const roles = RANKING_JOBS.flatMap(({ jobId, grows }) =>
      grows
        .filter(
          ({ jobGrowId }) => jobId === MALE_CRUSADER.jobId && jobGrowId === MALE_CRUSADER.jobGrowId
        )
        .map(({ role }) => role)
    )

    expect(roles).toEqual(['dealer', 'buffer'])
    for (const role of roles) {
      expect(rankingRowsOf(ranking, { ...MALE_CRUSADER, role })).toHaveLength(2)
    }
  })
})

describe('growScoresOf', () => {
  it('전직마다 100명의 분포를 실제 값으로 고르고 1위가 높은 전직부터 둔다', () => {
    const hundred = Array.from({ length: 100 }, (_, index) => (100 - index) * 10)
    const ranking = rankingOf([
      growOf(SOUL_BRINGER, '소울', [50, 40]),
      growOf(WEAPON_MASTER, '웨펀', hundred)
    ])

    const [first, second] = growScoresOf(ranking)

    expect(first?.name).toBe('웨펀마스터')
    expect(first?.stats).toEqual({ p5: 50, p25: 250, median: 500, p75: 750, p95: 950, max: 1000 })
    expect(second?.name).toBe('소울브링어')
  })
})

function equipment(value: number): ListScore {
  return { calculator: 'equipment', value, approximate: null }
}

function buff(value: number): ListScore {
  return { calculator: 'buff', value, approximate: null }
}

describe('growEfficienciesOf', () => {
  const thirty = Array.from({ length: 30 }, () => 1_000_000)

  it('캐릭터마다 장비 점수 1만당 액션 포인트를 내고 중앙값이 높은 전직부터 둔다', () => {
    const ranking = rankingOf([
      growOf(WEAPON_MASTER, '웨펀', thirty, () => equipment(1_000_000)),
      growOf(SOUL_BRINGER, '소울', thirty, () => equipment(500_000))
    ])

    const [first, second] = growEfficienciesOf(ranking)

    expect(first?.name).toBe('소울브링어')
    expect(first?.stats.median).toBe(20_000)
    expect(second?.name).toBe('웨펀마스터')
    expect(second?.stats.median).toBe(10_000)
  })

  it('버프 점수인 캐릭터와 남자 크루세이더는 세지 않는다', () => {
    const ranking = rankingOf([
      growOf(ENCHANTRESS, '인챈', thirty, () => buff(4_000_000)),
      growOf(MALE_CRUSADER, '크루', thirty, () => equipment(1_000_000)),
      growOf(WEAPON_MASTER, '웨펀', thirty, (_, index) =>
        index < 25 ? equipment(1_000_000) : buff(4_000_000)
      )
    ])

    expect(growEfficienciesOf(ranking).map(({ name }) => name)).toEqual(['웨펀마스터'])
  })

  it('장비 점수 30만 미만인 캐릭터는 세지 않는다', () => {
    const ranking = rankingOf([
      growOf(WEAPON_MASTER, '웨펀', thirty, (_, index) =>
        index < 25 ? equipment(1_000_000) : equipment(299_999)
      )
    ])

    const [weaponMaster] = growEfficienciesOf(ranking)

    expect(weaponMaster?.stats.max).toBe(10_000)
  })

  it('장비 점수가 있는 캐릭터가 20명 미만인 전직은 뺀다', () => {
    const ranking = rankingOf([
      growOf(WEAPON_MASTER, '웨펀', thirty, (_, index) =>
        index < 19 ? equipment(1_000_000) : null
      )
    ])

    expect(growEfficienciesOf(ranking)).toEqual([])
  })
})

describe('growMediansOf', () => {
  it('전직마다 딜러의 장비 점수와 액션 포인트 중앙값을 따로 낸다', () => {
    const actionPoints = Array.from({ length: 21 }, (_, index) => 1_000_000 + index * 1_000)
    const ranking = rankingOf([
      growOf(WEAPON_MASTER, '웨펀', actionPoints, (_, index) => equipment(500_000 + index * 2_000)),
      growOf(ENCHANTRESS, '인챈', actionPoints, () => buff(4_000_000))
    ])

    expect(growMediansOf(ranking)).toEqual([
      {
        key: `${WEAPON_MASTER.jobId}/${WEAPON_MASTER.jobGrowId}`,
        ...WEAPON_MASTER,
        name: '웨펀마스터',
        actionPoint: 1_010_000,
        equipmentScore: 520_000,
        efficiency: expect.any(Number)
      }
    ])
  })

  it('1만당 값은 두 중앙값을 나누지 않고 캐릭터마다 낸 값의 중앙값이다', () => {
    const groups = [
      { actionPoint: 1_000_000, score: 2_000_000 },
      { actionPoint: 1_500_000, score: 500_000 },
      { actionPoint: 2_000_000, score: 1_000_000 }
    ].flatMap((group) => Array.from({ length: 7 }, () => group))
    const ranking = rankingOf([
      growOf(
        WEAPON_MASTER,
        '웨펀',
        groups.map(({ actionPoint }) => actionPoint),
        (_, index) => equipment(groups[index]?.score ?? 0)
      )
    ])

    const [weaponMaster] = growMediansOf(ranking)

    expect(weaponMaster?.efficiency).toBe(20_000)
  })
})

describe('dealerEfficiencyOf', () => {
  it('차트에 그린 전직의 딜러 전원을 모아 장비 점수 1당 액션 포인트 중앙값을 낸다', () => {
    const thirty = Array.from({ length: 30 }, () => 1_000_000)
    const ranking = rankingOf([
      growOf(WEAPON_MASTER, '웨펀', thirty, () => equipment(1_000_000)),
      growOf(SOUL_BRINGER, '소울', thirty, () => equipment(500_000)),
      growOf(MALE_CRUSADER, '크루', [...thirty, ...thirty, ...thirty], () => equipment(100_000))
    ])

    expect(dealerEfficiencyOf(ranking)).toBe(1)
  })

  it('딜러가 없으면 기준선을 내지 않는다', () => {
    expect(dealerEfficiencyOf(rankingOf([]))).toBeNull()
  })
})

describe('clearedRanking', () => {
  it('클리어한 캐릭터만 남긴다', () => {
    const clears = [false, true, true]
    const grow = growOf(WEAPON_MASTER, '웨펀', [300, 200, 100])
    const characters = grow.characters.map((character, index) => ({
      ...character,
      cleared: clears[index] ?? false
    }))
    const ranking = rankingOf([{ ...grow, characters }])

    const names = clearedRanking(ranking).grows.flatMap((one) =>
      one.characters.map(({ characterName }) => characterName)
    )

    expect(names).toEqual(['웨펀2', '웨펀3'])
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

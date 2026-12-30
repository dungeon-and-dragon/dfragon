import { describe, expect, it } from 'vitest'
import {
  type SkillStats,
  formatFewSamplesMessage,
  skillAdoptionOf,
  skillLevelStepOf,
  skillStatsSchema
} from './skill-stats'

// 합성 응답이다. 스킬, 갈래 이름은 응답 형태만 맞춘 값이다.
function statsOf(overrides: Partial<SkillStats> = {}): SkillStats {
  return {
    computedAt: '2026-11-06T15:00:00.000Z',
    minFame: 70000,
    sampleSize: 40,
    skills: [
      {
        name: '발도',
        learned: 20,
        levels: [
          [1, 10],
          [13, 9],
          [20, 1]
        ]
      }
    ],
    evolutions: [{ name: '발도', type1: 12, type2: 6 }],
    enhancements: [{ name: '발도', type1: 3, type2: 15 }],
    chainSampleSize: 0,
    chains: [],
    levelCaps: [],
    ...overrides
  }
}

const BALDO = {
  name: '발도',
  level: 13,
  maxLevel: 20,
  evolutionNames: ['명가의 손놀림', '속전속결'],
  hasEnhancement: true
} as const

it('표본 부족 문구에 기본 인원 또는 설정한 인원을 표시한다', () => {
  expect(formatFewSamplesMessage()).toBe('표본이 20명 미만입니다.')
  expect(formatFewSamplesMessage(1000)).toBe('표본이 1,000명 미만입니다.')
})

describe('skillAdoptionOf', () => {
  it('설정한 최소 인원부터 채택률을 표시한다', () => {
    expect(skillAdoptionOf(statsOf(), BALDO, 41)).toBeNull()
    expect(skillAdoptionOf(statsOf(), BALDO, 40)?.adoption).toBe(0.25)
    const small = statsOf({
      sampleSize: 10,
      skills: [{ name: '발도', learned: 5, levels: [[13, 5]] }]
    })
    expect(skillAdoptionOf(small, BALDO, 10)?.adoption).toBe(0.5)
  })

  it('채택률은 가장 높게 찍힌 레벨의 절반 이상을 찍은 캐릭터를, 레벨 분포는 레벨마다 찍은 캐릭터를 표본으로 나누고, 개화와 강화 비율은 그 스킬을 배운 캐릭터로 나눈다', () => {
    expect(skillAdoptionOf(statsOf(), BALDO)).toEqual({
      adoption: 0.25,
      levels: {
        rates: Array.from({ length: 20 }, (_, index) => {
          const level = index + 1
          const rate = { 1: 0.25, 13: 0.225, 20: 0.025 }[level] ?? 0

          return { level, rate }
        }),
        current: { level: 13, rate: 0.225 },
        top: [
          { level: 1, rate: 0.25 },
          { level: 13, rate: 0.225 },
          { level: 20, rate: 0.025 }
        ]
      },
      evolution: { names: ['명가의 손놀림', '속전속결'], rates: [0.6, 0.3] },
      enhancement: [0.15, 0.75],
      sampleSize: 40,
      computedAt: '2026-11-06T15:00:00.000Z'
    })
  })

  it('마스터 레벨보다 높은 표본 레벨과 이 캐릭터 레벨까지 칸을 늘린다', () => {
    const stats = statsOf({
      skills: [
        {
          name: '발도',
          learned: 20,
          levels: [
            [1, 19],
            [22, 1]
          ]
        }
      ]
    })

    expect(skillAdoptionOf(stats, BALDO)?.levels?.rates).toHaveLength(22)
    expect(skillAdoptionOf(stats, { ...BALDO, level: 24 })?.levels).toMatchObject({
      rates: { length: 24, 23: { level: 24, rate: 0 } },
      current: { level: 24, rate: 0 }
    })
  })

  it('이 캐릭터가 배우지 않은 스킬은 강조할 레벨을 두지 않는다', () => {
    expect(skillAdoptionOf(statsOf(), { ...BALDO, level: null })?.levels?.current).toBeNull()
  })

  it('많이 찍은 레벨은 비율 높은 순으로 3개까지 두고, 비율이 같으면 높은 레벨을 앞에 둔다', () => {
    const stats = statsOf({
      skills: [
        {
          name: '발도',
          learned: 20,
          levels: [
            [1, 5],
            [10, 5],
            [13, 6],
            [20, 4]
          ]
        }
      ]
    })

    expect(skillAdoptionOf(stats, BALDO)?.levels?.top).toEqual([
      { level: 13, rate: 0.15 },
      { level: 10, rate: 0.125 },
      { level: 1, rate: 0.125 }
    ])
  })

  it('찍은 레벨이 3개보다 적으면 있는 레벨만 둔다', () => {
    const stats = statsOf({ skills: [{ name: '발도', learned: 20, levels: [[13, 20]] }] })

    expect(skillAdoptionOf(stats, BALDO)?.levels?.top).toEqual([{ level: 13, rate: 0.5 }])
  })

  it('표본이 20명 미만이면 수치를 두지 않는다', () => {
    expect(skillAdoptionOf(statsOf({ sampleSize: 19 }), BALDO)).toBeNull()
    expect(skillAdoptionOf(statsOf({ sampleSize: 20 }), BALDO)?.adoption).toBe(0.5)
  })

  it('가장 높게 찍힌 레벨의 절반보다 낮은 레벨은 내려 세지 않고 채택에서 뺀다', () => {
    const stats = statsOf({
      skills: [
        {
          name: '발도',
          learned: 40,
          levels: [
            [10, 10],
            [11, 10],
            [21, 20]
          ]
        }
      ]
    })

    expect(skillAdoptionOf(stats, BALDO)?.adoption).toBe(0.75)
  })

  it('응답에 없는 스킬은 채택률 0만 두고 레벨, 개화, 강화를 두지 않는다', () => {
    expect(skillAdoptionOf(statsOf(), { ...BALDO, name: '류심 쾌' })).toEqual({
      adoption: 0,
      levels: null,
      evolution: null,
      enhancement: null,
      sampleSize: 40,
      computedAt: '2026-11-06T15:00:00.000Z'
    })
  })

  it('개화, 강화가 없는 스킬은 그 비율을 두지 않고, 아무도 고르지 않은 갈래는 0이다', () => {
    const stats = statsOf({ evolutions: [], enhancements: [] })

    expect(
      skillAdoptionOf(stats, { ...BALDO, evolutionNames: null, hasEnhancement: true })
    ).toMatchObject({ evolution: null, enhancement: [0, 0] })
  })
})

describe('skillLevelStepOf', () => {
  it.each([
    { rate: 0, step: 0 },
    { rate: 0.0004, step: 1 },
    { rate: 0.1, step: 1 },
    { rate: 0.1001, step: 2 },
    { rate: 0.2, step: 2 },
    { rate: 0.2001, step: 3 },
    { rate: 0.5, step: 3 },
    { rate: 0.5001, step: 4 },
    { rate: 1, step: 4 }
  ])('비율 $rate은 $step단계다', ({ rate, step }) => {
    expect(skillLevelStepOf(rate)).toBe(step)
  })
})

describe('skillStatsSchema', () => {
  it('API 응답 형태를 읽는다', () => {
    expect(skillStatsSchema.parse(statsOf())).toEqual(statsOf())
  })

  it('차트 끝 레벨이 없는 응답은 빈 목록으로 읽는다', () => {
    const { levelCaps: _levelCaps, ...body } = statsOf()

    expect(skillStatsSchema.parse(body).levelCaps).toEqual([])
  })

  it.each([
    { name: 'sampleSize가 없음', body: { ...statsOf(), sampleSize: undefined } },
    { name: '기준 시각이 날짜가 아님', body: statsOf({ computedAt: '어제' }) },
    {
      name: '레벨 분포가 [레벨, 인원]이 아님',
      body: {
        ...statsOf(),
        skills: [{ name: '발도', learned: 1, levels: [{ level: 1, count: 1 }] }]
      }
    },
    {
      name: '레벨 분포의 인원 합이 learned와 다름',
      body: statsOf({ skills: [{ name: '발도', learned: 20, levels: [[1, 19]] }] })
    },
    {
      name: '차트 끝 레벨이 양의 정수가 아님',
      body: statsOf({ levelCaps: [{ name: '발도', maxLevel: 0 }] })
    },
    {
      name: '개화 인원이 음수',
      body: statsOf({ evolutions: [{ name: '발도', type1: -1, type2: 0 }] })
    }
  ])('$name이면 거른다', ({ body }) => {
    expect(skillStatsSchema.safeParse(body).success).toBe(false)
  })
})

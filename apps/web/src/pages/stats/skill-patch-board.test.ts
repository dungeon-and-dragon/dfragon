// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { type SkillWindow, skillWindowByPicks } from '#entities/catalog'
import type { SkillStats } from '#entities/ranking'
import {
  emptySkillStats,
  skillPatchAfterFixture,
  skillPatchBeforeFixture
} from './api/skill-patch.fixture'
import { SKILL_STATS_GROW, skillStatsCatalogFixture } from './api/skill-stats.fixture'
import { skillPatchBoardOf } from './skill-patch-board'

const skillWindow: SkillWindow = skillWindowByPicks(
  skillStatsCatalogFixture,
  { jobGrowName: SKILL_STATS_GROW },
  () => null
)!

function ratesOf(before: SkillStats, after: SkillStats) {
  const board = skillPatchBoardOf(before, after, skillWindow)
  if (board.status !== 'rates') {
    throw new Error(`비교 표가 아니라 ${board.status}다`)
  }

  return board
}

describe('스킬 채택률 표', () => {
  it('증감의 절댓값이 큰 순서로, 같으면 패치 후 채택률이 높은 순서로 놓고 스킬 체인 행은 뺀다', () => {
    const { skills } = ratesOf(skillPatchBeforeFixture, skillPatchAfterFixture)
    const names = skills.map(({ name }) => name)

    expect(names.slice(0, 4)).toEqual(['맹룡단공참', '크리티컬 히트', '환영검무', '발도'])
    expect(names.slice(-2)).toEqual(['도약', '차지 크래시'])
    expect(names).not.toContain('스킬 체인')
    expect(skills.slice(0, 4).map(({ before, after, change }) => [before, after, change])).toEqual([
      [75, 0, { points: -75, trend: 'down' }],
      [10, 50, { points: 40, trend: 'up' }],
      [0, 25, { points: 25, trend: 'up' }],
      [90, 75, { points: -15, trend: 'down' }]
    ])
  })

  it('한쪽 날짜에만 있는 스킬은 없는 쪽 레벨을 비우고, 가장 많이 찍은 레벨이 같은 수면 높은 레벨을 고른다', () => {
    const { skills } = ratesOf(skillPatchBeforeFixture, skillPatchAfterFixture)
    const levelsOf = (name: string) => skills.find((row) => row.name === name)?.levels

    expect(levelsOf('맹룡단공참')).toEqual({ before: 20, after: null })
    expect(levelsOf('환영검무')).toEqual({ before: null, after: 20 })
    expect(levelsOf('발도')).toEqual({ before: 20, after: 13 })
  })

  it('증감은 소수 첫째 자리로 보이는 두 채택률의 차다', () => {
    const sample = { ...emptySkillStats, computedAt: '2026-12-09T15:00:00.000Z', sampleSize: 2000 }
    const before: SkillStats = {
      ...sample,
      skills: [{ name: '발도', learned: 1, levels: [[20, 1]] }]
    }
    const after: SkillStats = { ...sample, skills: [{ name: '발도', learned: 0, levels: [] }] }

    const [row] = ratesOf(before, after).skills

    expect([row?.before, row?.after, row?.change]).toEqual([
      0.1,
      0,
      { points: -0.1, trend: 'down' }
    ])
  })
})

describe('스킬 개화, 스킬 강화', () => {
  it('두 날짜의 갈래 비율을 그 날짜의 배운 수로 나눠 스킬 창 순서로 놓고, 한쪽에만 있는 스킬은 없는 쪽을 0으로 본다', () => {
    const { evolutions, enhancements } = ratesOf(skillPatchBeforeFixture, skillPatchAfterFixture)
    const rows = (upgrades: typeof evolutions) =>
      upgrades.map(({ name, rates }) => [
        name,
        ...rates.map(({ before, after, trend }) => `${before}→${after} ${trend}`)
      ])

    expect(rows(evolutions)).toEqual([
      ['발도', '55.6→50 down', '27.8→50 up'],
      ['맹룡단공참', '46.7→0 down', '43.3→0 down'],
      ['환영검무', '0→60 up', '0→40 up']
    ])
    expect(rows(enhancements)).toEqual([
      ['차지 크래시', '33.3→33.3 flat', '53.3→53.3 flat'],
      ['맹룡단공참', '46.7→0 down', '43.3→0 down']
    ])
  })
})

describe('비교하지 않는 상태', () => {
  it('패치 후 날짜의 저장분이 없으면 패치 후 값 없음으로 본다', () => {
    expect(skillPatchBoardOf(skillPatchBeforeFixture, emptySkillStats, skillWindow)).toEqual({
      status: 'no-after'
    })
  })

  it.each([
    ['패치 전', { ...skillPatchBeforeFixture, sampleSize: 19 }, skillPatchAfterFixture],
    ['패치 후', skillPatchBeforeFixture, { ...skillPatchAfterFixture, sampleSize: 19 }]
  ])('%s 표본이 20명 미만이면 수치를 숨긴다', (_, before, after) => {
    expect(skillPatchBoardOf(before, after, skillWindow)).toEqual({ status: 'few-samples' })
  })
})

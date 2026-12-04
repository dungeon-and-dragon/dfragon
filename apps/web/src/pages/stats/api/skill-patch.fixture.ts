import type { SkillStats } from '#entities/ranking'
import { skillStatsFixture } from './skill-stats.fixture'

// 패치 전은 직업 통계의 합성 표본을 그대로 쓰고, 패치 후는 그 표본에서 몇 스킬의 선택을 바꾼 합성 값이다.
export const skillPatchBeforeFixture: SkillStats = skillStatsFixture

export const skillPatchAfterFixture: SkillStats = {
  ...skillStatsFixture,
  computedAt: '2026-12-03T07:30:00.000Z',
  sampleSize: 400,
  skills: [
    { name: '백스텝 강화', learned: 400, levels: [[1, 400]] },
    { name: '크리티컬 히트', learned: 200, levels: [[1, 200]] },
    { name: '도약', learned: 380, levels: [[1, 380]] },
    { name: '류심', learned: 400, levels: [[10, 400]] },
    {
      name: '류심 충',
      learned: 400,
      levels: [
        [1, 150],
        [30, 250]
      ]
    },
    { name: '류심 쾌', learned: 400, levels: [[30, 400]] },
    { name: '류심 승', learned: 400, levels: [[30, 400]] },
    {
      name: '발도',
      learned: 300,
      levels: [
        [13, 200],
        [20, 100]
      ]
    },
    { name: '차지 크래시', learned: 300, levels: [[20, 300]] },
    { name: '환영검무', learned: 100, levels: [[20, 100]] },
    { name: '스킬 체인', learned: 400, levels: [[1, 400]] }
  ],
  evolutions: [
    { name: '발도', type1: 150, type2: 150 },
    { name: '환영검무', type1: 60, type2: 40 }
  ],
  enhancements: [{ name: '차지 크래시', type1: 100, type2: 160 }]
}

export const emptySkillStats: SkillStats = {
  computedAt: null,
  minFame: null,
  sampleSize: 0,
  skills: [],
  evolutions: [],
  enhancements: [],
  chainSampleSize: 0,
  chains: [],
  levelCaps: []
}

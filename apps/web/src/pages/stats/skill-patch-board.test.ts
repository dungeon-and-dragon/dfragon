// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { type SkillWindow, type SkillWindowCatalog, skillWindowByPicks } from '#entities/catalog'
import { RANKING_JOBS } from '#entities/character'
import type { SkillStats } from '#entities/ranking'
import {
  emptySkillStats,
  skillPatchAfterFixture,
  skillPatchBeforeFixture
} from './api/skill-patch.fixture'
import { SKILL_STATS_GROW, skillStatsCatalogFixture } from './api/skill-stats.fixture'
import { type PatchHiddenSkills, patchHiddenSkillsOf, skillPatchBoardOf } from './skill-patch-board'

const skillWindow: SkillWindow = skillWindowByPicks(
  skillStatsCatalogFixture,
  { jobGrowName: SKILL_STATS_GROW },
  () => null
)!

const SWORDMAN = RANKING_JOBS.find((job) => job.name === '귀검사(남)')!
const growIdOf = (name: string) => SWORDMAN.grows.find((grow) => grow.name === name)!.jobGrowId
const SOULBRINGER_GROW_ID = growIdOf('소울브링어')
const WEAPON_MASTER_GROW_ID = growIdOf('웨펀마스터')
const NO_SHARED: ReadonlySet<string> = new Set()
const ONLY_SKILL_CHAIN: PatchHiddenSkills = {
  names: new Set(['스킬 체인']),
  sharedNames: NO_SHARED
}

function ratesOf(before: SkillStats, after: SkillStats, hiddenNames = ONLY_SKILL_CHAIN) {
  const board = skillPatchBoardOf(before, after, skillWindow, hiddenNames)
  if (board.status !== 'rates') {
    throw new Error(`비교 표가 아니라 ${board.status}다`)
  }

  return board
}

describe('스킬 채택률 표', () => {
  it('증감이 큰 순서로, 같으면 습득 레벨이 높은 순서로 놓는다', () => {
    const { skills } = ratesOf(skillPatchBeforeFixture, skillPatchAfterFixture)

    expect(
      skills.map(({ name, change, requiredLevel }) => [name, change.points, requiredLevel])
    ).toEqual([
      ['크리티컬 히트', 40, 1],
      ['환영검무', 25, 35],
      ['발도', 0, 25],
      ['차지 크래시', 0, 25],
      ['류심', 0, 15],
      ['류심 충', 0, 15],
      ['류심 쾌', 0, 15],
      ['류심 승', 0, 15],
      ['백스텝 강화', 0, 1],
      ['도약', 0, 1],
      ['맹룡단공참', -75, 35]
    ])
  })

  it('숨길 이름의 스킬은 표에서만 빼고 스킬 개화 상자에는 남긴다', () => {
    const { skills, evolutions } = ratesOf(skillPatchBeforeFixture, skillPatchAfterFixture, {
      names: new Set(['크리티컬 히트', '발도']),
      sharedNames: NO_SHARED
    })
    const names = skills.map(({ name }) => name)

    expect(names).not.toContain('크리티컬 히트')
    expect(names).not.toContain('발도')
    expect(names).toContain('맹룡단공참')
    expect(evolutions.map(({ name }) => name)).toContain('발도')
  })

  it('공용 스킬은 두 날짜 모두 레벨 1로만 찍었을 때 빼고, 한쪽이라도 레벨을 올렸으면 남긴다', () => {
    const { skills } = ratesOf(skillPatchBeforeFixture, skillPatchAfterFixture, {
      names: new Set(),
      sharedNames: new Set(['도약', '발도', '환영검무'])
    })
    const names = skills.map(({ name }) => name)

    expect(names).not.toContain('도약')
    expect(names).toContain('발도')
    expect(names).toContain('환영검무')
  })

  it('공용 스킬을 한 날짜에 레벨 1로 찍고 다른 날짜에 올렸으면 남기고, 한쪽에만 레벨 1로 있으면 뺀다', () => {
    const sample = { ...emptySkillStats, computedAt: '2026-12-03T07:30:00.000Z', sampleSize: 100 }
    const before: SkillStats = {
      ...sample,
      skills: [{ name: '귀참', learned: 100, levels: [[1, 100]] }]
    }
    const after: SkillStats = {
      ...sample,
      skills: [
        { name: '귀참', learned: 100, levels: [[20, 100]] },
        { name: '열파참', learned: 100, levels: [[1, 100]] }
      ]
    }
    const { skills } = ratesOf(before, after, {
      names: new Set(),
      sharedNames: new Set(['귀참', '열파참'])
    })

    expect(skills.map(({ name }) => name)).toEqual(['귀참'])
  })

  it('스킬 창에 있는 스킬은 습득 레벨을 두고, 스킬 창에 없는 스킬은 비운다', () => {
    const sample = { ...emptySkillStats, computedAt: '2026-12-03T07:30:00.000Z', sampleSize: 100 }
    const stats: SkillStats = {
      ...sample,
      skills: [
        { name: '발도', learned: 100, levels: [[20, 100]] },
        { name: '컨버전', learned: 50, levels: [[1, 50]] }
      ]
    }
    const { skills } = ratesOf(stats, stats)

    expect(skills.map(({ name, requiredLevel }) => [name, requiredLevel])).toEqual([
      ['발도', 25],
      ['컨버전', null]
    ])
  })

  it('습득 레벨 50, 85인 스킬은 표에서 빼고 100인 스킬은 남긴다', () => {
    const { job } = skillStatsCatalogFixture
    const catalog: SkillWindowCatalog = {
      ...skillStatsCatalogFixture,
      job: {
        ...job,
        skills: {
          ...job.skills,
          1: { ...job.skills[1]!, requiredLevel: 50 },
          2: { ...job.skills[2]!, requiredLevel: 85 },
          3: { ...job.skills[3]!, requiredLevel: 100 }
        }
      }
    }
    const awakeningWindow = skillWindowByPicks(
      catalog,
      { jobGrowName: SKILL_STATS_GROW },
      () => null
    )!
    const sample = { ...emptySkillStats, computedAt: '2026-12-03T07:30:00.000Z', sampleSize: 100 }
    const stats: SkillStats = {
      ...sample,
      skills: [
        { name: '발도', learned: 100, levels: [[20, 100]] },
        { name: '맹룡단공참', learned: 100, levels: [[20, 100]] },
        { name: '환영검무', learned: 100, levels: [[20, 100]] }
      ]
    }
    const board = skillPatchBoardOf(stats, stats, awakeningWindow, ONLY_SKILL_CHAIN)

    expect(board.status === 'rates' && board.skills.map(({ name }) => name)).toEqual(['환영검무'])
  })

  it('공용 스킬은 채택한 캐릭터가 올린 레벨이 있어도 배운 캐릭터가 두 날짜 모두 1레벨을 가장 많이 찍었으면 뺀다', () => {
    const sample = { ...emptySkillStats, computedAt: '2026-12-03T07:30:00.000Z', sampleSize: 100 }
    const stats: SkillStats = {
      ...sample,
      skills: [
        {
          name: '열파참',
          learned: 100,
          levels: [
            [1, 90],
            [20, 10]
          ]
        }
      ]
    }

    const { skills } = ratesOf(stats, stats, { names: new Set(), sharedNames: new Set(['열파참']) })

    expect(skills).toEqual([])
  })

  it('패치 후 채택률이 같으면 패치 전 채택률이 낮은 스킬을 앞에 놓는다', () => {
    const sample = { ...emptySkillStats, computedAt: '2026-12-09T15:00:00.000Z', sampleSize: 100 }
    const before: SkillStats = {
      ...sample,
      skills: [
        { name: '발도', learned: 90, levels: [[20, 90]] },
        { name: '차지 크래시', learned: 60, levels: [[20, 60]] }
      ]
    }
    const after: SkillStats = {
      ...sample,
      skills: [
        { name: '발도', learned: 70, levels: [[20, 70]] },
        { name: '차지 크래시', learned: 70, levels: [[20, 70]] }
      ]
    }

    expect(ratesOf(before, after).skills.map(({ name }) => name)).toEqual(['차지 크래시', '발도'])
  })

  it('채택률은 날짜마다 가장 높게 찍힌 레벨의 절반 이상을 찍은 캐릭터만 센다', () => {
    const sample = { ...emptySkillStats, computedAt: '2026-12-09T15:00:00.000Z', sampleSize: 200 }
    const before: SkillStats = {
      ...sample,
      skills: [
        {
          name: '발도',
          learned: 200,
          levels: [
            [1, 100],
            [9, 20],
            [20, 80]
          ]
        }
      ]
    }
    const after: SkillStats = {
      ...sample,
      skills: [
        {
          name: '발도',
          learned: 200,
          levels: [
            [5, 50],
            [10, 150]
          ]
        }
      ]
    }

    const [row] = ratesOf(before, after).skills

    expect([row?.before, row?.after]).toEqual([40, 100])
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

describe('표에서 숨길 스킬', () => {
  it('귀검사(남)는 스킬 체인, 패시브, 자버프, 공격력이 없는 액티브와 습득 레벨, 최대 레벨이 모두 50 미만인 액티브를 숨기고 나머지 공격 스킬은 남긴다', () => {
    const hidden = patchHiddenSkillsOf(SWORDMAN.jobId, WEAPON_MASTER_GROW_ID)

    expect(
      [
        '스킬 체인',
        '크리티컬 히트',
        '폭주',
        '갈증',
        '도약',
        '백스텝',
        '오토 가드',
        '이면 뒤집기'
      ].filter((name) => !hidden.has(name))
    ).toEqual([])
    expect(
      ['발도', '맹룡단공참', '귀참', '열파참', '단공참', '류심 충'].filter((name) =>
        hidden.has(name)
      )
    ).toEqual([])
  })

  it('귀검사(남) 소울브링어는 고어 크로스도 숨기고, 다른 전직이나 같은 전직 id의 다른 직업은 남긴다', () => {
    expect(patchHiddenSkillsOf(SWORDMAN.jobId, SOULBRINGER_GROW_ID)).toContain('고어 크로스')
    expect(patchHiddenSkillsOf(SWORDMAN.jobId, WEAPON_MASTER_GROW_ID)).not.toContain('고어 크로스')
    expect(patchHiddenSkillsOf('other-job', SOULBRINGER_GROW_ID)).not.toContain('고어 크로스')
  })

  it('다크나이트는 광검 사용 가능도 숨긴다', () => {
    const darkKnight = RANKING_JOBS.find((job) => job.name === '다크나이트')!

    expect(patchHiddenSkillsOf(darkKnight.jobId, darkKnight.grows[0]!.jobGrowId)).toContain(
      '광검 사용 가능'
    )
  })

  it('브레이커는 와이드 클리브, 앵커 킥 같은 소유자가 고른 스킬도 숨긴다', () => {
    const knight = RANKING_JOBS.find((job) => job.name === '제국기사')!
    const hidden = patchHiddenSkillsOf(knight.jobId, knight.grows[0]!.jobGrowId)

    expect(
      [
        '와이드 클리브',
        '앵커 킥',
        '캐넌 킥',
        '포인트 쓰러스트',
        '퀵 바이섹션',
        '러프 보딩',
        '선체 파괴'
      ].filter((name) => !hidden.has(name))
    ).toEqual([])
  })

  it('크리에이터는 Neople이 패시브로 주는 게이지 공격 스킬을 남기고 패시브는 숨긴다', () => {
    const creator = RANKING_JOBS.find((job) => job.name === '크리에이터')!
    const hidden = patchHiddenSkillsOf(creator.jobId, creator.grows[0]!.jobGrowId)

    expect(
      ['운석 낙하', '파이어월', '아이스 스톤', '윈드 프레스'].filter((name) => hidden.has(name))
    ).toEqual([])
    expect(hidden).toContain('기본기 숙련')
  })

  it('메카닉, 넨마스터, 스트리트파이터, 소드마스터는 소유자가 고른 스킬을 그 직업의 그 전직에서만 숨긴다', () => {
    const hiddenOf = (jobName: string, growName: string) => {
      const job = RANKING_JOBS.find(({ name }) => name === jobName)!
      const grow = job.grows.find(({ name }) => name === growName)!

      return patchHiddenSkillsOf(job.jobId, grow.jobGrowId)
    }

    expect(hiddenOf('거너(남)', '메카닉')).toContain('가죽 갑옷 마스터리')
    expect(hiddenOf('격투가(여)', '넨마스터')).toContain('경갑 마스터리')
    expect(hiddenOf('격투가(남)', '스트리트파이터')).toContain('자동 장전')
    expect(hiddenOf('귀검사(여)', '소드마스터')).toContain('속성변환')
    expect(hiddenOf('거너(여)', '메카닉').has('가죽 갑옷 마스터리')).toBe(false)
    expect(hiddenOf('격투가(남)', '넨마스터').has('경갑 마스터리')).toBe(false)
  })

  it('같은 이름의 전직도 직업마다 소유자가 고른 스킬만 숨긴다', () => {
    const hiddenOf = (jobName: string, growName: string) => {
      const job = RANKING_JOBS.find(({ name }) => name === jobName)!
      const grow = job.grows.find(({ name }) => name === growName)!

      return patchHiddenSkillsOf(job.jobId, grow.jobGrowId)
    }
    const femaleInfighter = hiddenOf('프리스트(여)', '인파이터')
    const maleInfighter = hiddenOf('프리스트(남)', '인파이터')

    expect(
      ['더킹 스텝', '스크류 스트레이트', '그랩 블로우'].filter((name) => !femaleInfighter.has(name))
    ).toEqual([])
    expect(maleInfighter.has('그랩 블로우')).toBe(false)
    expect(['더킹 어퍼', '디바인 크러시'].filter((name) => !maleInfighter.has(name))).toEqual([])
    expect(femaleInfighter.has('더킹 어퍼')).toBe(false)
    expect(hiddenOf('아처', '키메라')).toContain('씨')
    expect(hiddenOf('마법사(남)', '빙결사')).toContain('설화연창')
  })

  it('목록에 없는 직업은 스킬 체인만 숨긴다', () => {
    expect(patchHiddenSkillsOf('unknown-job', 'unknown-grow')).toEqual(new Set(['스킬 체인']))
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

  it('스킬 창의 습득 레벨을 스킬마다 둔다', () => {
    const { evolutions, enhancements } = ratesOf(skillPatchBeforeFixture, skillPatchAfterFixture)
    const levels = (upgrades: typeof evolutions) =>
      upgrades.map(({ name, requiredLevel }) => [name, requiredLevel])

    expect(levels(evolutions)).toEqual([
      ['발도', 25],
      ['맹룡단공참', 35],
      ['환영검무', 35]
    ])
    expect(levels(enhancements)).toEqual([
      ['차지 크래시', 25],
      ['맹룡단공참', 35]
    ])
  })
})

describe('비교하지 않는 상태', () => {
  it('패치 후 날짜의 저장분이 없으면 패치 후 값 없음으로 본다', () => {
    expect(
      skillPatchBoardOf(skillPatchBeforeFixture, emptySkillStats, skillWindow, ONLY_SKILL_CHAIN)
    ).toEqual({
      status: 'no-after'
    })
  })

  it.each([
    ['패치 전', { ...skillPatchBeforeFixture, sampleSize: 19 }, skillPatchAfterFixture],
    ['패치 후', skillPatchBeforeFixture, { ...skillPatchAfterFixture, sampleSize: 19 }]
  ])('%s 표본이 20명 미만이면 수치를 숨긴다', (_, before, after) => {
    expect(skillPatchBoardOf(before, after, skillWindow, ONLY_SKILL_CHAIN)).toEqual({
      status: 'few-samples'
    })
  })
})

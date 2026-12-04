// @vitest-environment jsdom
import { NO_PATCH_SKILL_VISIBILITY, patchHiddenSkillsOf } from '@dfragon/lib/patch-skills'
import { describe, expect, it } from 'vitest'
import { type SkillWindow, type SkillWindowCatalog, skillWindowByPicks } from '#entities/catalog'
import { RANKING_JOBS } from '#entities/character'
import type { SkillStats } from '#entities/ranking'
import { pointChangeOf } from '#shared/lib/point-change'
import {
  emptySkillStats,
  skillPatchAfterFixture,
  skillPatchBeforeFixture
} from './api/skill-patch.fixture'
import { SKILL_STATS_GROW, skillStatsCatalogFixture } from './api/skill-stats.fixture'
import {
  nextSkillPatchSort,
  type SkillPatchRow,
  skillPatchBoardOf,
  sortSkillPatchRows
} from './skill-patch-board'

const skillWindow: SkillWindow = skillWindowByPicks(
  skillStatsCatalogFixture,
  { jobGrowName: SKILL_STATS_GROW },
  () => null
)!

const jobIdOf = (name: string) => RANKING_JOBS.find((job) => job.name === name)!.jobId
const ONLY_SKILL_CHAIN: ReadonlySet<string> = new Set(['스킬 체인'])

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
    const { skills, evolutions } = ratesOf(
      skillPatchBeforeFixture,
      skillPatchAfterFixture,
      new Set(['크리티컬 히트', '발도'])
    )
    const names = skills.map(({ name }) => name)

    expect(names).not.toContain('크리티컬 히트')
    expect(names).not.toContain('발도')
    expect(names).toContain('맹룡단공참')
    expect(evolutions.map(({ name }) => name)).toContain('발도')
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

  it('습득 레벨 50, 85, 100인 스킬도 표에 남긴다', () => {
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

    expect(board.status === 'rates' && board.skills.map(({ name }) => name).toSorted()).toEqual([
      '맹룡단공참',
      '발도',
      '환영검무'
    ])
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
  it('귀검사(남)는 스킬 체인, 패시브, 버프와 공격력이 없는 액티브를 숨기고 공격 스킬은 모두 남긴다', () => {
    const hidden = patchHiddenSkillsOf(jobIdOf('귀검사(남)'), NO_PATCH_SKILL_VISIBILITY)

    expect(
      ['스킬 체인', '크리티컬 히트', '폭주', '갈증', '도약', '백스텝'].filter(
        (name) => !hidden.has(name)
      )
    ).toEqual([])
    expect(
      [
        '발도',
        '맹룡단공참',
        '귀참',
        '열파참',
        '단공참',
        '류심 충',
        '오토 가드',
        '이면 뒤집기',
        '고어 크로스'
      ].filter((name) => hidden.has(name))
    ).toEqual([])
  })

  it('와이드 클리브, 씨, 속성변환 같은 공격 스킬은 숨기지 않는다', () => {
    expect(
      patchHiddenSkillsOf(jobIdOf('제국기사'), NO_PATCH_SKILL_VISIBILITY).has('와이드 클리브')
    ).toBe(false)
    expect(patchHiddenSkillsOf(jobIdOf('아처'), NO_PATCH_SKILL_VISIBILITY).has('씨')).toBe(false)
    expect(
      patchHiddenSkillsOf(jobIdOf('귀검사(여)'), NO_PATCH_SKILL_VISIBILITY).has('속성변환')
    ).toBe(false)
  })

  it('Neople 스킬 상세에 없는 패시브도 그 직업에서 숨긴다', () => {
    expect(patchHiddenSkillsOf(jobIdOf('다크나이트'), NO_PATCH_SKILL_VISIBILITY)).toContain(
      '광검 사용 가능'
    )
    expect(patchHiddenSkillsOf(jobIdOf('거너(남)'), NO_PATCH_SKILL_VISIBILITY)).toContain(
      '가죽 갑옷 마스터리'
    )
    expect(patchHiddenSkillsOf(jobIdOf('격투가(여)'), NO_PATCH_SKILL_VISIBILITY)).toContain(
      '경갑 마스터리'
    )
    expect(patchHiddenSkillsOf(jobIdOf('격투가(남)'), NO_PATCH_SKILL_VISIBILITY)).toContain(
      '자동 장전'
    )
    expect(patchHiddenSkillsOf(jobIdOf('크리에이터'), NO_PATCH_SKILL_VISIBILITY)).toContain(
      '빗자루 다루기'
    )
    expect(
      patchHiddenSkillsOf(jobIdOf('거너(여)'), NO_PATCH_SKILL_VISIBILITY).has('가죽 갑옷 마스터리')
    ).toBe(false)
  })

  it('크리에이터는 Neople이 패시브로 주는 게이지 공격 스킬을 남기고 패시브는 숨긴다', () => {
    const hidden = patchHiddenSkillsOf(jobIdOf('크리에이터'), NO_PATCH_SKILL_VISIBILITY)

    expect(
      ['운석 낙하', '파이어월', '아이스 스톤', '윈드 프레스'].filter((name) => hidden.has(name))
    ).toEqual([])
    expect(hidden).toContain('기본기 숙련')
  })

  it('운영 화면에서 고른 노출이 기본 숨김보다 앞서고 스킬 체인은 늘 숨긴다', () => {
    const hidden = patchHiddenSkillsOf(jobIdOf('귀검사(남)'), {
      hidden: ['발도'],
      shown: ['도약', '스킬 체인']
    })

    expect(hidden.has('발도')).toBe(true)
    expect(hidden.has('도약')).toBe(false)
    expect(hidden.has('백스텝')).toBe(true)
    expect(hidden.has('스킬 체인')).toBe(true)
  })

  it('목록에 없는 직업은 스킬 체인만 숨긴다', () => {
    expect(patchHiddenSkillsOf('unknown-job', NO_PATCH_SKILL_VISIBILITY)).toEqual(
      new Set(['스킬 체인'])
    )
  })
})

function row(
  name: string,
  requiredLevel: number | null,
  before: number,
  after: number
): SkillPatchRow {
  return { name, icon: null, requiredLevel, before, after, change: pointChangeOf(after - before) }
}

describe('스킬 채택률 표 정렬', () => {
  const rows = [
    row('발도', 25, 50, 60),
    row('컨버전', null, 10, 90),
    row('환영검무', 35, 30, 20),
    row('맹룡단공참', 35, 70, 70)
  ]
  const namesOf = (sorted: readonly SkillPatchRow[]) => sorted.map(({ name }) => name)

  it('같은 열을 누를 때마다 내림차순, 오름차순, 정렬 없음으로 바뀌고 다른 열을 누르면 내림차순부터 시작한다', () => {
    const descending = nextSkillPatchSort(null, 'after')
    const ascending = nextSkillPatchSort(descending, 'after')

    expect(descending).toEqual({ key: 'after', direction: 'descending' })
    expect(ascending).toEqual({ key: 'after', direction: 'ascending' })
    expect(nextSkillPatchSort(ascending, 'after')).toBeNull()
    expect(nextSkillPatchSort(ascending, 'change')).toEqual({
      key: 'change',
      direction: 'descending'
    })
  })

  it('정렬이 없으면 기본 순서를 그대로 둔다', () => {
    expect(namesOf(sortSkillPatchRows(rows, null))).toEqual(namesOf(rows))
  })

  it('패치 전, 패치 후, 증감 값으로 정렬한다', () => {
    expect(namesOf(sortSkillPatchRows(rows, { key: 'before', direction: 'descending' }))).toEqual([
      '맹룡단공참',
      '발도',
      '환영검무',
      '컨버전'
    ])
    expect(namesOf(sortSkillPatchRows(rows, { key: 'after', direction: 'ascending' }))).toEqual([
      '환영검무',
      '발도',
      '맹룡단공참',
      '컨버전'
    ])
    expect(namesOf(sortSkillPatchRows(rows, { key: 'change', direction: 'descending' }))).toEqual([
      '컨버전',
      '발도',
      '맹룡단공참',
      '환영검무'
    ])
  })

  it('습득 레벨로 정렬하면 습득 레벨이 없는 스킬은 방향과 관계없이 맨 뒤에 둔다', () => {
    expect(
      namesOf(sortSkillPatchRows(rows, { key: 'requiredLevel', direction: 'descending' }))
    ).toEqual(['환영검무', '맹룡단공참', '발도', '컨버전'])
    expect(
      namesOf(sortSkillPatchRows(rows, { key: 'requiredLevel', direction: 'ascending' }))
    ).toEqual(['발도', '환영검무', '맹룡단공참', '컨버전'])
  })
})

describe('스킬 개화, 스킬 강화', () => {
  it('두 날짜의 갈래 비율을 그 날짜의 배운 수로 나눠 스킬 창 순서로 놓고, 한쪽에만 있는 스킬은 없는 쪽을 0으로 본다', () => {
    const { evolutions, enhancements } = ratesOf(skillPatchBeforeFixture, skillPatchAfterFixture)
    const rows = (upgrades: typeof evolutions) =>
      upgrades.map(({ name, rates }) => [
        name,
        ...rates.map(
          ({ before, after, change }) => `${before}→${after} ${change.trend} ${change.points}`
        )
      ])

    expect(rows(evolutions)).toEqual([
      ['발도', '55.6→50 down -5.6', '27.8→50 up 22.2'],
      ['맹룡단공참', '46.7→0 down -46.7', '43.3→0 down -43.3'],
      ['환영검무', '0→60 up 60', '0→40 up 40']
    ])
    expect(rows(enhancements)).toEqual([
      ['차지 크래시', '33.3→33.3 flat 0', '53.3→53.3 flat 0'],
      ['맹룡단공참', '46.7→0 down -46.7', '43.3→0 down -43.3']
    ])
  })

  it('스킬 개화에는 스킬 창의 갈래 이름을, 스킬 강화에는 데미지 증가와 쿨타임 감소를 갈래 이름으로 둔다', () => {
    const { evolutions, enhancements } = ratesOf(skillPatchBeforeFixture, skillPatchAfterFixture)
    const names = (upgrades: typeof evolutions) =>
      upgrades.map(({ name, branchNames }) => [name, branchNames])

    expect(names(evolutions)).toEqual([
      ['발도', ['명가의 손놀림', '속전속결']],
      ['맹룡단공참', ['맹룡선풍참', '파죽지세']],
      ['환영검무', ['그림자 유희', '무형검무']]
    ])
    expect(names(enhancements)).toEqual([
      ['차지 크래시', ['데미지 증가', '쿨타임 감소']],
      ['맹룡단공참', ['데미지 증가', '쿨타임 감소']]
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

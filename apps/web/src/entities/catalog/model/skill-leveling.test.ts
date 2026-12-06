import { describe, expect, it } from 'vitest'
import {
  originalSkillLevelsOf,
  type SkillLevelingRules,
  type SkillLevels,
  skillLevelChangesAfter,
  skillLevelingOf,
  skillLevelingRulesOf
} from './skill-leveling'
import {
  type SkillStyle,
  type SkillWindowCatalog,
  skillWindowIndexSchema,
  skillWindowJobSchema,
  skillWindowOf
} from './skill-window'

const MARKS = {
  evolution: ['marks/evolution-1.png', 'marks/evolution-2.png'],
  enhancement: ['marks/enhancement-1.png', 'marks/enhancement-2.png']
}

function skillJson(name: string, extra: Record<string, unknown> = {}) {
  return {
    name,
    kind: 'active',
    requiredLevel: 1,
    maxLevel: 70,
    icon: { x: 0, y: 0 },
    stage: false,
    ...extra
  }
}

function slot(skillId: number, col: number) {
  return { skillId, col, row: 0, nextSkills: [] }
}

const BACKSTEP = 10
const UPPER = 11
const DRAW_SWORD = 12
const BASICS = 13
const FREE = 14

// 스킬 창 데이터 묶음의 새 칸(totalSp, levelCaps, prerequisites)을 넣은 합성 데이터다.
const INDEX_JSON = {
  version: 'synthetic',
  marks: MARKS,
  jobs: [{ jobId: 'swordman', jobName: '귀검사(남)', file: 'jobs/swordman.json' }],
  totalSp: 120
}

const JOB_JSON = {
  jobId: 'swordman',
  jobName: '귀검사(남)',
  sprite: 'sprites/swordman.png',
  advancements: [
    { growtype: 0, name: '귀검사', awakeningNames: [], slots: [slot(BACKSTEP, 0)] },
    {
      growtype: 1,
      name: '웨펀마스터',
      awakeningNames: ['검성', '검신', '眞 웨펀마스터'],
      slots: [
        slot(BACKSTEP, 0),
        slot(UPPER, 1),
        slot(DRAW_SWORD, 2),
        slot(BASICS, 3),
        slot(FREE, 4)
      ],
      baseLevels: { [BACKSTEP]: 1, [BASICS]: 1 },
      levelCaps: { [BACKSTEP]: 2, [UPPER]: 5, [DRAW_SWORD]: 5, [BASICS]: 1, [FREE]: 2 }
    }
  ],
  skills: {
    [BACKSTEP]: skillJson('백스텝', { sp: [5] }),
    [UPPER]: skillJson('어퍼 슬래시', { sp: [10] }),
    [DRAW_SWORD]: skillJson('발도', {
      sp: [20],
      prerequisites: [{ skillId: UPPER, level: 2 }]
    }),
    [BASICS]: skillJson('기본기 숙련', { kind: 'passive', fixedLevel: true }),
    [FREE]: skillJson('합성 무료 스킬', { kind: 'passive' })
  }
}

function catalogOf(indexJson: unknown, jobJson: unknown): SkillWindowCatalog {
  const { marks, totalSp } = skillWindowIndexSchema.parse(indexJson)
  const job = skillWindowJobSchema.parse(jobJson)

  return { marks, job, totalSp }
}

const WEAPON_MASTER = { jobGrowName: '眞 웨펀마스터' }

function rulesOf(): SkillLevelingRules {
  const rules = skillLevelingRulesOf(catalogOf(INDEX_JSON, JOB_JSON), WEAPON_MASTER)

  if (rules === null) {
    throw new Error('새 칸이 있는 묶음은 찍기 규칙을 만들어야 한다')
  }

  return rules
}

function levels(entries: Readonly<Record<number, number>>): SkillLevels {
  return new Map(Object.entries(entries).map(([skillId, level]) => [Number(skillId), level]))
}

// 백스텝 1(기본 레벨), 어퍼 슬래시 3(30 SP), 발도 1(20 SP), 기본기 숙련 1(고정)이라 남은 SP는 120 - 50 = 70이다.
const ORIGINAL = levels({ [BACKSTEP]: 1, [UPPER]: 3, [DRAW_SWORD]: 1, [BASICS]: 1, [FREE]: 0 })
const NO_CHANGES: SkillLevels = new Map()

describe('스킬 찍기 규칙의 남은 SP', () => {
  it('원래 레벨 그대로면 총 SP에서 기본 레벨 위로 찍은 비용을 빼고, 한 레벨 올리면 그 레벨 비용만큼 준다', () => {
    const rules = rulesOf()
    const raised = skillLevelChangesAfter(rules, ORIGINAL, NO_CHANGES, UPPER, 'raise')

    expect(skillLevelingOf(rules, ORIGINAL, NO_CHANGES).remainingSp).toBe(70)
    expect(skillLevelingOf(rules, ORIGINAL, raised)).toMatchObject({
      totalSp: 120,
      remainingSp: 60
    })
    expect(skillLevelingOf(rules, ORIGINAL, raised).skills.get(UPPER)).toMatchObject({
      level: 4,
      originalLevel: 3
    })
  })

  it('캐릭터 스킬 응답에 없는 스킬은 기본 레벨로 두고 이름으로 잇는다', () => {
    const style: SkillStyle = {
      active: [{ skillId: 'api-upper', name: '어퍼 슬래시', level: 3, requiredLevel: 1 }],
      passive: [],
      evolution: [],
      enhancement: [],
      chain: null
    }

    const rules = rulesOf()

    expect(originalSkillLevelsOf(rules, style)).toEqual(
      levels({ [BACKSTEP]: 1, [UPPER]: 3, [DRAW_SWORD]: 0, [BASICS]: 1, [FREE]: 0 })
    )
  })
})

describe('스킬 올리기', () => {
  it('습득 상한에 닿은 스킬과 남은 SP가 모자란 스킬은 서로 다른 이유로 막는다', () => {
    const rules = rulesOf()
    const changes = levels({ [BACKSTEP]: 2, [DRAW_SWORD]: 4 })
    const leveling = skillLevelingOf(rules, ORIGINAL, changes)

    expect(leveling.remainingSp).toBe(5)
    expect(leveling.skills.get(BACKSTEP)?.raiseBlock).toBe('levelCap')
    expect(leveling.skills.get(DRAW_SWORD)?.raiseBlock).toBe('notEnoughSp')
    expect(skillLevelChangesAfter(rules, ORIGINAL, changes, DRAW_SWORD, 'raise')).toEqual(changes)
  })

  it('선행 스킬을 요구 레벨보다 낮게 배운 스킬은 올리지 못한다', () => {
    const original = levels({ [UPPER]: 1, [DRAW_SWORD]: 0 })
    const rules = rulesOf()

    expect(skillLevelingOf(rules, original, NO_CHANGES).skills.get(DRAW_SWORD)?.raiseBlock).toBe(
      'prerequisite'
    )

    const upperRaised = skillLevelChangesAfter(rules, original, NO_CHANGES, UPPER, 'raise')

    expect(skillLevelingOf(rules, original, upperRaised).skills.get(DRAW_SWORD)?.raiseBlock).toBe(
      null
    )
  })

  it('SP가 들지 않는 스킬은 남은 SP가 0이어도 상한까지 올린다', () => {
    const rules = rulesOf()
    const spent = levels({ [UPPER]: 4, [DRAW_SWORD]: 4 })

    expect(skillLevelingOf(rules, ORIGINAL, spent).remainingSp).toBe(0)
    expect(skillLevelChangesAfter(rules, ORIGINAL, spent, FREE, 'raiseToMax').get(FREE)).toBe(2)
  })

  it('최대로 올리기는 상한보다 먼저 남은 SP가 모자라면 살 수 있는 데까지만 올린다', () => {
    const changes = skillLevelChangesAfter(
      rulesOf(),
      ORIGINAL,
      NO_CHANGES,
      DRAW_SWORD,
      'raiseToMax'
    )
    const leveling = skillLevelingOf(rulesOf(), ORIGINAL, changes)

    expect(leveling.skills.get(DRAW_SWORD)).toMatchObject({ level: 4, levelCap: 5 })
    expect(leveling.remainingSp).toBe(10)
  })

  it('최대로 올리기는 SP가 넉넉하면 습득 상한에서 멈춘다', () => {
    const changes = skillLevelChangesAfter(rulesOf(), ORIGINAL, NO_CHANGES, UPPER, 'raiseToMax')

    expect(changes.get(UPPER)).toBe(5)
  })
})

describe('스킬 내리기', () => {
  it('기본 레벨인 스킬과 고정 레벨 스킬은 내리지 못하고, 고정 레벨 스킬은 올리지도 못한다', () => {
    const rules = rulesOf()
    const leveling = skillLevelingOf(rules, ORIGINAL, NO_CHANGES)

    expect(leveling.skills.get(BACKSTEP)?.lowerBlock).toBe('baseLevel')
    expect(leveling.skills.get(BASICS)).toMatchObject({
      raiseBlock: 'fixedLevel',
      lowerBlock: 'fixedLevel'
    })
    expect(skillLevelChangesAfter(rules, ORIGINAL, NO_CHANGES, BACKSTEP, 'lowerToMin')).toEqual(
      NO_CHANGES
    )
  })

  it('주소에 고정 레벨 스킬의 바꾼 레벨이 있어도 원래 레벨로 계산한다', () => {
    const leveling = skillLevelingOf(rulesOf(), ORIGINAL, levels({ [BASICS]: 5 }))

    expect(leveling.skills.get(BASICS)?.level).toBe(1)
    expect(leveling.remainingSp).toBe(70)
  })

  it('찍힌 뒤 스킬이 요구하는 레벨에 닿은 선행 스킬은 내리지 못하고 뒤 스킬을 함께 내리지 않는다', () => {
    const rules = rulesOf()
    const atRequired = levels({ [UPPER]: 2 })
    const leveling = skillLevelingOf(rules, ORIGINAL, atRequired)

    expect(leveling.skills.get(UPPER)?.lowerBlock).toBe('requiredByNext')
    expect(skillLevelChangesAfter(rules, ORIGINAL, atRequired, UPPER, 'lower')).toEqual(atRequired)
    expect(skillLevelChangesAfter(rules, ORIGINAL, atRequired, UPPER, 'lowerToMin')).toEqual(
      atRequired
    )
  })

  it('선행 스킬이 요구 레벨보다 높으면 한 레벨씩 요구 레벨까지 내리고, 최소로 내리기도 요구 레벨에서 멈춘다', () => {
    const rules = rulesOf()
    const lowered = skillLevelChangesAfter(rules, ORIGINAL, NO_CHANGES, UPPER, 'lower')
    const lowest = skillLevelChangesAfter(rules, ORIGINAL, NO_CHANGES, UPPER, 'lowerToMin')

    expect(lowered.get(UPPER)).toBe(2)
    expect(lowest.get(UPPER)).toBe(2)
    expect(skillLevelingOf(rules, ORIGINAL, lowest).skills.get(DRAW_SWORD)?.level).toBe(1)
  })

  it('뒤 스킬을 0으로 내리면 선행 스킬을 기본 레벨까지 내린다', () => {
    const rules = rulesOf()
    const withoutNext = skillLevelChangesAfter(rules, ORIGINAL, NO_CHANGES, DRAW_SWORD, 'lower')
    const lowest = skillLevelChangesAfter(rules, ORIGINAL, withoutNext, UPPER, 'lowerToMin')

    expect(lowest).toEqual(levels({ [DRAW_SWORD]: 0, [UPPER]: 0 }))
    expect(skillLevelingOf(rules, ORIGINAL, lowest).remainingSp).toBe(120)
  })

  it('원래 레벨로 돌아온 스킬은 바꾼 레벨에서 빠진다', () => {
    const rules = rulesOf()
    const raised = skillLevelChangesAfter(rules, ORIGINAL, NO_CHANGES, UPPER, 'raise')

    expect(skillLevelChangesAfter(rules, ORIGINAL, raised, UPPER, 'lower')).toEqual(NO_CHANGES)
  })
})

describe('새 칸이 없는 옛 묶음', () => {
  const without = (value: object, key: string) =>
    Object.fromEntries(Object.entries(value).filter(([name]) => name !== key))

  const oldIndex = without(INDEX_JSON, 'totalSp')
  const oldAdvancements = JOB_JSON.advancements.map((advancement) =>
    without(advancement, 'levelCaps')
  )
  const oldJob = { ...JOB_JSON, advancements: oldAdvancements }

  it('총 SP나 습득 상한이 없으면 찍기를 끄고, 스킬 탭은 그대로 연다', () => {
    const oldCatalog = catalogOf(oldIndex, oldJob)
    const withoutLevelCaps = catalogOf(INDEX_JSON, oldJob)
    const withoutTotalSp = catalogOf(oldIndex, JOB_JSON)

    expect(skillLevelingRulesOf(oldCatalog, WEAPON_MASTER)).toBeNull()
    expect(skillLevelingRulesOf(withoutLevelCaps, WEAPON_MASTER)).toBeNull()
    expect(skillLevelingRulesOf(withoutTotalSp, WEAPON_MASTER)).toBeNull()

    const style: SkillStyle = {
      active: [],
      passive: [],
      evolution: [],
      enhancement: [],
      chain: null
    }

    expect(skillWindowOf(oldCatalog, WEAPON_MASTER, style)?.icons).toHaveLength(5)
  })
})

describe('크리에이터', () => {
  const CREATOR_JOB = {
    jobId: 'creator_mage',
    jobName: '크리에이터',
    sprite: 'sprites/creator_mage.png',
    advancements: [
      {
        growtype: 0,
        name: '크리에이터',
        awakeningNames: [],
        slots: [slot(1, 0), slot(2, 1)],
        baseLevels: { 1: 1 },
        levelCaps: { 1: 3, 2: 0 }
      },
      {
        growtype: 1,
        name: '크리에이터',
        awakeningNames: ['크리에이터', '크리에이터', '眞 크리에이터'],
        slots: [slot(1, 0), slot(2, 2)],
        baseLevels: { 1: 1, 2: 1 },
        levelCaps: { 1: 3, 2: 2 }
      }
    ],
    skills: {
      1: skillJson('화염', { sp: [10] }),
      2: skillJson('얼음', { sp: [10] })
    }
  }

  it('스킬 창은 growtype 0 배치로 그리고, 찍기 규칙은 진각성 전직의 기본 레벨과 습득 상한을 쓴다', () => {
    const catalog = catalogOf(INDEX_JSON, CREATOR_JOB)
    const character = { jobGrowName: '자각2' }
    const rules = skillLevelingRulesOf(catalog, character)

    if (rules === null) {
      throw new Error('새 칸이 있는 크리에이터 묶음은 찍기 규칙을 만들어야 한다')
    }

    const leveling = skillLevelingOf(rules, levels({ 1: 2, 2: 1 }), NO_CHANGES)

    expect(leveling.remainingSp).toBe(110)
    expect(leveling.skills.get(2)).toMatchObject({ baseLevel: 1, levelCap: 2, raiseBlock: null })

    const style: SkillStyle = {
      active: [],
      passive: [],
      evolution: [],
      enhancement: [],
      chain: null
    }

    expect(
      skillWindowOf(catalog, character, style)?.icons.find(({ name }) => name === '얼음')?.col
    ).toBe(1)
  })
})

describe('연동 스킬과 함께 배우지 못하는 스킬', () => {
  const SOURCE = 41
  const LINKED = 281
  const COURAGE = 97
  const GUARD = 98
  const LINKED_JOB = {
    jobId: 'priest',
    jobName: '프리스트(남)',
    sprite: 'sprites/priest.png',
    advancements: [
      {
        growtype: 1,
        name: '크루세이더',
        awakeningNames: ['眞 크루세이더'],
        slots: [slot(SOURCE, 0), slot(LINKED, 1), slot(COURAGE, 2), slot(GUARD, 3)],
        // 보정 전 묶음은 연동 스킬 상한에 원천 스킬의 최대 레벨(15)을 넣었다.
        levelCaps: { [SOURCE]: 15, [LINKED]: 15, [COURAGE]: 15, [GUARD]: 36 }
      }
    ],
    skills: {
      [SOURCE]: skillJson('합성 원천 스킬', { sp: [10] }),
      [LINKED]: skillJson('합성 연동 스킬', { sp: [10], linkedSource: SOURCE }),
      [COURAGE]: skillJson('용기의 은총', { sp: [5], exclusiveWith: [GUARD] }),
      [GUARD]: skillJson('수호의 은총', { sp: [5], exclusiveWith: [COURAGE] })
    }
  }
  const CRUSADER = { jobGrowName: '眞 크루세이더' }

  function linkedRulesOf(): SkillLevelingRules {
    const rules = skillLevelingRulesOf(catalogOf(INDEX_JSON, LINKED_JOB), CRUSADER)

    if (rules === null) {
      throw new Error('새 칸이 있는 묶음은 찍기 규칙을 만들어야 한다')
    }

    return rules
  }

  it('연동 스킬은 SP로 1까지만 찍고, 배우면 계산 레벨이 원천 스킬 레벨을 따른다', () => {
    const rules = linkedRulesOf()
    // 캐릭터 스킬 응답은 연동 스킬에 원천 스킬과 같은 계산 레벨을 준다.
    const style: SkillStyle = {
      active: [
        { skillId: 'api-source', name: '합성 원천 스킬', level: 4, requiredLevel: 1 },
        { skillId: 'api-linked', name: '합성 연동 스킬', level: 4, requiredLevel: 1 }
      ],
      passive: [],
      evolution: [],
      enhancement: [],
      chain: null
    }
    const original = originalSkillLevelsOf(rules, style)
    const leveling = skillLevelingOf(rules, original, NO_CHANGES)

    expect(leveling.skills.get(LINKED)).toMatchObject({
      level: 1,
      appliedLevel: 4,
      levelCap: 1,
      raiseBlock: 'levelCap'
    })
    expect(leveling.remainingSp).toBe(70)

    const unlearned = skillLevelChangesAfter(rules, original, NO_CHANGES, LINKED, 'lower')

    expect(skillLevelingOf(rules, original, unlearned).skills.get(LINKED)?.appliedLevel).toBe(0)
  })

  it('함께 배우지 못하는 스킬을 1레벨 이상 배웠으면 다른 쪽을 올리지 못한다', () => {
    const rules = linkedRulesOf()
    const original = levels({ [COURAGE]: 1 })
    const leveling = skillLevelingOf(rules, original, NO_CHANGES)

    expect(leveling.skills.get(GUARD)?.raiseBlock).toBe('exclusive')
    expect(skillLevelChangesAfter(rules, original, NO_CHANGES, GUARD, 'raiseToMax')).toEqual(
      NO_CHANGES
    )

    const courageRemoved = skillLevelChangesAfter(rules, original, NO_CHANGES, COURAGE, 'lower')

    expect(
      skillLevelingOf(rules, original, courageRemoved).skills.get(GUARD)?.raiseBlock
    ).toBeNull()
  })
})

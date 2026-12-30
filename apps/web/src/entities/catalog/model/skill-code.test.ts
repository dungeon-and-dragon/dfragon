import { describe, expect, it } from 'vitest'
import {
  type DecodedSkillCode,
  type NormalizedSkillTree,
  decodedSkillCodeSchema,
  normalizeSkillCode,
  normalizeSkillStyle,
  normalizedSkillWindowOf
} from './skill-code'
import { skillTreeDiffOf } from './skill-tree-diff'
import type {
  CatalogAdvancement,
  SkillStyle,
  SkillWindowCatalog,
  SkillWindowJob
} from './skill-window'

type Skill = SkillWindowJob['skills'][string]

function skill(name: string, extra: Partial<Skill> = {}): Skill {
  return {
    name,
    kind: 'active',
    requiredLevel: 1,
    maxLevel: 50,
    sp: [10],
    icon: { x: 0, y: 0 },
    stage: false,
    ...extra
  }
}

const advancement: CatalogAdvancement = {
  name: '합성 전직',
  awakeningNames: ['합성 각성', '합성 2차', '眞 합성 전직'],
  growtype: 1,
  slots: [1, 2, 3, 4, 5, 6].map((skillId) => ({
    skillId,
    col: skillId === 6 ? 5 : skillId,
    row: 0,
    nextSkills: []
  })),
  baseLevels: { 1: 1 },
  levelCaps: { 1: 8, 2: 4, 3: 1, 4: 8, 5: 1, 6: 1 }
}

const catalog: SkillWindowCatalog = {
  marks: { evolution: ['e1', 'e2'], enhancement: ['h1', 'h2'] },
  totalSp: 200,
  job: {
    jobId: 'example',
    jobName: '합성 직업',
    sprite: 'example.png',
    advancements: [advancement],
    skills: {
      1: skill('기본'),
      2: skill('고정', { fixedLevel: true, kind: 'passive' }),
      3: skill('연동', { linkedSource: 4 }),
      4: skill('원천', { sp: [5, 15] }),
      5: skill('단계', { stage: true }),
      6: skill('전직')
    }
  }
}

const character = { jobName: '합성 직업', jobGrowName: '眞 합성 전직', level: 115 }
const style: SkillStyle = {
  active: [
    { skillId: 'source', name: '원천', level: 3, requiredLevel: 1 },
    { skillId: 'linked', name: '연동', level: 3, requiredLevel: 1 }
  ],
  passive: [{ skillId: 'fixed', name: '고정', level: 4, requiredLevel: 1 }],
  evolution: [{ skillId: 'source', type: 1 }],
  enhancement: [{ skillId: 'linked', type: 2 }],
  chain: { skills: ['source', null, 'source', 'linked'], resetTime: 1.5 }
}

const code: DecodedSkillCode = {
  version: 6,
  jobCode: 1,
  jobId: 'example',
  growtype: 1,
  awakening: 3,
  level: 115,
  totalSp: 200,
  hasMasterContract: true,
  isArena: false,
  skills: [
    { id: 3, level: 1 },
    { id: 4, level: 3 }
  ],
  evolutions: [{ skillId: 4, type: 1 }],
  enhancements: [{ skillId: 3, type: 2 }],
  quickSlots: [4, null, null, null, null, null, null, 4, null, null, null, null, null, 3],
  chains: [{ slots: [4, null, 4, 3], resetTimeMs: 1500 }]
}

function treeOf(overrides: Partial<DecodedSkillCode> = {}, data = catalog): NormalizedSkillTree {
  const tree = normalizeSkillCode(data, { ...code, jobId: data.job.jobId, ...overrides })
  if (tree === null) {
    throw new Error('합성 직업과 전직을 찾지 못했다')
  }

  return tree
}

function withAdvancement(changes: Partial<CatalogAdvancement>): SkillWindowCatalog {
  return { ...catalog, job: { ...catalog.job, advancements: [{ ...advancement, ...changes }] } }
}

it('디코드 응답의 퀵슬롯 14칸과 체인 4칸을 검사한다', () => {
  expect(decodedSkillCodeSchema.parse(code)).toEqual(code)
  expect(
    decodedSkillCodeSchema.safeParse({ ...code, quickSlots: code.quickSlots.slice(1) }).success
  ).toBe(false)
  expect(
    decodedSkillCodeSchema.safeParse({ ...code, chains: [{ slots: [4], resetTimeMs: 0 }] }).success
  ).toBe(false)
})

it('기본과 고정 레벨을 채우고 연동 스킬은 원천 레벨을 쓰되 SP는 한 번만 쓴다', () => {
  const tree = treeOf()
  expect(tree.skills.get(1)).toEqual({ level: 1, spentSp: 0, source: 'base' })
  expect(tree.skills.get(2)).toEqual({ level: 4, spentSp: 0, source: 'fixed' })
  expect(tree.skills.get(3)).toEqual({ level: 3, spentSp: 10, source: 'linked' })
  expect(tree.skills.get(4)).toEqual({ level: 3, spentSp: 35, source: 'reported' })
  expect(normalizedSkillWindowOf(tree).icons.find(({ skillId }) => skillId === 3)).toMatchObject({
    level: 3,
    learned: true,
    enhancement: 2
  })
})

it('캐릭터와 코드에서 API ID, 연동 레벨과 체인 시간을 맞추고 현재 코드의 퀵슬롯만 쓴다', () => {
  const current = normalizeSkillStyle(catalog, character, style, {
    ...code,
    skills: [],
    evolutions: [],
    enhancements: [],
    chains: []
  })
  expect(current?.chains).toEqual([{ slots: [4, null, 4, 3], resetTimeMs: 1500 }])
  expect(current?.skills.get(2)).toEqual({ source: 'reported', level: 4, spentSp: 0 })
  expect(current && skillTreeDiffOf(current, treeOf())).toMatchObject({
    status: 'compared',
    levels: [],
    evolutions: [],
    enhancements: [],
    quickSlots: [],
    chains: [],
    spDelta: 0
  })
})

it('보조 코드가 없거나 직업, 전직, 레벨, 각성 단계가 다르면 퀵슬롯만 비교하지 않는다', () => {
  for (const auxiliary of [
    null,
    { ...code, growtype: 2 },
    { ...code, jobId: 'other' },
    { ...code, level: 110 },
    { ...code, awakening: 2 }
  ]) {
    const current = normalizeSkillStyle(catalog, character, style, auxiliary)
    expect(current && skillTreeDiffOf(current, treeOf())).toMatchObject({
      levels: [],
      spDelta: 0,
      evolutions: [],
      enhancements: [],
      quickSlots: null,
      chains: []
    })
  }
})

it('진각성 전에도 같은 각성 단계의 퀵슬롯만 사용한다', () => {
  const earlier = { ...character, jobGrowName: '합성 2차' }
  const matching = normalizeSkillStyle(catalog, earlier, style, { ...code, awakening: 2 })
  const other = normalizeSkillStyle(catalog, earlier, style, { ...code, awakening: 1 })

  expect(matching?.quickSlots).toEqual(code.quickSlots)
  expect(other?.quickSlots).toBeNull()
})

it('같은 칸의 단계 스킬 교체, 레벨 증감과 개화, 강화 해제를 모두 유지한다', () => {
  const before = treeOf({
    skills: [...code.skills, { id: 5, level: 1 }],
    evolutions: [
      { skillId: 4, type: 1 },
      { skillId: 5, type: 2 }
    ],
    enhancements: [
      { skillId: 3, type: 2 },
      { skillId: 4, type: 1 }
    ]
  })
  const after = treeOf({
    skills: [
      { id: 1, level: 3 },
      { id: 4, level: 2 },
      { id: 6, level: 1 }
    ],
    evolutions: [
      { skillId: 4, type: 2 },
      { skillId: 6, type: 1 }
    ],
    enhancements: [
      { skillId: 4, type: 2 },
      { skillId: 1, type: 1 }
    ]
  })
  expect(skillTreeDiffOf(before, after)).toMatchObject({
    levels: [
      { skillId: 1, kind: 'raised', before: 1, after: 3, spDelta: 20 },
      { skillId: 3, kind: 'removed', before: 3, after: 0, spDelta: -10 },
      { skillId: 4, kind: 'lowered', before: 3, after: 2, spDelta: -15 },
      { skillId: 5, kind: 'removed', before: 1, after: 0, spDelta: -10 },
      { skillId: 6, kind: 'added', before: 0, after: 1, spDelta: 10 }
    ],
    spDelta: -5,
    evolutions: [
      { skillId: 4, before: 1, after: 2 },
      { skillId: 5, before: 2, after: null },
      { skillId: 6, before: null, after: 1 }
    ],
    enhancements: [
      { skillId: 3, before: 2, after: null },
      { skillId: 4, before: 1, after: 2 },
      { skillId: 1, before: null, after: 1 }
    ]
  })
  expect(normalizedSkillWindowOf(before).icons.find(({ col }) => col === 5)?.skillId).toBe(5)
  expect(normalizedSkillWindowOf(after).icons.find(({ col }) => col === 5)?.skillId).toBe(6)
})

it('퀵슬롯 양 끝과 체인 빈칸 이동, 중복 스킬, 시간만 바뀐 체인과 체인 삭제를 구분한다', () => {
  const first: NonNullable<DecodedSkillCode['chains']>[number] = {
    slots: [4, null, 4, 3],
    resetTimeMs: 1500
  }
  const before = treeOf({ chains: [first, first, first] })
  const after = treeOf({
    quickSlots: [null, null, null, null, null, null, null, 4, null, null, null, null, null, 4],
    chains: [
      { slots: [4, 4, null, 3], resetTimeMs: 1500 },
      { slots: [4, null, 4, 3], resetTimeMs: 0 }
    ]
  })
  expect(skillTreeDiffOf(before, after)).toMatchObject({
    quickSlots: [
      { index: 0, before: 4, after: null },
      { index: 13, before: 3, after: 4 }
    ],
    chains: [
      { index: 0, before: first, after: { slots: [4, 4, null, 3], resetTimeMs: 1500 } },
      { index: 1, before: first, after: { slots: [4, null, 4, 3], resetTimeMs: 0 } },
      { index: 2, before: first, after: null }
    ]
  })
})

describe('비교 근거가 부족한 경우', () => {
  it.each(['active', 'passive'] as const)(
    'API에서 %s 목록이 누락되면 레벨과 SP를 비교하지 않는다',
    (section) => {
      for (const partial of [
        { ...style, [section]: undefined },
        { ...style, [section]: null },
        { ...style, [section]: [], missingSections: [section] }
      ]) {
        const current = normalizeSkillStyle(catalog, character, partial, code)
        expect(current?.skills.get(section === 'active' ? 4 : 2)?.level).toBeNull()
        expect(current && skillTreeDiffOf(treeOf(), current)).toMatchObject({
          levels: null,
          spDelta: null,
          quickSlots: []
        })
      }
    }
  )

  it('API에서 실제 빈 목록은 보정과 개화, 강화 해제 비교에 쓴다', () => {
    const current = normalizeSkillStyle(catalog, character, {
      ...style,
      passive: [],
      evolution: [],
      enhancement: []
    })
    expect(current && skillTreeDiffOf(treeOf(), current)).toMatchObject({
      levels: [],
      spDelta: 0,
      evolutions: [{ skillId: 4, before: 1, after: null }],
      enhancements: [{ skillId: 3, before: 2, after: null }]
    })
  })

  it.each(['evolution', 'enhancement'] as const)(
    'API에서 %s 목록이 누락되면 해당 선택만 비교하지 않는다',
    (section) => {
      for (const partial of [
        { ...style, [section]: undefined },
        { ...style, [section]: null },
        { ...style, [section]: [], missingSections: [section] }
      ]) {
        const current = normalizeSkillStyle(catalog, character, partial)
        expect(current && skillTreeDiffOf(treeOf(), current)).toMatchObject({
          levels: [],
          spDelta: 0,
          evolutions: section === 'evolution' ? null : [],
          enhancements: section === 'enhancement' ? null : [],
          chains: []
        })
      }
    }
  )

  it('스킬 창에서 빈 코드와 옛 묶음의 판정 불가 상태를 미습득과 구분한다', () => {
    const absent = treeOf({ skills: [] })
    const legacy = treeOf({}, { ...catalog, totalSp: undefined })
    for (const tree of [absent, legacy]) {
      const icon = normalizedSkillWindowOf(tree).icons.find(({ col }) => col === 5)
      expect(icon).toMatchObject({ skillId: 6, learned: null, level: null })
    }
    const unlearned = normalizedSkillWindowOf(treeOf()).icons.find(({ col }) => col === 5)
    expect(unlearned).toMatchObject({ skillId: 6, learned: false })
  })

  it('구버전에서 빠진 섹션과 비어 있는 섹션을 구분한다', () => {
    const legacy = treeOf({ version: 2, evolutions: null, enhancements: null, chains: null })
    expect(skillTreeDiffOf(treeOf(), legacy)).toMatchObject({
      levels: [],
      evolutions: null,
      enhancements: null,
      chains: null,
      quickSlots: []
    })
    const empty = treeOf({ version: 4, evolutions: [], enhancements: [], chains: null })
    expect(skillTreeDiffOf(treeOf(), empty)).toMatchObject({
      evolutions: [{ skillId: 4, before: 1, after: null }],
      enhancements: [{ skillId: 3, before: 2, after: null }],
      chains: null
    })
  })

  it.each([
    ['empty', { skills: [] }],
    ['level', { level: 110 }],
    ['awakening', { awakening: 2 }],
    ['arena', { isArena: true }],
    ['unmatched', { skills: [{ id: 999, level: 1 }] }]
  ] satisfies [string, Partial<DecodedSkillCode>][])(
    '%s 상태를 삭제나 SP 감소로 보이지 않는다',
    (reason, partial) => {
      const tree = treeOf({ ...partial, evolutions: [], enhancements: [], chains: [] })
      expect(tree.unavailableReason).toBe(reason)
      expect(skillTreeDiffOf(treeOf(), tree)).toMatchObject({
        levels: null,
        spDelta: null,
        evolutions: null,
        enhancements: null,
        chains: null
      })
    }
  )

  it('옛 묶음으로는 기본, 고정 레벨을 임의로 채우지 않는다', () => {
    for (const data of [
      { ...catalog, totalSp: undefined },
      withAdvancement({ baseLevels: undefined }),
      withAdvancement({ levelCaps: undefined })
    ]) {
      const legacy = treeOf({}, data)
      expect(legacy.unavailableReason).toBe('catalog')
      expect(legacy.skills.get(2)?.level).toBeNull()
      expect(skillTreeDiffOf(treeOf(), legacy)).toMatchObject({ levels: null, spDelta: null })
    }
  })

  it('상한이나 연동 근거가 빠지면 관련 스킬과 전체 SP만 비교에서 뺀다', () => {
    const data = withAdvancement({ levelCaps: { 1: 8, 2: 4, 3: 1, 5: 1, 6: 1 } })
    expect(skillTreeDiffOf(treeOf(), treeOf({}, data))).toMatchObject({
      levels: [],
      spDelta: null,
      unavailableSkillIds: [3, 4]
    })
  })

  it('알 수 없는 숫자 ID는 원래 레벨과 선택을 남기고 삭제로 세지 않는다', () => {
    const tree = treeOf({
      skills: [...code.skills, { id: 999, level: 7 }],
      enhancements: [...(code.enhancements ?? []), { skillId: 999, type: 1 }]
    })
    expect(tree.skills.get(999)).toEqual({ level: 7, spentSp: null, source: 'unknown' })
    expect(tree.enhancements?.get(999)).toBe(1)
    expect(skillTreeDiffOf(tree, treeOf())).toMatchObject({
      levels: [],
      enhancements: [],
      spDelta: null,
      unavailableSkillIds: [999]
    })
  })

  it('같은 이름에 숫자 ID가 둘이면 해당 스킬을 미습득으로 판정하지 않는다', () => {
    const data = {
      ...catalog,
      job: { ...catalog.job, skills: { ...catalog.job.skills, 5: skill('전직', { stage: true }) } }
    }
    const current = normalizeSkillStyle(data, character, {
      ...style,
      active: [...style.active, { skillId: 'stage', name: '전직', level: 1, requiredLevel: 1 }]
    })
    const other = treeOf({ skills: [...code.skills, { id: 5, level: 1 }] }, data)
    expect(current && skillTreeDiffOf(current, other)).toMatchObject({
      levels: [],
      unavailableSkillIds: [5, 6],
      spDelta: null
    })
  })

  it('API에서 이름을 찾지 못한 선택이나 체인 ID를 빈칸으로 바꾸지 않는다', () => {
    const current = normalizeSkillStyle(catalog, character, {
      ...style,
      evolution: [{ skillId: 'missing', type: 2 }],
      chain: { skills: ['missing', null, null, null], resetTime: 1 }
    })
    expect(current && skillTreeDiffOf(current, treeOf())).toMatchObject({
      levels: [],
      evolutions: null,
      enhancements: [],
      chains: null
    })
  })
})

it('직업이나 전직이 다른 트리를 거절한다', () => {
  const otherJob = treeOf({}, { ...catalog, job: { ...catalog.job, jobId: 'other' } })
  const otherAdvancement = treeOf(
    { growtype: 2 },
    {
      ...catalog,
      job: { ...catalog.job, advancements: [advancement, { ...advancement, growtype: 2 }] }
    }
  )
  expect(skillTreeDiffOf(treeOf(), otherJob)).toEqual({ status: 'incompatible', reason: 'job' })
  expect(skillTreeDiffOf(treeOf(), otherAdvancement)).toEqual({
    status: 'incompatible',
    reason: 'advancement'
  })
  expect(normalizeSkillCode(catalog, { ...code, jobId: 'other' })).toBeNull()
  expect(normalizeSkillStyle(catalog, { ...character, jobName: '다른 직업' }, style)).toBeNull()
})

it.each([
  ['demonic_swordman', '다크나이트'],
  ['creator_mage', '크리에이터']
])('%s는 배치 0과 레벨 규칙 1을 쓰며 체인을 숨긴다', (jobId, jobName) => {
  const layout = {
    ...advancement,
    growtype: 0,
    name: jobName,
    baseLevels: { 1: 5 },
    slots: advancement.slots.map((slot) => ({ ...slot, row: 2 }))
  }
  const data = {
    ...catalog,
    job: { ...catalog.job, jobId, jobName, advancements: [layout, advancement] }
  }
  const tree = treeOf({ growtype: 0 }, data)
  const current = normalizeSkillStyle(
    data,
    { jobName, jobGrowName: `眞 ${jobName}`, level: 115 },
    style
  )
  expect(normalizedSkillWindowOf(tree).icons[0]).toMatchObject({ level: 1, row: 2 })
  expect(tree.chains).toBeNull()
  expect(current && skillTreeDiffOf(current, tree)).toMatchObject({
    levels: [],
    chains: null,
    spDelta: 0
  })
})

it('남성 크루세이더는 역할을 알 수 없는 코드와 딜러, 버퍼를 구별한다', () => {
  const data = withAdvancement({ name: '크루세이더' })
  data.job.jobName = '프리스트(남)'
  data.job.skills = { ...data.job.skills, 6: skill('용기의 은총') }
  expect(treeOf({ skills: [{ id: 6, level: 1 }] }, data).maleCrusaderRole).toBe('dealer')
  expect(treeOf({}, data).maleCrusaderRole).toBe('buffer')
  expect(treeOf({ skills: [] }, data).maleCrusaderRole).toBe('unknown')
  expect(treeOf().maleCrusaderRole).toBeNull()
})

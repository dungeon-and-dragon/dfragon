import type { SkillWindowCatalog } from '#entities/catalog'
import { storySkillWindowCatalog } from '#pages/character/api/character.fixture'
import type { SkillDescription } from './useSkillDescriptions'
import type { JobSkill, SkillRateBreakdown, SkillRates } from './useSkillRatesSimulation'

// 40,000 + 10,000 × 6에 배율을 모두 곱하면 268,000이고, 쿨타임은 20초에서 40% 줄어 12초다.
const baptismBreakdown: SkillRateBreakdown = {
  attacks: [
    { coefficient: 40_000, hits: 1 },
    { coefficient: 10_000, hits: 6 }
  ],
  multipliers: [
    { kind: 'skill', name: '스킬 강화', rate: 1.6 },
    { kind: 'equipment', name: '합성 융합석', rate: 1.25 },
    { kind: 'passive', name: '합성 패시브 1', rate: 1.34 }
  ],
  cooldown: {
    baseName: '기본 쿨타임',
    base: 20,
    steps: [
      { name: '정보창 쿨타임 감소', change: -0.25, seconds: 15 },
      { name: '합성 무기 마스터리', change: -0.2, seconds: 12 }
    ],
    seconds: 12,
    divisor: 12
  }
}

// 스킬 이름은 캐릭터 상세 fixture(眞 이단심판관)가 배운 스킬이고, 레벨과 계수, 쿨타임, 레벨별 SP는 합성 값이다. 정렬을
// 확인하도록 행은 습득 레벨 순이 아니고 쿨타임이 없는 행을 맨 앞에 둔다.
export const skillRatesFixture: SkillRates = {
  version: 'fixture',
  weapon: '낫',
  rows: [
    {
      skillId: 'synthetic-beheading',
      name: '참수',
      requiredLevel: 45,
      learnedLevel: 38,
      level: 38,
      coefficient: 412_000,
      cooldown: null,
      perCooldown: null,
      breakdown: {
        attacks: [{ coefficient: 206_000, hits: 1 }],
        multipliers: [{ kind: 'passive', name: '합성 패시브 1', rate: 2 }],
        cooldown: null
      }
    },
    {
      skillId: 'synthetic-baptism-flame',
      name: '세례의 불길',
      requiredLevel: 35,
      learnedLevel: 3,
      level: 5,
      coefficient: 268_000,
      cooldown: 12,
      perCooldown: 22_333,
      breakdown: baptismBreakdown
    },
    {
      skillId: 'synthetic-sacred-fire',
      name: '성화',
      requiredLevel: 25,
      learnedLevel: 10,
      level: 12,
      coefficient: 52_000,
      cooldown: 7.5,
      perCooldown: 6_933
    }
  ]
}

// 장비를 바꾼 뒤의 표다. 세례의 불길은 쿨타임이 늘어 퍼쿨이 줄고, 성화는 레벨이 올라 퍼쿨이 늘고, 참수는 그대로다.
export const skillRatesSimulatedFixture: SkillRates = {
  ...skillRatesFixture,
  rows: skillRatesFixture.rows.map((row) => {
    if (row.name === '세례의 불길') {
      const cooldown = {
        baseName: '기본 쿨타임',
        base: 20,
        steps: [
          { name: '정보창 쿨타임 감소', change: -0.175, seconds: 16.5 },
          { name: '합성 무기 마스터리', change: -0.2, seconds: 13.2 }
        ],
        seconds: 13.2,
        divisor: 13.2
      }

      const breakdown = { ...baptismBreakdown, cooldown }

      return { ...row, cooldown: 13.2, perCooldown: 20_303, breakdown }
    }

    if (row.name === '성화') {
      return { ...row, level: 13, coefficient: 62_400, perCooldown: 8_320 }
    }

    return row
  })
}

const { skills } = storySkillWindowCatalog.job

// 성화는 레벨별 SP가 없는 스킬로 둔다.
export const skillRatesCatalogFixture: SkillWindowCatalog = {
  ...storySkillWindowCatalog,
  job: {
    ...storySkillWindowCatalog.job,
    skills: {
      ...skills,
      3: { ...skills[3]!, sp: [200, 100] },
      4: { ...skills[4]!, sp: [60] }
    }
  }
}

const { advancements, skills: catalogSkills } = skillRatesCatalogFixture.job
const baseLevelAdvancements = advancements.map((advancement) => ({
  ...advancement,
  baseLevels: { 3: 1 }
}))

// 115레벨 캐릭터 기준 묶음이다. 세례의 불길은 1레벨을 SP 없이 받고, 참수는 고정 레벨 스킬이다.
export const skillRatesBaseLevelCatalogFixture: SkillWindowCatalog = {
  ...skillRatesCatalogFixture,
  job: {
    ...skillRatesCatalogFixture.job,
    advancements: baseLevelAdvancements,
    skills: { ...catalogSkills, 4: { ...catalogSkills[4]!, fixedLevel: true } }
  }
}

const levelingAdvancements = advancements.map((advancement) => ({
  ...advancement,
  baseLevels: { 3: 1 },
  levelCaps: { 1: 115, 2: 10, 3: 46, 4: 38, 5: 20 }
}))

// 찍기 규칙 칸이 있는 묶음이다. 레벨당 SP, 습득 상한, 선행 스킬, 총 SP는 합성 값이다. 캐릭터 상세 fixture의 스킬 레벨로
// 찍으면 남은 SP가 70이 되게 총 SP를 두었다. 세례의 불길은 3레벨 더 찍을 수 있고 참수는 습득 상한이며, 배우지 않은 스킬은
// 성화 11레벨이 선행 스킬이고, 기본기 숙련은 고정 레벨이다.
export const skillLevelingCatalogFixture: SkillWindowCatalog = {
  ...storySkillWindowCatalog,
  totalSp: 3_490,
  job: {
    ...storySkillWindowCatalog.job,
    advancements: levelingAdvancements,
    skills: {
      ...skills,
      1: { ...skills[1]!, fixedLevel: true },
      2: { ...skills[2]!, sp: [10], prerequisites: [{ skillId: 5, level: 11 }] },
      3: { ...skills[3]!, sp: [20] },
      4: { ...skills[4]!, sp: [60] },
      5: { ...skills[5]!, sp: [30] }
    }
  }
}

// 스킬 ID와 찍은 레벨은 캐릭터 상세 fixture 그대로이고, 장비로 오른 레벨, 계수, 쿨타임, 퍼쿨은 합성 값이다.
export const skillLevelingRatesFixture: SkillRates = {
  version: 'fixture',
  weapon: '낫',
  rows: [
    {
      skillId: 'fc7a3f4c2852c832a2f20af63d5d212f',
      name: '세례의 불길',
      requiredLevel: 35,
      learnedLevel: 43,
      level: 46,
      coefficient: 268_000,
      cooldown: 12,
      perCooldown: 22_333
    },
    {
      skillId: '4b2c90ec226fd40e967875aa5eabefb2',
      name: '성화',
      requiredLevel: 25,
      learnedLevel: 10,
      level: 13,
      coefficient: 52_000,
      cooldown: 7.5,
      perCooldown: 6_933
    },
    {
      skillId: 'c27418ae613c647527200a7ca17d97fd',
      name: '참수',
      requiredLevel: 45,
      learnedLevel: 38,
      level: 41,
      coefficient: 412_000,
      cooldown: null,
      perCooldown: null
    }
  ]
}

// 배우지 않은 스킬의 API ID는 합성 값이다.
const UNLEARNED_SKILL_ID = '5d6e7f80910a1b2c3d4e5f6071829304'

// 퍼쿨 응답의 전직 스킬 목록이다. 기본기 숙련처럼 계산 모듈이 다루지 않는 스킬은 없다.
export const skillLevelingJobSkillsFixture: readonly JobSkill[] = [
  { skillId: UNLEARNED_SKILL_ID, name: '배우지 않은 스킬' },
  ...skillLevelingRatesFixture.rows.map(({ skillId, name }) => ({ skillId, name }))
]

// 배우지 않은 스킬을 찍어 보냈을 때만 바꾼 뒤 표에 생기는 행이다. 계수와 쿨타임은 합성 값이다.
export const skillLevelingUnlearnedRowFixture: SkillRates['rows'][number] = {
  skillId: UNLEARNED_SKILL_ID,
  name: '배우지 않은 스킬',
  requiredLevel: 1,
  learnedLevel: 0,
  level: 0,
  coefficient: 30_000,
  cooldown: 5,
  perCooldown: null
}

// 설명과 수치는 합성 값이다. 세례의 불길은 레벨마다 값이 다르고, 성화는 실제로 가장 긴 설명만큼 길어 여러 단으로 보이는 스킬이다.
const baptismLevels = Array.from({ length: 60 }, (_, index) => ({
  level: index + 1,
  cooldown: 20,
  mp: 170 + index * 10,
  values: { value1: 1_000 + index * 100, value2: 2_000.5 + index * 100, value3: '보통' }
}))
const longDescription = Array.from({ length: 34 }, (_, index) => `성화 설명 ${index + 1}`).join(
  '\n'
)
const longEffect = Array.from(
  { length: 54 },
  (_, index) => `성화 수치 ${index + 1} : {value1}%`
).join('\n')

export const skillDescriptionsFixture: readonly SkillDescription[] = [
  {
    name: '세례의 불길',
    kind: 'active',
    description: '전방에 불길을 일으켜 적을 공격한다.\n스킬 키를 누르고 있으면 불길이 커진다.',
    effect: '불길 공격력 : {value1}%\n폭발 공격력 : {value2}%\n\n[범위 정보]\n불길 크기 : {value3}',
    levels: baptismLevels
  },
  {
    name: '성화',
    kind: 'active',
    description: longDescription,
    effect: longEffect,
    levels: [{ level: 1, cooldown: 15, mp: 100, values: { value1: 50 } }]
  }
]

export function withBossDamage(rates: SkillRates): SkillRates {
  const rows = rates.rows.map(({ skillId, cooldown, coefficient, perCooldown }) => ({
    skillId,
    kind: 'cast' as const,
    seconds: cooldown,
    coefficient,
    perCooldown,
    damage: coefficient * 450000
  }))

  return {
    ...rates,
    bossDamage: {
      name: '진실을 꿰뚫어 보는 자',
      version: '1',
      estimated: true,
      maxHp: 10_000_000_000_000,
      rows
    }
  }
}

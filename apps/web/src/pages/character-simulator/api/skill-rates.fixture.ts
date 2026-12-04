import type { SkillWindowCatalog } from '#entities/catalog'
import { storySkillWindowCatalog } from '#pages/character/api/character.fixture'
import type { SkillRates } from './useSkillRatesSimulation'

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
      perCooldown: null
    },
    {
      skillId: 'synthetic-baptism-flame',
      name: '세례의 불길',
      requiredLevel: 35,
      learnedLevel: 3,
      level: 5,
      coefficient: 268_000,
      cooldown: 12,
      perCooldown: 22_333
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
      return { ...row, cooldown: 13.2, perCooldown: 20_303 }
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

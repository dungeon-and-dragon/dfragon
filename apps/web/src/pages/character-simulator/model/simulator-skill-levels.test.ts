import { expect, it } from 'vitest'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import {
  skillLevelingCatalogFixture,
  skillLevelingJobSkillsFixture
} from '#pages/character-simulator/api/skill-rates.fixture'
import type { JobSkill } from '#pages/character-simulator/api/useSkillRatesSimulation'
import {
  NO_JOB_SKILLS,
  type SimulatorSkillLeveling,
  simulatorSkillLevelingOf,
  skillLevelChangesTo,
  skillLevelRecordOf
} from './simulator-skill-levels'

// 묶음 fixture의 skillId다.
const UNLEARNED = 2
const BAPTISM_FLAME = 3
const SACRED_FIRE = 5

function levelingOf(
  saved: Readonly<Record<string, number>> = {},
  jobSkills: readonly JobSkill[] = NO_JOB_SKILLS
): SimulatorSkillLeveling {
  const detail = characterDetailFixture('dealer')
  const leveling = simulatorSkillLevelingOf(
    skillLevelingCatalogFixture,
    detail.character,
    detail.skillStyle?.style ?? null,
    saved,
    jobSkills
  )

  expect(leveling).not.toBeNull()

  return leveling!
}

it('숫자 칸에 올릴 수 없는 레벨을 적으면 습득 상한이나 남은 SP에 막히는 레벨에서 멈춘다', () => {
  const capped = skillLevelChangesTo(levelingOf(), BAPTISM_FLAME, 60)

  expect(skillLevelRecordOf(capped)).toEqual({ [BAPTISM_FLAME]: 46 })

  const cappedLeveling = levelingOf(skillLevelRecordOf(capped))
  const outOfSp = skillLevelChangesTo(cappedLeveling, SACRED_FIRE, 20)

  expect(skillLevelRecordOf(outOfSp)).toEqual({ [BAPTISM_FLAME]: 46 })
})

it('원래 레벨로 돌아온 스킬과 API 스킬 ID를 모르는 배우지 않은 스킬은 퍼쿨 요청에서 빠진다', () => {
  const leveling = levelingOf({ [BAPTISM_FLAME]: 43, [SACRED_FIRE]: 11, [UNLEARNED]: 1 })

  expect(leveling.leveling.skills.get(UNLEARNED)?.level).toBe(1)
  expect(leveling.requestChanges).toEqual([
    { skillId: '4b2c90ec226fd40e967875aa5eabefb2', level: 11 }
  ])
})

it('퍼쿨 응답의 전직 스킬 목록이 있으면 배우지 않은 스킬도 이름으로 API 스킬 ID를 찾아 퍼쿨 요청에 싣는다', () => {
  const leveling = levelingOf({ [SACRED_FIRE]: 11, [UNLEARNED]: 1 }, skillLevelingJobSkillsFixture)

  expect(leveling.requestChanges).toEqual([
    { skillId: '5d6e7f80910a1b2c3d4e5f6071829304', level: 1 },
    { skillId: '4b2c90ec226fd40e967875aa5eabefb2', level: 11 }
  ])
})

it('숫자 칸에 소수를 적어도 두 레벨 사이를 오가지 않고, 적은 값을 넘지 않는 레벨에서 멈춘다', () => {
  const leveling = levelingOf()
  const belowNext = skillLevelChangesTo(leveling, SACRED_FIRE, 10.5)
  const pastNext = skillLevelChangesTo(leveling, SACRED_FIRE, 11.5)
  const lowered = skillLevelChangesTo(leveling, SACRED_FIRE, 8.5)

  expect(skillLevelRecordOf(belowNext)).toEqual({})
  expect(skillLevelRecordOf(pastNext)).toEqual({ [SACRED_FIRE]: 11 })
  expect(skillLevelRecordOf(lowered)).toEqual({ [SACRED_FIRE]: 9 })
})

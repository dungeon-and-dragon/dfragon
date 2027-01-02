import { expect, it } from 'vitest'
import type { SkillDescription } from '#pages/character-simulator/api/useSkillDescriptions'
import { skillDescriptionAt } from './skill-description'

const SKILL: SkillDescription = {
  name: '스킬1',
  kind: 'active',
  description: null,
  effect: '공격력 : {value1}%, 크기 : {value2}',
  levels: [
    { level: 1, cooldown: 7.5, mp: 1_200, values: { value1: 1_000, value2: '작음' } },
    { level: 2, cooldown: null, mp: null, values: { value1: '2000.2500', value2: null } }
  ]
}

it('배우지 않은 스킬은 1레벨의 수치를 채운다', () => {
  expect(skillDescriptionAt(SKILL, 0)).toEqual({
    level: 1,
    cooldown: '7.5초',
    mp: '1,200',
    effect: '공격력 : 1,000%, 크기 : 작음'
  })
})

it('수치 표보다 높은 레벨은 마지막 레벨의 수치를 쓰고, 값이 없는 자리는 -로 채운다', () => {
  expect(skillDescriptionAt(SKILL, 5)).toEqual({
    level: 2,
    cooldown: null,
    mp: null,
    effect: '공격력 : 2,000.2500%, 크기 : -'
  })
})

it('수치 표가 없으면 null이다', () => {
  expect(skillDescriptionAt({ ...SKILL, levels: [] }, 1)).toBeNull()
})

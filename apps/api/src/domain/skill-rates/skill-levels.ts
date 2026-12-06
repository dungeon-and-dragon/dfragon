import { isRecord } from '@dfragon/lib/utils/shape-check'
import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import type { ScoreEngineInput } from '@dfragon/server-core/domain/score/index.js'
import { z } from 'zod'
import { records } from '#domain/equipment-simulation/index.js'

export interface SkillLevelChange {
  readonly skillId: string
  /** 0이면 배우지 않은 것으로 본다. */
  readonly level: number
}

const STYLE_LISTS = ['active', 'passive'] as const

type StyleList = (typeof STYLE_LISTS)[number]

const learnedSkill = z.object({
  name: z.string(),
  type: z.enum(STYLE_LISTS),
  requiredLevel: z.number()
})

type Style = Record<StyleList, CharacterPayload[]>

type StyledSkill = Readonly<{ skill: CharacterPayload; style: CharacterPayload }>

function styledSkillOf(skillStyle: CharacterPayload): StyledSkill | null {
  const { skill } = skillStyle

  if (!isRecord(skill) || !isRecord(skill.style)) {
    return null
  }

  const { style } = skill

  if (!STYLE_LISTS.every((list) => Array.isArray(style[list]))) {
    return null
  }

  return { skill, style }
}

function changedList(
  entries: readonly CharacterPayload[],
  levels: ReadonlyMap<string, number>
): CharacterPayload[] {
  return entries.flatMap((entry) => {
    const level = typeof entry.skillId === 'string' ? levels.get(entry.skillId) : undefined

    if (level === undefined) {
      return [entry]
    }

    if (level === 0) {
      return []
    }

    return [{ ...entry, level }]
  })
}

/**
 * 바꾼 스킬 레벨을 Neople skill style 응답에 적용한 캐릭터를 만든다. 배운 스킬은 레벨만 바꾸고 0이면 빼며, 배우지 않은 스킬은
 * 스킬 상세의 종류에 맞는 목록 끝에 더한다. skill style 목록이 없거나, 더할 스킬의 상세에서 이름, 종류, 습득 레벨을 읽지 못하면
 * null이다.
 */
export function leveledCharacter(
  character: ScoreEngineInput,
  changes: readonly SkillLevelChange[],
  skills: Readonly<Record<string, CharacterPayload>>
): ScoreEngineInput | null {
  const styled = styledSkillOf(character.skill_style)

  if (styled === null) {
    return null
  }

  const { skill, style } = styled
  const levels = new Map(changes.map(({ skillId, level }) => [skillId, level]))
  const active = changedList(records(style.active), levels)
  const passive = changedList(records(style.passive), levels)
  const changed: Style = { active, passive }
  const learned = new Set(
    STYLE_LISTS.flatMap((list) => records(style[list])).map(({ skillId }) => skillId)
  )

  for (const { skillId, level } of changes) {
    if (level === 0 || learned.has(skillId)) {
      continue
    }

    const detail = learnedSkill.safeParse(skills[skillId])

    if (!detail.success) {
      return null
    }

    const { name, type, requiredLevel } = detail.data
    changed[type].push({ skillId, name, level, requiredLevel })
  }

  const skillStyle = {
    ...character.skill_style,
    skill: { ...skill, style: { ...style, ...changed } }
  }

  return { ...character, skill_style: skillStyle }
}

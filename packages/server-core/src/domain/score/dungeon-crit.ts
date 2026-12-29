import { z } from 'zod'
import type { ScoreEngineInput } from './input.js'
import { findStat, statusRows } from './status-rows.js'

type Crit = { physical: number; magical: number }

const chanceLine = /^(?:(물리|마법)\s*)?크리티컬\s*확률\s*증가[량율]?\s*:\s*\{value(\d+)\}\s*%/u

const critOption = z.object({ desc: z.string(), values: z.array(z.unknown()) })
const critIncrease = z.union([z.number(), z.string().transform(Number)]).pipe(z.number().positive())

function optionCrit(option: unknown): Crit | null {
  const parsed = critOption.safeParse(option)

  if (!parsed.success) {
    return null
  }

  const bonus = { physical: 0, magical: 0 }

  for (const line of parsed.data.desc.split('\n')) {
    const match = chanceLine.exec(line.trim())

    if (!match) {
      continue
    }

    const raw = parsed.data.values[Number(match[2]) - 1]
    const increase = critIncrease.safeParse(raw)

    if (!increase.success) {
      continue
    }

    if (match[1] !== '마법') {
      bonus.physical += increase.data
    }

    if (match[1] !== '물리') {
      bonus.magical += increase.data
    }
  }

  if (bonus.physical === 0 && bonus.magical === 0) {
    return null
  }

  return bonus
}

const chaserCritByLevel = [47, 48, 48.9, 49.9, 50.9, 51.8, 52.8, 53.8, 54.8, 55.7, 56.7]

function bothCrit(increase: number): Crit {
  return { physical: increase, magical: increase }
}

// 스킬 트리에는 레벨만 있다. 버프 강화에 등록되지 않은 스킬은 레벨별 증가량을 아는 경우만 더한다.
function learnedCrit(name: string, level: number): Crit | null {
  switch (name) {
    case '광적인 믿음':
      return { physical: level, magical: 0 }
    case '데스 바이 리볼버':
      return { physical: 10, magical: 0 }
    case '류심 강': {
      const physical = level + 4

      return { physical, magical: 0 }
    }
    case '윌 드라이버': {
      const physical = 5 + level * 1.5

      return { physical, magical: 0 }
    }
    case '큐브 오브 마테리얼리즘': {
      const physical = 5 + level * 0.5

      return { physical, magical: 0 }
    }
    case '마창 해방': {
      const physical = level + 10

      return { physical, magical: 0 }
    }
    case '오버드라이브': {
      const physical = level + 5

      return { physical, magical: 0 }
    }
    case '다크니스':
    case '증폭':
      return { physical: 0, magical: level }
    case '코어 프렉시스': {
      const magical = 10 + level * 0.5

      return { physical: 0, magical }
    }
    case '살의의 파동':
      return bothCrit(10 + level * 0.5)
    case '신검합일':
      return bothCrit(level * 2)
    case '암살자의 마음가짐':
      return bothCrit(10 + (level - 1) * 1.1)
    case '여행자의 직감':
      return bothCrit(10 + level)
    case '체이서': {
      const increase = chaserCritByLevel[level - 1]

      if (increase == null) {
        return null
      }

      return bothCrit(increase)
    }
    default:
      return null
  }
}

const skillInfo = z.object({
  name: z.string().optional().catch(undefined),
  skillId: z.unknown().optional(),
  option: z.unknown().optional()
})

const registeredSkill = z.object({ buff: z.object({ skillInfo }) })
const skillLevel = z.object({ level: z.number().positive() })

// 버프 강화 장비, 아바타, 크리쳐에 같은 스킬이 반복된다. 명시된 효과 하나를 레벨 추산보다 우선한다.
function registeredCrit(input: ScoreEngineInput) {
  const sections = [input.buff_equip_equipment, input.buff_equip_avatar, input.buff_equip_creature]
  const infos = sections.flatMap(({ skill }) => {
    const parsed = registeredSkill.safeParse(skill)

    if (!parsed.success) {
      return []
    }

    return [parsed.data.buff.skillInfo]
  })

  for (const info of infos) {
    const bonus = optionCrit(info.option)

    if (bonus) {
      return { info, bonus }
    }
  }

  for (const info of infos) {
    const option = skillLevel.safeParse(info.option)

    if (!option.success || !info.name) {
      continue
    }

    const bonus = learnedCrit(info.name, option.data.level)

    if (bonus) {
      return { info, bonus }
    }
  }

  return null
}

const learnedSkill = skillLevel.extend({ name: z.string(), skillId: z.unknown().optional() })
const skillList = z.array(learnedSkill.nullable().catch(null)).catch([])
const skillTree = z.object({ style: z.object({ active: skillList, passive: skillList }) })

function skillBonus(input: ScoreEngineInput) {
  const enhancement = registeredCrit(input)
  const registered = enhancement?.info
  const bonus = enhancement?.bonus ?? { physical: 0, magical: 0 }
  const tree = skillTree.safeParse(input.skill_style.skill)

  if (!tree.success) {
    return bonus
  }

  const { active, passive } = tree.data.style

  for (const list of [active, passive]) {
    for (const learned of list) {
      if (
        !learned ||
        learned.name === registered?.name ||
        (registered?.skillId && learned.skillId === registered.skillId)
      ) {
        continue
      }

      const extra = learnedCrit(learned.name, learned.level)

      if (extra) {
        bonus.physical += extra.physical
        bonus.magical += extra.magical
      }
    }
  }

  return bonus
}

export function dungeonCrit(input: ScoreEngineInput) {
  const stats = statusRows.safeParse(input.status.status)

  if (!stats.success) {
    return null
  }

  const bonus = skillBonus(input)
  const rows = stats.data

  function total(name: string, increase: number) {
    const town = findStat(rows, name)

    if (!town) {
      return null
    }

    return Math.round((town.value + increase) * 100) / 100
  }

  const physical = total('물리 크리티컬', bonus.physical)
  const magical = total('마법 크리티컬', bonus.magical)

  return { physical, magical }
}

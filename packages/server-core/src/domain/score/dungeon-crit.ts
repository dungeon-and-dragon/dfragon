import { isFiniteNumber, isRecord } from '@dfragon/lib/utils/shape-check'
import type { ScoreEngineInput } from './input.js'

type Crit = { physical: number; magical: number }

const chanceLine = /^(?:(물리|마법)\s*)?크리티컬\s*확률\s*증가[량율]?\s*:\s*\{value(\d+)\}\s*%/u

function optionCrit(option: unknown): Crit | null {
  if (!isRecord(option) || typeof option.desc !== 'string' || !Array.isArray(option.values)) {
    return null
  }

  const bonus = { physical: 0, magical: 0 }

  for (const line of option.desc.split('\n')) {
    const match = chanceLine.exec(line.trim())

    if (!match) {
      continue
    }

    const raw = option.values[Number(match[2]) - 1]
    const value = typeof raw === 'string' ? Number(raw) : raw

    if (!isFiniteNumber(value) || value <= 0) {
      continue
    }

    if (match[1] !== '마법') {
      bonus.physical += value
    }

    if (match[1] !== '물리') {
      bonus.magical += value
    }
  }

  if (bonus.physical === 0 && bonus.magical === 0) {
    return null
  }

  return bonus
}

// 스킬 트리에는 레벨만 있다. 버프 강화에 등록되지 않은 스킬은 레벨별 증가량을 아는 경우만 더한다.
function learnedCrit(name: unknown, level: unknown): Crit | null {
  if (!isFiniteNumber(level) || level <= 0) {
    return null
  }

  switch (name) {
    case '광적인 믿음':
      return { physical: level, magical: 0 }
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
    case '살의의 파동':
      return { physical: level, magical: level }
    case '신검합일': {
      const increase = level * 2

      return { physical: increase, magical: increase }
    }
    default:
      return null
  }
}

function skillBonus(input: ScoreEngineInput) {
  const skill = input.buff_equip_equipment.skill
  const info = isRecord(skill) && isRecord(skill.buff) ? skill.buff.skillInfo : null
  const registered = isRecord(info) ? info : null
  const option = registered?.option
  const bonus = optionCrit(option) ??
    learnedCrit(registered?.name, isRecord(option) ? option.level : null) ?? {
      physical: 0,
      magical: 0
    }
  const tree = input.skill_style.skill

  if (!isRecord(tree) || !isRecord(tree.style)) {
    return bonus
  }

  for (const list of [tree.style.active, tree.style.passive]) {
    if (!Array.isArray(list)) {
      continue
    }

    for (const learned of list) {
      if (
        !isRecord(learned) ||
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
  const stats = input.status.status

  if (!Array.isArray(stats)) {
    return null
  }

  const bonus = skillBonus(input)
  const rows = stats.filter(isRecord)

  function total(name: string, increase: number) {
    const town = rows.find((row) => row.name === name)?.value

    if (!isFiniteNumber(town)) {
      return null
    }

    return Math.round((town + increase) * 100) / 100
  }

  const physical = total('물리 크리티컬', bonus.physical)
  const magical = total('마법 크리티컬', bonus.magical)

  return { physical, magical }
}

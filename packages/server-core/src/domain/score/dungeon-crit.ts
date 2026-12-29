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

const chaserCritByLevel = [47, 48, 48.9, 49.9, 50.9, 51.8, 52.8, 53.8, 54.8, 55.7, 56.7]

function bothCrit(increase: number): Crit {
  return { physical: increase, magical: increase }
}

// 스킬 트리에는 레벨만 있다. 버프 강화에 등록되지 않은 스킬은 레벨별 증가량을 아는 경우만 더한다.
function learnedCrit(name: unknown, level: unknown): Crit | null {
  if (!isFiniteNumber(level) || level <= 0) {
    return null
  }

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

// 버프 강화 장비, 아바타, 크리쳐에 같은 스킬이 반복된다. 명시된 효과 하나를 레벨 추산보다 우선한다.
function registeredCrit(input: ScoreEngineInput) {
  const sections = [input.buff_equip_equipment, input.buff_equip_avatar, input.buff_equip_creature]
  const infos = sections
    .map(({ skill }) => {
      if (!isRecord(skill) || !isRecord(skill.buff)) {
        return null
      }

      return skill.buff.skillInfo
    })
    .filter(isRecord)

  for (const info of infos) {
    const bonus = optionCrit(info.option)

    if (bonus) {
      return { info, bonus }
    }
  }

  for (const info of infos) {
    const level = isRecord(info.option) ? info.option.level : null
    const bonus = learnedCrit(info.name, level)

    if (bonus) {
      return { info, bonus }
    }
  }

  return null
}

function skillBonus(input: ScoreEngineInput) {
  const enhancement = registeredCrit(input)
  const registered = enhancement?.info
  const bonus = enhancement?.bonus ?? { physical: 0, magical: 0 }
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

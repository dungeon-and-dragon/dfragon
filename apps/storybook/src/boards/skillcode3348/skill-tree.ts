import {
  type EnhancementRow,
  type EvolutionRow,
  type SkillUpgradeBoard,
  type SkillWindow,
  type SkillWindowIcon,
  skillEvolutionBranchesOf
} from '#entities/catalog'
import { storySkillWindowCatalog } from '#pages/character/api/character.fixture'

export const CODE_A = 'SAMPLE-A-115'
export const CODE_B = 'SAMPLE-B-115'
export const CODE_LEGACY_B = 'SAMPLE-OLD-115'
export const CODE_MISMATCH_B = 'SAMPLE-C-115'
export const CODE_UNAWAKENED = 'SAMPLE-A-UNAWAKENED'
export const CODE_LEVEL_105 = 'SAMPLE-A-105'
export const CODE_INVALID = 'SAMPLE-ERROR'

const marks: SkillWindow['marks'] = {
  evolution: ['./boards/ffe62b7353da.png', './boards/8cb1d43db5cb.png'],
  enhancement: ['./boards/b6bca15d7bf1.png', './boards/4e92cb625f55.png']
}

const levels = [null, 1, 15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 75, 80, 85, 95, 100]
const rows = levels.map((requiredLevel, row) => ({ requiredLevel, row }))
const { skills } = storySkillWindowCatalog.job

function skill(
  skillId: number,
  name: string,
  x: number,
  y: number,
  row: number,
  col: number,
  level: number
): SkillWindowIcon {
  const kind = skillId === 1 ? 'passive' : 'active'
  const evolution = evolutions[skillId]
  const evolutionNames: SkillWindowIcon['evolutionNames'] = evolution
    ? [evolution[0].name, evolution[1].name]
    : null
  const enhanceable = [6, 10, 12, 14, 15, 16].includes(skillId)

  return {
    skillId,
    name,
    icon: { sprite: './boards/skills-priest.png', x, y },
    row,
    col,
    level,
    learned: level > 0,
    kind,
    requiredLevel: levels[row],
    maxLevel: 115,
    evolution: null,
    enhancement: null,
    evolutionNames,
    enhanceable
  }
}

function branches(first: string, second: string): EvolutionRow['branches'] {
  return [
    { type: 1, name: first, basicExplain: [[{ text: '범위 증가', tone: 'default' }]], explain: [] },
    {
      type: 2,
      name: second,
      basicExplain: [[{ text: '시전 시간 감소', tone: 'default' }]],
      explain: []
    }
  ]
}

function fixtureBranches(skillId: number): EvolutionRow['branches'] {
  const pair = skillEvolutionBranchesOf(storySkillWindowCatalog, skillId)
  if (!pair) {
    throw new Error('스킬 개화 정보 없음')
  }

  return pair
}

const evolutions: Record<number, EvolutionRow['branches']> = {
  9: fixtureBranches(3),
  11: branches('정화의 불씨', '불꽃의 심판'),
  12: fixtureBranches(4),
  14: branches('신성한 심판', '천벌'),
  15: branches('불의 수레바퀴', '정화의 차륜')
}

const baseIcons = [
  skill(1, skills[1].name, 140, 196, 0, 0, 115),
  skill(2, '강습', 28, 0, 1, 2, 1),
  skill(3, '플레게의 화염병', 84, 56, 2, 4, 10),
  skill(4, '징벌의 일격', 140, 56, 3, 2, 12),
  skill(5, '플레게의 정수', 168, 56, 3, 6, 1),
  { ...skill(6, skills[5].name, 196, 56, 4, 4, 20), enhancement: 1 },
  skill(7, skills[6].name, 224, 56, 4, 8, 10),
  skill(8, '심판의 일격', 252, 56, 5, 2, 0),
  { ...skill(9, skills[3].name, 280, 56, 6, 4, 46), evolution: 1 },
  skill(10, '즉결심판', 308, 56, 6, 8, 36),
  { ...skill(11, '정화의 불꽃', 28, 84, 7, 6, 43), evolution: 2 },
  { ...skill(12, skills[4].name, 364, 56, 8, 2, 41), evolution: 1, enhancement: 1 },
  skill(13, '화형', 420, 56, 9, 4, 15),
  { ...skill(14, '신벌', 224, 140, 10, 6, 33), evolution: 1, enhancement: 1 },
  { ...skill(15, '차륜형', 252, 140, 11, 2, 28), evolution: 2, enhancement: 2 },
  { ...skill(16, '척결의 역십자', 392, 168, 12, 4, 26), enhancement: 1 },
  skill(17, '무간업화 : 멸악참수', 420, 168, 13, 6, 23),
  skill(18, '불지옥', 280, 140, 14, 4, 9),
  skill(19, '성염의 쇄도', 168, 224, 15, 2, 16),
  skill(20, '역죄단멸', 196, 224, 16, 4, 7)
] satisfies SkillWindowIcon[]

export const treeA: SkillWindow = { icons: baseIcons, rows, marks }

export const treeB: SkillWindow = {
  rows,
  marks,
  icons: baseIcons.map((icon) => {
    switch (icon.skillId) {
      case 3:
        return { ...icon, level: 13 }
      case 4:
        return { ...icon, level: 10 }
      case 5:
        return { ...icon, learned: false, level: 0 }
      case 6:
        return { ...icon, enhancement: null }
      case 8:
        return { ...icon, learned: true, level: 8 }
      case 9:
        return { ...icon, evolution: 2 }
      case 10:
        return { ...icon, enhancement: 1 }
      case 12:
        return { ...icon, enhancement: 2 }
      default:
        return icon
    }
  })
}

export const treeLegacyB: SkillWindow = {
  rows,
  marks,
  icons: treeB.icons.map((icon) => ({
    ...icon,
    evolution: null,
    enhancement: null
  }))
}

export const treeUnawakened: SkillWindow = {
  rows,
  marks,
  icons: baseIcons.map((icon) => {
    if (icon.skillId === 19 || icon.skillId === 20) {
      return { ...icon, learned: false, level: 0, evolution: null, enhancement: null }
    }

    return { ...icon, evolution: null, enhancement: null }
  })
}

export const treeLevel105: SkillWindow = {
  rows,
  marks,
  icons: baseIcons.map((icon) => {
    if (icon.skillId === 1) {
      return { ...icon, level: 105 }
    }

    if (icon.learned && icon.level !== null && icon.level > 5) {
      return { ...icon, level: icon.level - 3 }
    }

    return icon
  })
}

export function upgradesOf(tree: SkillWindow): SkillUpgradeBoard {
  const board: SkillUpgradeBoard = {
    marks: tree.marks,
    evolutions: tree.icons.flatMap((icon): EvolutionRow[] =>
      icon.evolution !== null
        ? [{ ...icon, picked: icon.evolution, branches: evolutions[icon.skillId] }]
        : []
    ),
    enhancements: tree.icons.flatMap((icon): EnhancementRow[] =>
      icon.enhancement !== null
        ? [{ ...icon, picked: icon.enhancement, branches: [{ type: 1 }, { type: 2 }] }]
        : []
    )
  }

  return board
}

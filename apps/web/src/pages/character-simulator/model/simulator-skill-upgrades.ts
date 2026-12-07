import {
  type EnhancementRow,
  type EvolutionRow,
  type SkillMarks,
  type SkillStyle,
  type SkillWindow,
  type SkillWindowCatalog,
  skillUpgradeCandidatesOf,
  skillUpgradesOf,
  type UpgradeType
} from '#entities/catalog'
import type { JobSkill } from '#pages/character-simulator/api/useSkillRatesSimulation'
import type { SavedSkillUpgrades, SkillUpgradeChange, SkillUpgradeChanges } from './simulator-draft'
import { apiSkillIdsByName } from './simulator-skill-levels'

export type UpgradeKind = keyof SkillMarks

/** picked는 바꾼 뒤의 갈래이고, original은 캐릭터가 고른 갈래다. */
export type SimulatorUpgradeRow = (EvolutionRow | EnhancementRow) &
  Readonly<{ original: UpgradeType | null }>

export type SimulatorUpgradeGroup = Readonly<{
  rows: readonly SimulatorUpgradeRow[]
  count: number
  limit: number
}>

export type SimulatorSkillUpgrades = Readonly<
  { marks: SkillMarks } & Record<UpgradeKind, SimulatorUpgradeGroup>
>

// 저장된 캐릭터 10만 명의 스킬 스타일에서 가장 많이 고른 수다(2026-12-08).
const UPGRADE_LIMITS: Readonly<Record<UpgradeKind, number>> = { evolution: 5, enhancement: 3 }

function pickedAfter(
  original: UpgradeType | null,
  saved: UpgradeType | 0 | undefined
): UpgradeType | null {
  if (saved === undefined) {
    return original
  }

  if (saved === 0) {
    return null
  }

  return saved
}

function upgradeGroupOf(
  kind: UpgradeKind,
  candidates: readonly (EvolutionRow | EnhancementRow)[],
  style: SkillStyle,
  saved: SavedSkillUpgrades
): SimulatorUpgradeGroup {
  const rows = candidates.map((row) => {
    const original = row.picked
    const picked = pickedAfter(original, saved[row.skillId])

    return { ...row, original, picked }
  })

  // 스킬 창 묶음에 없는 스킬의 개화, 강화도 한도를 차지하므로 캐릭터가 고른 수에서 바뀐 만큼만 더하고 뺀다.
  const originalCount = skillUpgradesOf(style, kind).filter(({ name }) => name !== null).length
  const added = rows.filter(({ original, picked }) => original === null && picked !== null).length
  const removed = rows.filter(({ original, picked }) => original !== null && picked === null).length
  const count = originalCount + added - removed
  const limit = UPGRADE_LIMITS[kind]

  return { rows, count, limit }
}

export function simulatorSkillUpgradesOf(
  catalog: SkillWindowCatalog,
  character: Readonly<{ jobGrowName: string | null }>,
  style: SkillStyle,
  saved: SkillUpgradeChanges
): SimulatorSkillUpgrades | null {
  const candidates = skillUpgradeCandidatesOf(catalog, character, style)

  if (candidates === null) {
    return null
  }

  const { marks, evolutions, enhancements } = candidates
  const evolution = upgradeGroupOf('evolution', evolutions, style, saved.evolution)
  const enhancement = upgradeGroupOf('enhancement', enhancements, style, saved.enhancement)

  return { marks, evolution, enhancement }
}

export function isUpgradeBlocked(
  { count, limit }: SimulatorUpgradeGroup,
  { picked }: SimulatorUpgradeRow,
  level: number
): boolean {
  return picked === null && (count >= limit || level === 0)
}

export function skillUpgradesAfter(
  saved: SkillUpgradeChanges,
  kind: UpgradeKind,
  { skillId, picked, original }: SimulatorUpgradeRow,
  type: UpgradeType
): SkillUpgradeChanges {
  const next = picked === type ? null : type
  const { [skillId]: _previous, ...others } = saved[kind]
  const changed = next === original ? others : { ...others, [skillId]: next ?? 0 }

  return { ...saved, [kind]: changed }
}

export type SkillUpgradeRequest = Readonly<
  Record<'skillEvolutions' | 'skillEnhancements', readonly SkillUpgradeChange[]>
>

function requestChangesOf(
  { rows }: SimulatorUpgradeGroup,
  apiIdByName: ReturnType<typeof apiSkillIdsByName>
): SkillUpgradeChange[] {
  return rows.flatMap(({ name, picked, original }) => {
    const skillId = apiIdByName.get(name)

    if (picked === original || skillId == null) {
      return []
    }

    return [{ skillId, type: picked }]
  })
}

/** 바꾼 것이 없는 쪽은 키를 두지 않아, 이 필드를 모르는 옛 API도 다른 변경은 계산하게 한다. */
export function skillUpgradeRequestOf(
  { evolution, enhancement }: SimulatorSkillUpgrades,
  style: SkillStyle,
  jobSkills: readonly JobSkill[]
): Partial<SkillUpgradeRequest> {
  const apiIdByName = apiSkillIdsByName(style, jobSkills)
  const skillEvolutions = requestChangesOf(evolution, apiIdByName)
  const skillEnhancements = requestChangesOf(enhancement, apiIdByName)
  const evolutionFields = skillEvolutions.length > 0 ? { skillEvolutions } : {}
  const enhancementFields = skillEnhancements.length > 0 ? { skillEnhancements } : {}

  return { ...evolutionFields, ...enhancementFields }
}

export function upgradedSkillWindowOf(
  skillWindow: SkillWindow,
  upgrades: SimulatorSkillUpgrades
): SkillWindow {
  const evolutions = new Map(upgrades.evolution.rows.map((row) => [row.skillId, row.picked]))
  const enhancements = new Map(upgrades.enhancement.rows.map((row) => [row.skillId, row.picked]))
  const icons = skillWindow.icons.map((icon) => {
    const evolution = evolutions.get(icon.skillId) ?? null
    const enhancement = enhancements.get(icon.skillId) ?? null

    return { ...icon, evolution, enhancement }
  })

  return { ...skillWindow, icons }
}

export function upgradeRowOf(
  { rows }: SimulatorUpgradeGroup,
  skillName: string
): SimulatorUpgradeRow | undefined {
  return rows.find(({ name }) => name === skillName)
}

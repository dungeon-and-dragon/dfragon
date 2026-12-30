import {
  type DecodedSkillCode,
  type SkillTreeDiff,
  type SkillWindowCatalog,
  skillTreeDiffOf
} from '#entities/catalog'
import { type SkillView, skillViewOf } from './skill-view'

export const ONBOARDING_JOB_NAME = '귀검사(남)'

const CHARACTER_LEVEL = 115
const FINAL_AWAKENING = 3
const QUICK_SLOT_COUNT = 14
const MAX_EVOLUTION_PICKS = 5
const MAX_ENHANCEMENT_PICKS = 3

type ComparedDiff = Extract<SkillTreeDiff, { status: 'compared' }>

export type OnboardingSample = Readonly<{
  first: SkillView
  second: SkillView
  diff: ComparedDiff
}>

function buildDecodedPair(
  catalog: SkillWindowCatalog
): readonly [DecodedSkillCode, DecodedSkillCode] | null {
  const advancement =
    catalog.job.advancements.find((item) => item.growtype === 1 && item.slots.length > 0) ??
    catalog.job.advancements.find((item) => item.growtype > 0 && item.slots.length > 0)
  if (!advancement || catalog.totalSp === undefined) {
    return null
  }

  const levelCaps = advancement.levelCaps ?? {}
  const baseLevels = advancement.baseLevels ?? {}
  const learnedIds: number[] = []
  const evolutionIds: number[] = []
  const enhancementIds: number[] = []

  for (const { skillId } of advancement.slots) {
    const skill = catalog.job.skills[skillId]
    if (!skill) {
      continue
    }

    const cap = levelCaps[skillId] ?? 0
    if (cap > 0 && !learnedIds.includes(skillId)) {
      learnedIds.push(skillId)
    }

    if (skill.evolution && !evolutionIds.includes(skillId)) {
      evolutionIds.push(skillId)
    }

    if (skill.enhancement !== undefined && !enhancementIds.includes(skillId)) {
      enhancementIds.push(skillId)
    }
  }

  if (learnedIds.length === 0) {
    return null
  }

  const adjustable = learnedIds.filter((id) => {
    const cap = levelCaps[id] ?? 0
    const base = baseLevels[id] ?? 0

    return cap - base >= 2
  })
  const diffPool = adjustable.length > 0 ? adjustable : learnedIds
  const raisedId = diffPool[0]
  const onlyAId = diffPool[1]
  const onlyBId = diffPool[2]
  const loweredId = diffPool[3]

  const skillsA: { id: number; level: number }[] = []
  const skillsB: { id: number; level: number }[] = []

  for (const id of learnedIds) {
    const cap = levelCaps[id] ?? 1
    const base = baseLevels[id] ?? 0
    const stepped = Math.max(base + 1, cap - Math.min(5, Math.max(1, Math.floor((cap - base) / 2))))

    if (id === raisedId) {
      skillsA.push({ id, level: stepped })
      skillsB.push({ id, level: cap })
      continue
    }

    if (id === onlyAId) {
      skillsA.push({ id, level: cap })
      skillsB.push({ id, level: base })
      continue
    }

    if (id === onlyBId) {
      skillsA.push({ id, level: base })
      skillsB.push({ id, level: cap })
      continue
    }

    if (id === loweredId) {
      skillsA.push({ id, level: cap })
      skillsB.push({ id, level: stepped })
      continue
    }

    skillsA.push({ id, level: cap })
    skillsB.push({ id, level: cap })
  }

  const pickedEvolutions = evolutionIds.slice(0, MAX_EVOLUTION_PICKS)
  const evolutionsA = pickedEvolutions.map((skillId) => ({ skillId, type: 1 as const }))
  const evolutionsB = pickedEvolutions.map((skillId, index) => ({
    skillId,
    type: index === 0 || index === 2 ? (2 as const) : (1 as const)
  }))

  const enhancementSource = enhancementIds.length > 0 ? enhancementIds : pickedEvolutions
  const pickedEnhancements = enhancementSource.slice(0, MAX_ENHANCEMENT_PICKS)
  const enhancementsA = pickedEnhancements.map((skillId) => ({ skillId, type: 1 as const }))
  const enhancementsB = pickedEnhancements.map((skillId, index) => ({
    skillId,
    type: index === 0 ? (2 as const) : (1 as const)
  }))

  const shared = {
    version: 6,
    jobCode: 0,
    jobId: catalog.job.jobId,
    growtype: advancement.growtype,
    awakening: FINAL_AWAKENING,
    level: CHARACTER_LEVEL,
    totalSp: catalog.totalSp,
    hasMasterContract: true,
    isArena: false,
    quickSlots: Array<number | null>(QUICK_SLOT_COUNT).fill(null),
    chains: null
  }

  return [
    { ...shared, skills: skillsA, evolutions: evolutionsA, enhancements: enhancementsA },
    { ...shared, skills: skillsB, evolutions: evolutionsB, enhancements: enhancementsB }
  ]
}

export function onboardingSampleOf(catalog: SkillWindowCatalog | null): OnboardingSample | null {
  if (!catalog) {
    return null
  }

  const pair = buildDecodedPair(catalog)
  if (!pair) {
    return null
  }

  const [decodedA, decodedB] = pair
  const first = skillViewOf(
    { status: 'loaded', text: '', code: '', decoded: decodedA, character: undefined },
    catalog
  )
  const second = skillViewOf(
    { status: 'loaded', text: '', code: '', decoded: decodedB, character: undefined },
    catalog
  )
  if (!first || !second) {
    return null
  }

  const diff = skillTreeDiffOf(first.tree, second.tree)
  if (diff.status !== 'compared' || diff.levels === null) {
    return null
  }

  return { first, second, diff }
}

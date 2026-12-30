import type { NormalizedSkillTree, SkillTreeChain } from './skill-code'
import type { UpgradeType } from './skill-window'

export type SkillLevelChange = Readonly<{
  skillId: number
  kind: 'added' | 'removed' | 'raised' | 'lowered'
  before: number
  after: number
  spDelta: number
}>

export type SkillUpgradeChange = Readonly<{
  skillId: number
  before: UpgradeType | null
  after: UpgradeType | null
}>

export type SkillSlotChange = Readonly<{
  index: number
  before: number | null
  after: number | null
}>

export type SkillChainChange = Readonly<{
  index: number
  before: SkillTreeChain | null
  after: SkillTreeChain | null
}>

// null이면 해당 항목을 비교할 수 없고 빈 배열이면 차이가 없다.
export type SkillTreeDiff =
  | Readonly<{ status: 'incompatible'; reason: 'job' | 'advancement' }>
  | Readonly<{
      status: 'compared'
      levels: readonly SkillLevelChange[] | null
      unavailableSkillIds: readonly number[]
      spDelta: number | null
      evolutions: readonly SkillUpgradeChange[] | null
      enhancements: readonly SkillUpgradeChange[] | null
      quickSlots: readonly SkillSlotChange[] | null
      chains: readonly SkillChainChange[] | null
    }>

function changeKind(before: number, after: number): SkillLevelChange['kind'] {
  if (before === 0) {
    return 'added'
  }

  if (after === 0) {
    return 'removed'
  }

  if (after > before) {
    return 'raised'
  }

  return 'lowered'
}

function upgradeChanges(
  before: NormalizedSkillTree['evolutions'],
  after: NormalizedSkillTree['evolutions'],
  unavailable: Set<number>
): SkillUpgradeChange[] | null {
  if (before === null || after === null) {
    return null
  }

  const changes: SkillUpgradeChange[] = []
  for (const skillId of new Set([...before.keys(), ...after.keys()])) {
    const from = before.get(skillId) ?? null
    const to = after.get(skillId) ?? null
    if (from !== to && !unavailable.has(skillId)) {
      changes.push({ skillId, before: from, after: to })
    }
  }

  return changes
}

function slotChanges(
  before: NormalizedSkillTree['quickSlots'],
  after: NormalizedSkillTree['quickSlots']
): SkillSlotChange[] | null {
  if (before === null || after === null) {
    return null
  }

  return before.flatMap((id, index) =>
    id === after[index] ? [] : [{ index, before: id, after: after[index] }]
  )
}

function chainChanges(
  before: NormalizedSkillTree['chains'],
  after: NormalizedSkillTree['chains']
): SkillChainChange[] | null {
  if (before === null || after === null) {
    return null
  }

  const changes: SkillChainChange[] = []
  for (let index = 0; index < Math.max(before.length, after.length); index += 1) {
    const from = before[index] ?? null
    const to = after[index] ?? null
    if (
      from === null ||
      to === null ||
      from.resetTimeMs !== to.resetTimeMs ||
      from.slots.some((id, slot) => id !== to.slots[slot])
    ) {
      changes.push({ index, before: from, after: to })
    }
  }

  return changes
}

export function skillTreeDiffOf(
  before: NormalizedSkillTree,
  after: NormalizedSkillTree
): SkillTreeDiff {
  if (before.catalog.job.jobId !== after.catalog.job.jobId) {
    return { status: 'incompatible', reason: 'job' }
  }

  if (before.advancement.growtype !== after.advancement.growtype) {
    return { status: 'incompatible', reason: 'advancement' }
  }

  const quickSlots = slotChanges(before.quickSlots, after.quickSlots)
  if (before.unavailableReason !== null || after.unavailableReason !== null) {
    return {
      status: 'compared',
      levels: null,
      unavailableSkillIds: [],
      spDelta: null,
      evolutions: null,
      enhancements: null,
      quickSlots,
      chains: null
    }
  }

  const unavailable = new Set<number>()
  const levels: SkillLevelChange[] = []
  let totalCostChange = 0
  const ids = new Set([
    ...before.skills.keys(),
    ...after.skills.keys(),
    ...(before.evolutions?.keys() ?? []),
    ...(after.evolutions?.keys() ?? []),
    ...(before.enhancements?.keys() ?? []),
    ...(after.enhancements?.keys() ?? [])
  ])
  for (const skillId of ids) {
    const from = before.skills.get(skillId)
    const to = after.skills.get(skillId)
    if (from?.level == null || to?.level == null || from.spentSp === null || to.spentSp === null) {
      unavailable.add(skillId)
      continue
    }

    const cost = to.spentSp - from.spentSp
    totalCostChange += cost
    if (from.level !== to.level) {
      const kind = changeKind(from.level, to.level)
      levels.push({ skillId, kind, before: from.level, after: to.level, spDelta: cost })
    }
  }

  const complete =
    unavailable.size === 0 &&
    before.unmatchedSkills.length === 0 &&
    after.unmatchedSkills.length === 0

  const spDelta = complete ? totalCostChange : null

  return {
    status: 'compared',
    levels,
    unavailableSkillIds: [...unavailable],
    spDelta,
    evolutions: upgradeChanges(before.evolutions, after.evolutions, unavailable),
    enhancements: upgradeChanges(before.enhancements, after.enhancements, unavailable),
    quickSlots,
    chains: chainChanges(before.chains, after.chains)
  }
}

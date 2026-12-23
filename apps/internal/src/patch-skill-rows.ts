import { skillWindowAdvancementOf } from '@dfragon/lib/skill-window'
import type { PatchSkill, SkillWindowJob } from '#ops-api/ops-schemas'

export type SkillIconImage = Readonly<{ sprite: string; x: number; y: number }>

export type SkillArt = Readonly<{ icon: SkillIconImage; requiredLevel: number | null }>

export type PatchSkillRow = PatchSkill & Readonly<{ art: SkillArt | null }>

export function skillArtsOf(
  job: SkillWindowJob,
  jobGrowName: string
): ReadonlyMap<string, SkillArt> {
  const advancement = skillWindowAdvancementOf(job.jobName, job.advancements, jobGrowName)
  const arts = new Map<string, SkillArt>()

  for (const { skillId } of advancement?.slots ?? []) {
    const skill = job.skills[skillId]

    if (skill === undefined) {
      continue
    }

    const icon = { sprite: job.sprite, ...skill.icon }
    arts.set(skill.name, { icon, requiredLevel: skill.requiredLevel })
  }

  return arts
}

export function changeTenthsOf({
  before,
  after
}: Readonly<{ before: number; after: number }>): number {
  return Math.round(after * 10) - Math.round(before * 10)
}

export function patchSkillRowsOf(
  skills: readonly PatchSkill[],
  arts: ReadonlyMap<string, SkillArt>
): readonly PatchSkillRow[] {
  return skills.map((skill) => {
    const art = arts.get(skill.name) ?? null

    return { ...skill, art }
  })
}

// 증감이 같은 행은 웹 표처럼 습득 레벨이 높은 스킬을 먼저 두고, 습득 레벨도 같으면 운영 app이 준 이름 순을 지킨다.
export function comparePatchSkillChanges(left: PatchSkillRow, right: PatchSkillRow): number {
  const changeOrder = changeTenthsOf(left) - changeTenthsOf(right)

  if (changeOrder !== 0) {
    return changeOrder
  }

  const leftLevel = left.art?.requiredLevel ?? 0
  const rightLevel = right.art?.requiredLevel ?? 0

  return leftLevel - rightLevel
}

import type { PatchSkillVisibility } from '@dfragon/lib/patch-skills'
import type { DatabaseClient } from './client.js'

export type PatchSkillGrow = {
  jobId: string
  jobGrowId: string
}

export type PatchSkillVisibilityChange = PatchSkillGrow & {
  skillName: string
  shown: boolean
}

export async function readPatchSkillVisibility(
  client: DatabaseClient,
  { jobId, jobGrowId }: PatchSkillGrow
): Promise<PatchSkillVisibility> {
  const rows = await client.patchSkillVisibility.findMany({
    where: { jobId, jobGrowId },
    orderBy: { skillName: 'asc' }
  })
  const hidden = rows.filter(({ shown }) => !shown).map(({ skillName }) => skillName)
  const shown = rows.filter((row) => row.shown).map(({ skillName }) => skillName)

  return { hidden, shown }
}

export async function setPatchSkillVisibility(
  client: DatabaseClient,
  { jobId, jobGrowId, skillName, shown }: PatchSkillVisibilityChange
): Promise<void> {
  const updatedAt = new Date()

  await client.patchSkillVisibility.upsert({
    where: { jobId_jobGrowId_skillName: { jobId, jobGrowId, skillName } },
    create: { jobId, jobGrowId, skillName, shown, updatedAt },
    update: { shown, updatedAt }
  })
}

export async function resetPatchSkillVisibility(
  client: DatabaseClient,
  { jobId, jobGrowId, skillName }: PatchSkillGrow & { skillName: string }
): Promise<void> {
  await client.patchSkillVisibility.deleteMany({ where: { jobId, jobGrowId, skillName } })
}

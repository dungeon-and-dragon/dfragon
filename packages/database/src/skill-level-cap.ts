import type { DatabaseClient } from './client.js'
import type { PatchSkillGrow } from './patch-skill-visibility.js'

export type SkillLevelCap = {
  skillName: string
  maxLevel: number
}

export type SkillLevelCapChange = PatchSkillGrow & SkillLevelCap

export async function readSkillLevelCaps(
  client: DatabaseClient,
  { jobId, jobGrowId }: PatchSkillGrow
): Promise<SkillLevelCap[]> {
  const rows = await client.skillLevelCap.findMany({
    where: { jobId, jobGrowId },
    orderBy: { skillName: 'asc' }
  })

  return rows.map(({ skillName, maxLevel }) => ({ skillName, maxLevel }))
}

export async function setSkillLevelCap(
  client: DatabaseClient,
  { jobId, jobGrowId, skillName, maxLevel }: SkillLevelCapChange
): Promise<void> {
  const updatedAt = new Date()

  await client.skillLevelCap.upsert({
    where: { jobId_jobGrowId_skillName: { jobId, jobGrowId, skillName } },
    create: { jobId, jobGrowId, skillName, maxLevel, updatedAt },
    update: { maxLevel, updatedAt }
  })
}

export async function resetSkillLevelCap(
  client: DatabaseClient,
  { jobId, jobGrowId, skillName }: PatchSkillGrow & { skillName: string }
): Promise<void> {
  await client.skillLevelCap.deleteMany({ where: { jobId, jobGrowId, skillName } })
}

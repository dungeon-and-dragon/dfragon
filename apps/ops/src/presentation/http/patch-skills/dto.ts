import { MALE_CRUSADER_JOB } from '@dfragon/lib'
import { z } from 'zod'
import type { PatchSkillList } from '#application/patch-skills/index.js'

// Neople 직업, 전직 id는 32자리 소문자 hex다.
const NEOPLE_ID_PATTERN = /^[0-9a-f]{32}$/

const neopleId = z.string().regex(NEOPLE_ID_PATTERN)

function isMaleCrusader({ jobId, jobGrowId }: { jobId: string; jobGrowId: string }): boolean {
  return jobId === MALE_CRUSADER_JOB.jobId && jobGrowId === MALE_CRUSADER_JOB.jobGrowId
}

export const skillListQuery = z
  .object({
    jobId: neopleId,
    jobGrowId: neopleId,
    role: z.enum(['dealer', 'buffer']).optional()
  })
  .strict()
  .refine((query) => query.role === undefined || isMaleCrusader(query))

export type SkillListQuery = z.infer<typeof skillListQuery>

export const visibilityBody = z
  .object({
    jobId: neopleId,
    jobGrowId: neopleId,
    skillName: z.string().min(1),
    shown: z.boolean()
  })
  .strict()

export type VisibilityBody = z.infer<typeof visibilityBody>

export const levelCapBody = z
  .object({
    jobId: neopleId,
    jobGrowId: neopleId,
    skillName: z.string().min(1),
    maxLevel: z.number().int().positive().nullable()
  })
  .strict()

export type PatchSkillListResponse = PatchSkillList

export function toPatchSkillListResponse({
  sampleSizes,
  skills
}: PatchSkillList): PatchSkillListResponse {
  return { sampleSizes, skills }
}

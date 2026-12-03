import { MALE_CRUSADER_JOB } from '@dfragon/lib'
import { z } from 'zod'
import type { CharacterCardRole } from './character'
import { formatJobName } from '#entities/character/lib/job-format'

export const maleCrusaderRoleSchema = z.enum(['dealer', 'buffer'])

export type MaleCrusaderRole = z.infer<typeof maleCrusaderRoleSchema>

export { MALE_CRUSADER_JOB }

// API가 딜러로 판정하는 스킬이다. 딜러 표본에서는 늘 100%, 버퍼 표본에서는 늘 0%라 채택률을 보이지 않는다.
export const MALE_CRUSADER_DEALER_SKILL = '용기의 은총'

export const MALE_CRUSADER_ROLE_LABELS: Readonly<Record<MaleCrusaderRole, string>> = {
  dealer: '딜러',
  buffer: '버퍼'
}

const MALE_PRIEST = '프리스트(남)'
const CRUSADER = '크루세이더'

type JobNames = Readonly<{ jobName: string | null; jobGrowName: string | null }>

export function isMaleCrusaderJob(job: Readonly<{ jobId?: string; jobGrowId?: string }>): boolean {
  return job.jobId === MALE_CRUSADER_JOB.jobId && job.jobGrowId === MALE_CRUSADER_JOB.jobGrowId
}

export function maleCrusaderRoleOf(
  { jobName, jobGrowName }: JobNames,
  role: CharacterCardRole | null
): MaleCrusaderRole | null {
  const isMaleCrusader =
    jobName === MALE_PRIEST && jobGrowName !== null && formatJobName(jobGrowName) === CRUSADER
  if (!isMaleCrusader || (role !== 'dealer' && role !== 'buffer')) {
    return null
  }

  return role
}

export function withMaleCrusaderRole(name: string, role: MaleCrusaderRole | null): string {
  if (role === null) {
    return name
  }

  return `${name}(${MALE_CRUSADER_ROLE_LABELS[role]})`
}

import type { NeopleClient } from '@dfragon/neople'
import type { FetchSkillDetail } from '#application/skill-rates/ports.js'

export function createNeopleSkillDetail(neople: Pick<NeopleClient, 'skill'>): FetchSkillDetail {
  return (jobId, skillId) => neople.skill(jobId, skillId)
}

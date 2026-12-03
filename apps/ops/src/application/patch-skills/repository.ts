import type {
  JobSkillAdoption,
  PatchSkillGrow,
  PatchSkillVisibilityChange,
  SkillAdoptionDateQuery
} from '@dfragon/database'
import type { PatchSkillVisibility } from '@dfragon/lib/patch-skills'

export type PatchSkillKey = Omit<PatchSkillVisibilityChange, 'shown'>

export interface PatchSkillRepository {
  readAdoption(query: SkillAdoptionDateQuery): Promise<JobSkillAdoption | null>
  readVisibility(grow: PatchSkillGrow): Promise<PatchSkillVisibility>
  setVisibility(change: PatchSkillVisibilityChange): Promise<void>
  resetVisibility(skill: PatchSkillKey): Promise<void>
}

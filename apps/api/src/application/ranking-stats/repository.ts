import type {
  CharacterStatsSnapshot,
  EquipmentAdoptionDateQuery,
  FameRankingFilter,
  ItemAdoption,
  JobSkillAdoptionQuery,
  JobSkillAdoptionSnapshot,
  PatchSkillGrow,
  SetAdoption,
  SetAdoptionQuery,
  SkillAdoptionDateQuery,
  SkillLevelCap,
  RankedStoredCharacter
} from '@dfragon/database'
import type { PatchSkillVisibility } from '@dfragon/lib/patch-skills'

export interface RankingStatsRepository {
  readFameRanking(
    filter: FameRankingFilter,
    limit: number,
    offset: number
  ): Promise<RankedStoredCharacter[]>
  countFameRanking(filter: FameRankingFilter): Promise<number>
  readCharacterStatsSnapshot(): Promise<CharacterStatsSnapshot | null>
  readJobSkillAdoptionSnapshot(job: JobSkillAdoptionQuery): Promise<JobSkillAdoptionSnapshot | null>
  readSkillAdoptionDateSnapshot(
    query: SkillAdoptionDateQuery
  ): Promise<JobSkillAdoptionSnapshot | null>
  readSetAdoption(query: SetAdoptionQuery): Promise<SetAdoption>
  readItemAdoption(query: SetAdoptionQuery): Promise<ItemAdoption>
  readSetAdoptionDateSnapshot(query: EquipmentAdoptionDateQuery): Promise<SetAdoption>
  readItemAdoptionDateSnapshot(query: EquipmentAdoptionDateQuery): Promise<ItemAdoption>
  readPatchSkillVisibility(grow: PatchSkillGrow): Promise<PatchSkillVisibility>
  readSkillLevelCaps(grow: PatchSkillGrow): Promise<SkillLevelCap[]>
}

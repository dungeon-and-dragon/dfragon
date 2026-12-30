import type {
  StatsSetting,
  EquipmentAdoptionDateQuery,
  FameRankingFilter,
  ItemAdoption,
  JobSkillAdoptionQuery,
  JobSkillAdoptionSnapshot,
  PatchSkillGrow,
  SearchFilterKey,
  SetAdoption,
  SetAdoptionQuery,
  SkillAdoptionDateQuery,
  SkillLevelCap,
  RankedStoredCharacter
} from '@dfragon/database'
import type { PatchSkillVisibility } from '@dfragon/lib/patch-skills'

export interface RankingStatsRepository {
  readStatsSetting(): Promise<StatsSetting>
  readFameRanking(
    filter: FameRankingFilter,
    limit: number,
    offset: number
  ): Promise<RankedStoredCharacter[]>
  countFameRanking(filter: FameRankingFilter): Promise<number>
  readJobSkillAdoptionSnapshot(job: JobSkillAdoptionQuery): Promise<JobSkillAdoptionSnapshot | null>
  readSkillAdoptionDateSnapshot(
    query: SkillAdoptionDateQuery
  ): Promise<JobSkillAdoptionSnapshot | null>
  readSetAdoption(query: SetAdoptionQuery): Promise<SetAdoption>
  readShownSearchFilters(): Promise<SearchFilterKey[]>
  readItemAdoption(query: SetAdoptionQuery): Promise<ItemAdoption>
  readSetAdoptionDateSnapshot(query: EquipmentAdoptionDateQuery): Promise<SetAdoption>
  readItemAdoptionDateSnapshot(query: EquipmentAdoptionDateQuery): Promise<ItemAdoption>
  readPatchSkillVisibility(grow: PatchSkillGrow): Promise<PatchSkillVisibility>
  readSkillLevelCaps(grow: PatchSkillGrow): Promise<SkillLevelCap[]>
}

import {
  type DatabaseClient,
  type StatsSetting,
  readStatsSetting,
  type EquipmentAdoptionDateQuery,
  type FameRankingFilter,
  type ItemAdoption,
  type JobSkillAdoptionQuery,
  type JobSkillAdoptionSnapshot,
  type PatchSkillGrow,
  type SearchFilterKey,
  type SetAdoption,
  type SetAdoptionQuery,
  type SkillAdoptionDateQuery,
  type SkillLevelCap,
  type RankedStoredCharacter,
  countFameRanking,
  readFameRanking,
  readItemAdoption,
  readItemAdoptionDateSnapshot,
  readJobSkillAdoptionSnapshot,
  readPatchSkillVisibility,
  readSetAdoption,
  readSetAdoptionDateSnapshot,
  readShownSearchFilters,
  readSkillAdoptionDateSnapshot,
  readSkillLevelCaps
} from '@dfragon/database'
import type { PatchSkillVisibility } from '@dfragon/lib/patch-skills'
import type { RankingStatsRepository } from '#application/ranking-stats/repository.js'

export class DatabaseRankingStatsRepository implements RankingStatsRepository {
  constructor(private readonly client: DatabaseClient) {}

  readStatsSetting(): Promise<StatsSetting> {
    return readStatsSetting(this.client)
  }

  readFameRanking(
    filter: FameRankingFilter,
    limit: number,
    offset: number
  ): Promise<RankedStoredCharacter[]> {
    return readFameRanking(this.client, filter, limit, offset)
  }

  countFameRanking(filter: FameRankingFilter): Promise<number> {
    return countFameRanking(this.client, filter)
  }

  readJobSkillAdoptionSnapshot(
    job: JobSkillAdoptionQuery
  ): Promise<JobSkillAdoptionSnapshot | null> {
    return readJobSkillAdoptionSnapshot(this.client, job)
  }

  readSkillAdoptionDateSnapshot(
    query: SkillAdoptionDateQuery
  ): Promise<JobSkillAdoptionSnapshot | null> {
    return readSkillAdoptionDateSnapshot(this.client, query)
  }

  readSetAdoption(query: SetAdoptionQuery): Promise<SetAdoption> {
    return readSetAdoption(this.client, query)
  }

  readShownSearchFilters(): Promise<SearchFilterKey[]> {
    return readShownSearchFilters(this.client)
  }

  readItemAdoption(query: SetAdoptionQuery): Promise<ItemAdoption> {
    return readItemAdoption(this.client, query)
  }

  readSetAdoptionDateSnapshot(query: EquipmentAdoptionDateQuery): Promise<SetAdoption> {
    return readSetAdoptionDateSnapshot(this.client, query)
  }

  readItemAdoptionDateSnapshot(query: EquipmentAdoptionDateQuery): Promise<ItemAdoption> {
    return readItemAdoptionDateSnapshot(this.client, query)
  }

  readPatchSkillVisibility(grow: PatchSkillGrow): Promise<PatchSkillVisibility> {
    return readPatchSkillVisibility(this.client, grow)
  }

  readSkillLevelCaps(grow: PatchSkillGrow): Promise<SkillLevelCap[]> {
    return readSkillLevelCaps(this.client, grow)
  }
}

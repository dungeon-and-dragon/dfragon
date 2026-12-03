import {
  type CharacterSkillStyleHistorySource,
  type DatabaseClient,
  type EquipmentAdoptionSample,
  type JobSkillAdoption,
  type JobSkillAdoptionQuery,
  type SkillAdoptionDateSnapshots,
  type SkillAdoptionStyle,
  type SkillStyleSampleCharacter,
  type SkillStyleSampleJob,
  readEquipmentAdoptionSample,
  readFamedJobGrows,
  readSkillAdoptionOfStyles,
  readSkillStyleHistorySources,
  replaceSkillAdoptionDateSnapshots
} from '@dfragon/database'
import type { SkillAdoptionHistorySnapshotRepository } from '#application/ranking-stats/repository.js'

export class DatabaseSkillAdoptionHistorySnapshotRepository
  implements SkillAdoptionHistorySnapshotRepository
{
  constructor(private readonly client: DatabaseClient) {}

  readFamedJobGrows(): Promise<SkillStyleSampleJob[]> {
    return readFamedJobGrows(this.client)
  }

  // 장비 채택률 날짜 저장과 같은 활성 표본이다.
  readSample(
    query: JobSkillAdoptionQuery,
    options: { topCount: number }
  ): Promise<EquipmentAdoptionSample> {
    return readEquipmentAdoptionSample(this.client, query, options)
  }

  readSources(
    characters: readonly SkillStyleSampleCharacter[],
    options: { observedBefore: Date }
  ): Promise<CharacterSkillStyleHistorySource[]> {
    return readSkillStyleHistorySources(this.client, characters, options)
  }

  readAdoptionOfStyles(
    styles: readonly SkillAdoptionStyle[]
  ): Promise<Omit<JobSkillAdoption, 'minFame'>> {
    return readSkillAdoptionOfStyles(this.client, styles)
  }

  replaceSnapshots(snapshots: SkillAdoptionDateSnapshots): Promise<void> {
    return replaceSkillAdoptionDateSnapshots(this.client, snapshots)
  }
}

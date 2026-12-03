import {
  type DatabaseClient,
  type EquipmentAdoptionDateSnapshots,
  type EquipmentAdoptionSample,
  type EquipmentAdoptionSections,
  type JobSkillAdoptionQuery,
  type SkillStyleSampleCharacter,
  type SkillStyleSampleJob,
  readEquipmentAdoptionSample,
  readEquipmentAdoptionSections,
  readFamedJobGrows,
  replaceEquipmentAdoptionDateSnapshots
} from '@dfragon/database'
import type { EquipmentAdoptionSnapshotRepository } from '#application/ranking-stats/repository.js'

export class DatabaseEquipmentAdoptionSnapshotRepository
  implements EquipmentAdoptionSnapshotRepository
{
  constructor(private readonly client: DatabaseClient) {}

  readFamedJobGrows(): Promise<SkillStyleSampleJob[]> {
    return readFamedJobGrows(this.client)
  }

  readSample(
    query: JobSkillAdoptionQuery,
    options: { refetchedFrom?: Date; topCount: number }
  ): Promise<EquipmentAdoptionSample> {
    return readEquipmentAdoptionSample(this.client, query, options)
  }

  readSections(
    characters: readonly SkillStyleSampleCharacter[],
    options: { observedBefore?: Date }
  ): Promise<EquipmentAdoptionSections[]> {
    return readEquipmentAdoptionSections(this.client, characters, options)
  }

  replaceSnapshots(snapshots: EquipmentAdoptionDateSnapshots): Promise<void> {
    return replaceEquipmentAdoptionDateSnapshots(this.client, snapshots)
  }
}

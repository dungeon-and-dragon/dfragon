import { type DatabaseClient, replaceLabCandidateWearCounts } from '@dfragon/database'
import type { LabCandidateWearCountRepository } from '#application/lab-candidates/repository.js'

export class DatabaseLabCandidateWearCountRepository implements LabCandidateWearCountRepository {
  constructor(private readonly client: DatabaseClient) {}

  replaceWearCounts(computedAt: Date): Promise<number> {
    return replaceLabCandidateWearCounts(this.client, computedAt)
  }
}

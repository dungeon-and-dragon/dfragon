import type { SearchFilterChange, SearchFilterChoice } from '@dfragon/database'
import { OpsFailure } from '#domain/failure.js'
import type { SearchFilterRepository } from './repository.js'

export class SearchFilterService {
  constructor(private readonly repository: SearchFilterRepository) {}

  read(): Promise<SearchFilterChoice[]> {
    return this.repository.read()
  }

  async change(change: SearchFilterChange): Promise<SearchFilterChange> {
    const changed = await this.repository.change(change)

    if (changed === null) {
      throw new OpsFailure('request')
    }

    return changed
  }
}

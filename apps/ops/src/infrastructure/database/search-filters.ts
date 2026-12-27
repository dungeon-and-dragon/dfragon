import {
  type DatabaseClient,
  type SearchFilterChange,
  changeSearchFilterVisibility,
  readSearchFilterChoices
} from '@dfragon/database'
import type { SearchFilterRepository } from '#application/search-filters/repository.js'

export class DatabaseSearchFilterRepository implements SearchFilterRepository {
  constructor(private readonly client: DatabaseClient) {}

  read() {
    return readSearchFilterChoices(this.client)
  }

  change(change: SearchFilterChange) {
    return changeSearchFilterVisibility(this.client, change)
  }
}

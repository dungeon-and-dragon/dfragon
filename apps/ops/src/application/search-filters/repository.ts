import type { SearchFilterChange, SearchFilterChoice } from '@dfragon/database'

export interface SearchFilterRepository {
  read(): Promise<SearchFilterChoice[]>
  change(change: SearchFilterChange): Promise<SearchFilterChange | null>
}

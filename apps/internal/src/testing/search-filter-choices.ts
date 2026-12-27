import type { SearchFilterChoice } from '#ops-api/ops-schemas'

export function searchFilterChoice(
  choice: Pick<SearchFilterChoice, 'kind' | 'id' | 'name'> & Partial<SearchFilterChoice>
): SearchFilterChoice {
  return {
    option: null,
    slotId: null,
    typeDetail: null,
    rarity: null,
    level: null,
    count: 0,
    shown: false,
    ...choice
  }
}

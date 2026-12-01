import type { ItemDictionaryEntry } from '@dfragon/database'

export interface ItemDictionaryRepository {
  read(itemIds: readonly string[]): Promise<ItemDictionaryEntry[]>
  readUnlistedItemIds(itemIds: readonly string[]): Promise<string[]>
  record(entries: readonly ItemDictionaryEntry[]): Promise<void>
}

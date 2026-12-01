import {
  type DatabaseClient,
  type ItemDictionaryEntry,
  readItemDictionary,
  readUnlistedItemIds,
  recordItemDictionary
} from '@dfragon/database'
import type { ItemDictionaryRepository } from '#application/item-dictionary/repository.js'

export class DatabaseItemDictionaryRepository implements ItemDictionaryRepository {
  constructor(private readonly client: DatabaseClient) {}

  read(itemIds: readonly string[]): Promise<ItemDictionaryEntry[]> {
    return readItemDictionary(this.client, itemIds)
  }

  readUnlistedItemIds(itemIds: readonly string[]): Promise<string[]> {
    return readUnlistedItemIds(this.client, itemIds)
  }

  record(entries: readonly ItemDictionaryEntry[]): Promise<void> {
    return recordItemDictionary(this.client, entries)
  }
}

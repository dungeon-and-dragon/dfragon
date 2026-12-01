import type { ItemDictionaryService } from '#application/item-dictionary/index.js'
import {
  type StoredTimeline,
  type TimelineInputs,
  storedTimelineItemIds,
  toStoredTimeline
} from '#domain/character-timeline/index.js'

export type TimelineItemDictionary = Pick<ItemDictionaryService, 'lookup'>

// 갯수로 둘 획득은 서약 등급과 장비 레벨을 사전에서 정하므로, 저장하기 전에 이번에 받은 itemId를 채운다.
export async function lookupStoredTimeline(
  inputs: TimelineInputs,
  itemDictionary: TimelineItemDictionary
): Promise<StoredTimeline> {
  const dictionary = await itemDictionary.lookup(storedTimelineItemIds(inputs.items))

  return toStoredTimeline(inputs, dictionary)
}

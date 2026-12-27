import type { RecordNeopleCall } from './call-counter.js'
import {
  NEOPLE_CHARACTER_SECTIONS,
  type NeopleCharacterSection,
  auctionByItemIdSchema,
  auctionSchema,
  auctionSoldSchema,
  characterBasicSchema,
  characterSearchSchema,
  characterSectionSchemas,
  itemSearchSchema,
  itemShopSchema,
  multiItemsSchema,
  skillSchema,
  timelinePageSchema
} from './schemas.js'
import {
  type FetchTransport,
  type NeopleMaintenanceGuard,
  type ScheduleNeopleRequest,
  type Transport,
  createTransport
} from './transport.js'

export const NEOPLE_ORIGIN = 'https://api.neople.co.kr'

export interface NeopleCharacterIdentity {
  characterId: string
  serverId: string
}

export interface CharacterSearchQuery {
  characterName: string
  limit: number
  wordType: 'full' | 'match'
}

export interface AuctionQuery {
  itemName: string
  wordType: 'match' | 'front'
  sort: 'unitPrice:asc'
  limit: number
}

export interface AuctionSoldQuery {
  itemId: string
  limit: number
}

export interface AuctionByItemIdQuery {
  itemId: string
  sort: 'unitPrice:asc'
  limit: number
}

export interface ItemSearchQuery {
  itemName: string
  wordType: 'match'
  limit: number
}

// Neople이 다음 페이지에도 첫 요청의 limit, code와 기간을 적용하므로 `next`만 보낸다.
export type CharacterTimelineQuery =
  | { limit: number; code: string; startDate: string; endDate: string }
  | { next: string }

export interface NeopleTestDependencies {
  fetch?: FetchTransport
  origin?: string
  maintenance?: NeopleMaintenanceGuard
  schedule?: ScheduleNeopleRequest
  recordCall?: RecordNeopleCall
}

function characterPath({ serverId, characterId }: NeopleCharacterIdentity): string {
  return `/df/servers/${encodeURIComponent(serverId)}/characters/${encodeURIComponent(characterId)}`
}

function makeClient(transport: Transport) {
  return {
    searchCharacters: (serverId: string, query: CharacterSearchQuery) =>
      transport.get(
        'searchCharacters',
        `/df/servers/${encodeURIComponent(serverId)}/characters`,
        characterSearchSchema,
        { searchParams: { ...query } }
      ),
    character: (
      identity: NeopleCharacterIdentity,
      section: NeopleCharacterSection,
      signal: AbortSignal
    ) =>
      transport.get(
        'character',
        `${characterPath(identity)}${NEOPLE_CHARACTER_SECTIONS[section].path}`,
        characterSectionSchemas[section],
        { signal }
      ),
    characterBasic: (identity: NeopleCharacterIdentity) =>
      transport.get('characterBasic', characterPath(identity), characterBasicSchema),
    characterTimeline: (identity: NeopleCharacterIdentity, query: CharacterTimelineQuery) =>
      transport.get(
        'characterTimeline',
        `${characterPath(identity)}/timeline`,
        timelinePageSchema,
        {
          searchParams: { ...query }
        }
      ),
    multiItems: (itemIds: readonly string[], signal?: AbortSignal) =>
      transport.get('multiItems', '/df/multi/items', multiItemsSchema, {
        signal,
        searchParams: { itemIds: itemIds.join(',') }
      }),
    searchItems: (query: ItemSearchQuery) =>
      transport.get('searchItems', '/df/items', itemSearchSchema, { searchParams: { ...query } }),
    itemShop: (itemId: string, signal: AbortSignal) =>
      transport.get('itemShop', `/df/items/${encodeURIComponent(itemId)}/shop`, itemShopSchema, {
        signal
      }),
    auction: (query: AuctionQuery) =>
      transport.get('auction', '/df/auction', auctionSchema, { searchParams: { ...query } }),
    auctionByItemId: (query: AuctionByItemIdQuery) =>
      transport.get('auction', '/df/auction', auctionByItemIdSchema(query.itemId), {
        searchParams: { ...query }
      }),
    auctionSold: (query: AuctionSoldQuery) =>
      transport.get('auctionSold', '/df/auction-sold', auctionSoldSchema(query.itemId), {
        searchParams: { ...query }
      }),
    skill: (jobId: string, skillId: string) =>
      transport.get(
        'skill',
        `/df/skills/${encodeURIComponent(jobId)}/${encodeURIComponent(skillId)}`,
        skillSchema
      )
  }
}

export type NeopleClient = ReturnType<typeof makeClient>

export function createNeopleClient(
  apiKey: string,
  recordCall?: RecordNeopleCall,
  schedule?: ScheduleNeopleRequest,
  maintenance?: NeopleMaintenanceGuard
): NeopleClient {
  return makeClient(
    createTransport(apiKey, { origin: NEOPLE_ORIGIN, recordCall, schedule, maintenance })
  )
}

export function createNeopleClientForTest(
  apiKey: string,
  deps: NeopleTestDependencies
): NeopleClient {
  return makeClient(createTransport(apiKey, { origin: NEOPLE_ORIGIN, ...deps }))
}

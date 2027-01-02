import type { z } from 'zod'
import { createJsonRequest } from '#shared/api/json-request'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import {
  adventureAffiliationSchema,
  publicAdventureSchema
} from '#entities/adventure-guild/model/adventure-guild'
import { publicAdventureWeeklySchema } from '#entities/adventure-guild/model/adventure-weekly'

const request = createJsonRequest(dfragonHttp, API_BASE_URL)

export function requestPublicAdventure(adventureId: string, signal?: AbortSignal) {
  return request(
    `/public/adventures/${encodeURIComponent(adventureId)}/characters`,
    publicAdventureSchema,
    { signal, plainNotFoundCode: 'ADVENTURE_NOT_FOUND' }
  )
}

export function requestPublicAdventureByName(adventureName: string, signal: AbortSignal) {
  return request(
    `/public/adventures/by-name/${encodeURIComponent(adventureName)}`,
    adventureAffiliationSchema.refine((result) => result.adventureName === adventureName),
    { signal, details: false, notFoundCode: 'ADVENTURE_NOT_FOUND' }
  )
}

export function requestPublicAdventureWeekly(adventureId: string, signal: AbortSignal) {
  return request(
    `/public/adventures/${encodeURIComponent(adventureId)}/weekly`,
    publicAdventureWeeklySchema.refine((result) => result.adventureId === adventureId),
    { signal, plainNotFoundCode: 'ADVENTURE_NOT_FOUND' }
  )
}

export function requestPublicAdventureRefresh<Schema extends z.ZodType>(
  adventureId: string,
  schema: Schema,
  { method, signal }: { method?: 'post'; signal?: AbortSignal } = {}
) {
  return request(`/public/adventures/${encodeURIComponent(adventureId)}/refresh`, schema, {
    method,
    signal,
    ...(method === 'post' && { json: {} })
  })
}

export function requestAdventureAffiliation(
  serverId: string,
  characterId: string,
  signal: AbortSignal
) {
  return request(
    `/public/adventures/by-character/${encodeURIComponent(serverId)}/${encodeURIComponent(characterId)}`,
    adventureAffiliationSchema,
    { signal, plainNotFoundCode: 'ADVENTURE_NOT_FOUND' }
  )
}

export function adventureAffiliationKey(serverId: string, characterId: string) {
  return ['adventure-affiliation', serverId, characterId] as const
}

export function publicAdventureByNameKey(adventureName: string) {
  return ['adventure-search', adventureName] as const
}

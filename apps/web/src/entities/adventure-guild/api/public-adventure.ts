import { createJsonRequest } from '#shared/api/json-request'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import {
  adventureAffiliationSchema,
  publicAdventureSchema
} from '#entities/adventure-guild/model/adventure-guild'

const request = createJsonRequest(dfragonHttp, API_BASE_URL)

export function requestPublicAdventure(adventureId: string, signal?: AbortSignal) {
  return request(
    `/public/adventures/${encodeURIComponent(adventureId)}/characters`,
    publicAdventureSchema,
    { signal }
  )
}

export function requestAdventureAffiliation(
  serverId: string,
  characterId: string,
  signal: AbortSignal
) {
  return request(
    `/public/adventures/by-character/${encodeURIComponent(serverId)}/${encodeURIComponent(characterId)}`,
    adventureAffiliationSchema,
    { signal }
  )
}

export function adventureAffiliationKey(serverId: string, characterId: string) {
  return ['adventure-affiliation', serverId, characterId] as const
}

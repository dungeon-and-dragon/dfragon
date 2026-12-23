import { createJsonRequest } from '#shared/api/json-request'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import { publicAdventureSchema } from '#entities/adventure-guild/model/adventure-guild'

const request = createJsonRequest(dfragonHttp, API_BASE_URL)

export function requestPublicAdventure(adventureId: string, signal?: AbortSignal) {
  return request(
    `/public/adventures/${encodeURIComponent(adventureId)}/characters`,
    publicAdventureSchema,
    { signal }
  )
}

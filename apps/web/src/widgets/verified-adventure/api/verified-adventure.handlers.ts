import { http, HttpResponse } from 'msw'
import type { OwnedAdventure } from '#entities/account'
import { API_BASE_URL } from '#shared/api/dfragon-api'

const profile = { id: '1', username: 'profile1', displayName: '프로필1', avatarUrl: null }
export const ownedCharactersUrl = `${API_BASE_URL}/account/adventures/:adventureId/characters`
const first: OwnedAdventure = {
  adventureId: '31',
  adventureName: '모험단1',
  alias: null,
  color: 'blue',
  needsVerification: false,
  defaultVisible: true
}
const second = { ...first, adventureId: '32', adventureName: '모험단2' }
const expired = { ...first, adventureId: '33', adventureName: '모험단3', needsVerification: true }

function owned(adventures: OwnedAdventure[]) {
  return http.get(`${API_BASE_URL}/account/adventures`, () => HttpResponse.json({ adventures }))
}

const guest = http.get(`${API_BASE_URL}/auth/session`, () => HttpResponse.json({ account: null }))
const member = http.get(`${API_BASE_URL}/auth/session`, () =>
  HttpResponse.json({ account: profile })
)
const unlinked = owned([])
const reverify = owned([expired])
const single = owned([first])
const secondOnly = owned([second])
const multiple = owned([expired, first, second])

export const adventureHandlers = { guest, member, unlinked, reverify, single, secondOnly, multiple }

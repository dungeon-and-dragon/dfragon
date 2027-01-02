import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import type { RankedStoredCharacter } from '@dfragon/database'
import type { AdventureGuildRepository } from '../src/application/adventure-guild/repository.js'
import type { TimelineSyncRequestRepository } from '../src/application/character-timeline/repository.js'
import type { ApiHttpAppOptions } from '../src/runtime/api-app.js'

export const ownedAdventureId = 42n
export const ownedAccountId = 7n
export const ownedAdventurePath = `/account/adventures/${ownedAdventureId}`
const origin = 'https://dfragon.example'
const token = 'Q'.repeat(43)
const tokenHash = createHash('sha256').update(token).digest('base64url')
const unused = async (): Promise<never> => assert.fail('테스트 범위에 없는 계정 작업을 요청했다')

export function ownedAdventureOptions(
  repository: AdventureGuildRepository,
  timelineRequests?: TimelineSyncRequestRepository,
  legacyCharacters: (name: string) => Promise<RankedStoredCharacter[] | null> = async () => []
): Required<Pick<ApiHttpAppOptions, 'account' | 'adventureGuild' | 'adventureSettings'>> {
  return {
    adventureGuild: repository,
    account: {
      webOrigin: origin,
      discord: { authorizeUrl: () => assert.fail('Discord 요청'), fetchProfile: unused },
      repository: {
        refreshSession: async (hash, _now, _expiresAt, expectedId) => {
          if (
            hash === tokenHash &&
            (expectedId === undefined || expectedId === ownedAccountId.toString())
          ) {
            return {
              id: ownedAccountId,
              username: 'fixture',
              displayName: '합성 계정',
              avatarUrl: null
            }
          }

          return null
        },
        saveLoginRequest: unused,
        consumeLoginRequest: unused,
        loginExistingAccount: unused,
        savePendingSignup: unused,
        findPendingSignup: unused,
        cancelSignup: unused,
        completeSignup: unused,
        revokeSession: unused,
        deleteAccount: unused
      }
    },
    adventureSettings: {
      legacyCharacters,
      listOwned: unused,
      publicActivity: unused,
      publicCharacters: unused,
      publicLinkForCharacter: unused,
      publicLinkForName: unused,
      publicWeekly: unused,
      readPublicRefreshStatus: unused,
      requestPublicRefresh: unused,
      withOwned: async (accountId, adventureId, action) => {
        if (accountId !== ownedAccountId || adventureId !== ownedAdventureId) {
          return { kind: 'notFound' }
        }
        const result = await action({
          adventureId,
          adventureName: '합성 모험단',
          timelineRequests,
          repository,
          readCharacters: async () => {
            const characters = await repository.readAdventureCharacters(adventureId)

            const rows = characters.map((character) => ({
              ...character,
              visibility: 'public' as const,
              visible: true,
              weekly: true
            }))

            return { characters: rows, customOrder: false }
          }
        })

        return { kind: 'owned', result }
      },
      updateSettings: unused,
      updateCharacters: unused,
      reorder: unused,
      reorderCharacters: unused,
      unlink: unused
    }
  }
}

export function ownedFetch(url: URL, { method = 'GET' }: RequestInit = {}) {
  const headers = new Headers({
    Cookie: `__Host-dfragon-session=${token}`,
    Origin: origin,
    'X-DFragon-Account-Id': ownedAccountId.toString()
  })
  if (method === 'POST') {
    headers.set('Content-Type', 'application/json')

    return fetch(url, {
      method,
      headers,
      body: JSON.stringify({ accountId: ownedAccountId.toString() })
    })
  }

  return fetch(url, { method, headers })
}

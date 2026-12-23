import { createContext, use } from 'react'
import type { z } from 'zod'
import { accountRequest } from '#entities/account'
import { type Owner, ownedAdventurePath } from './owned-management'
import { requestAdventureJson } from './adventure-request'

type OwnerAccess = Owner & { adventureName: string; onError: (error: unknown) => void }
export const OwnedAdventureAccess = createContext<OwnerAccess | null>(null)

export function useOwnedAdventureAccess(): OwnerAccess | null {
  return use(OwnedAdventureAccess)
}

export function useAdventureRequest(): typeof requestAdventureJson {
  const access = useOwnedAdventureAccess()
  if (access === null) {
    return requestAdventureJson
  }
  const { accountId, adventureId, onError } = access

  return async <Schema extends z.ZodType>(
    _name: string,
    path: string,
    schema: Schema,
    { method, searchParams, signal }: Parameters<typeof requestAdventureJson>[3] = {}
  ): Promise<z.infer<Schema>> => {
    const query = new URLSearchParams(searchParams).toString()
    const url = `${ownedAdventurePath(adventureId)}${path}${query ? `?${query}` : ''}`
    try {
      return await accountRequest(url, schema, {
        accountId,
        signal,
        ...(method === 'post' && { json: { accountId } })
      })
    } catch (error) {
      if (!signal?.aborted) {
        onError(error)
      }
      throw error
    }
  }
}

import { createContext, use } from 'react'
import type { z } from 'zod'
import { accountRequest } from '#entities/account'
import { type Owner, ownedAdventurePath } from './owned-management'

type RequestAccess = Owner & { onError: (error: unknown) => void }
type OwnerAccess = RequestAccess & { adventureName: string }
export const OwnedAdventureAccess = createContext<OwnerAccess | null>(null)

type RequestOptions = {
  method?: 'post'
  searchParams?: Record<string, string>
  signal?: AbortSignal
}

export type AdventureRequest = <Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  options?: RequestOptions
) => Promise<z.infer<Schema>>

export function useOwnedAdventureAccess(): OwnerAccess | null {
  return use(OwnedAdventureAccess)
}

export function useAdventureRequest(): AdventureRequest {
  return createAdventureRequest(useOwnedAdventureAccess())
}

export function createAdventureRequest(access: RequestAccess | null): AdventureRequest {
  return async (path, schema, { method, searchParams, signal } = {}) => {
    if (access === null) {
      throw new Error('관리 권한이 있는 모험단을 찾지 못했습니다.')
    }
    const { accountId, adventureId, onError } = access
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

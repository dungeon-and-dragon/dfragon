import type { AccountMemberList } from '@dfragon/database'
import { z } from 'zod'

const PAGE_NUMBER_PATTERN = /^[0-9]+$/

export const memberPageQuery = z
  .tuple([z.string().regex(PAGE_NUMBER_PATTERN).transform(Number).pipe(z.int().positive())])
  .transform(([page]) => page)
  .default(1)

export function toMemberListResponse({ members, total }: AccountMemberList) {
  const memberResponses = members.map(({ id, displayName, username, adventureCount, joinedAt }) => {
    const memberId = String(id)
    const joinedAtIso = joinedAt.toISOString()

    return { id: memberId, displayName, username, adventureCount, joinedAt: joinedAtIso }
  })

  return { members: memberResponses, total }
}

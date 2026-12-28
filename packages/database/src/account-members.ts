import type { DatabaseClient } from './client.js'

export type AccountMember = {
  id: bigint
  displayName: string
  username: string
  adventureNames: string[]
  joinedAt: Date
}

export type AccountMemberList = {
  members: AccountMember[]
  total: number
}

export function readAccountMembers(
  client: DatabaseClient,
  page: number,
  pageSize: number
): Promise<AccountMemberList> {
  return client.$transaction(
    async (transaction) => {
      const total = await transaction.account.count()
      if (page > Math.ceil(total / pageSize)) {
        return { members: [], total }
      }

      const offset = (page - 1) * pageSize
      const rows = await transaction.account.findMany({
        select: {
          id: true,
          displayName: true,
          username: true,
          termsAcceptedAt: true,
          ownedAdventures: {
            select: { adventure: { select: { name: true } } },
            orderBy: { adventure: { name: 'asc' } }
          }
        },
        orderBy: { id: 'desc' },
        skip: offset,
        take: pageSize
      })

      const members = rows.map(
        ({ id, displayName, username, termsAcceptedAt, ownedAdventures }) => {
          const adventureNames = ownedAdventures.map(({ adventure }) => adventure.name)

          return { id, displayName, username, adventureNames, joinedAt: termsAcceptedAt }
        }
      )

      return { members, total }
    },
    { isolationLevel: 'RepeatableRead' }
  )
}

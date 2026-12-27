import { activeAdventureCharacter } from './adventure-guild.js'
import { Prisma } from './generated/prisma/client.js'
import type { DatabaseClient } from './client.js'

export type StoredCharacterSearchInput = {
  characterName: string
  /** `all`이면 모든 서버에서 찾는다. */
  serverId: string
  limit: number
}

export type StoredCharacterSearchRow = {
  serverId: string
  characterId: string
  characterName: string
  fame: number | null
  jobName: string | null
  jobGrowName: string | null
}

// 이름이 정확히 같은 캐릭터만 찾는다. 앞부분 일치(LIKE)는 이름 index를 쓰지 못해 characters 전체를 훑는다.
export function searchStoredCharacters(
  client: DatabaseClient,
  { characterName, serverId, limit }: StoredCharacterSearchInput
): Promise<StoredCharacterSearchRow[]> {
  const server = serverId === 'all' ? Prisma.empty : Prisma.sql`AND c.server_id = ${serverId}`

  return client.$queryRaw<StoredCharacterSearchRow[]>`
    SELECT c.server_id AS "serverId", c.character_id AS "characterId",
      c.character_name AS "characterName", c.fame, c.job_name AS "jobName", c.job_grow_name AS "jobGrowName"
    FROM characters c
    WHERE c.character_name = ${characterName} ${server} AND ${activeAdventureCharacter}
    LIMIT ${limit}`
}

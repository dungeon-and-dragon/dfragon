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
  const server = serverId === 'all' ? {} : { serverId }

  return client.character.findMany({
    where: { characterName, ...server },
    take: limit,
    select: {
      serverId: true,
      characterId: true,
      characterName: true,
      fame: true,
      jobName: true,
      jobGrowName: true
    }
  })
}

import type { CollectedCharacter } from './character-collection.js'
import type { DatabaseClient } from './client.js'

export async function reactivateCharacter(
  client: DatabaseClient,
  { serverId, characterId }: CollectedCharacter
): Promise<boolean> {
  const changed = await client.$executeRaw`
    UPDATE characters SET inactive_since = NULL
    WHERE server_id = ${serverId} AND character_id = ${characterId}
      AND inactive_since IS NOT NULL`

  return changed > 0
}

export async function recordCharacterActive(
  client: DatabaseClient,
  { serverId, characterId }: CollectedCharacter,
  lastActiveAt: Date
): Promise<void> {
  await client.$executeRaw`
    UPDATE characters
    SET last_active_at = GREATEST(last_active_at, ${lastActiveAt}::timestamptz),
      inactive_since = NULL
    WHERE server_id = ${serverId} AND character_id = ${characterId}`
}

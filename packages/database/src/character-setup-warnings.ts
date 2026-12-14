import type { DatabaseClient } from './client.js'

export type CharacterSetupWarningsInput = {
  serverId: string
  characterId: string
  observedAt: Date
  complete: boolean
  warnings: readonly Record<string, unknown>[]
}

export async function recordCharacterSetupWarnings(
  client: DatabaseClient,
  { serverId, characterId, observedAt, warnings, complete }: CharacterSetupWarningsInput
): Promise<void> {
  // 같은 상세를 다시 쓰더라도 누락된 아이템 상세가 채워져 판정이 끝난 경우에만 교체한다.
  await client.$executeRaw`
    INSERT INTO "character_setup_warnings" ("server_id", "character_id", "observed_at", "warnings")
    VALUES (${serverId}, ${characterId}, ${observedAt}, ${JSON.stringify(warnings)}::jsonb)
    ON CONFLICT ("server_id", "character_id") DO UPDATE SET
      "observed_at" = EXCLUDED."observed_at",
      "warnings" = EXCLUDED."warnings"
    WHERE "character_setup_warnings"."observed_at" < EXCLUDED."observed_at"
       OR (${complete} AND "character_setup_warnings"."observed_at" = EXCLUDED."observed_at")`
}

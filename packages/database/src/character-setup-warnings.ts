import type { DatabaseClient } from './client.js'
import { Prisma } from './generated/prisma/client.js'

export type CharacterSetupWarningsInput = {
  serverId: string
  characterId: string
  observedAt: Date
  complete: boolean
  warnings: readonly Record<string, unknown>[]
  checkedKinds?: readonly string[]
}

export async function recordCharacterSetupWarnings(
  client: DatabaseClient,
  {
    serverId,
    characterId,
    observedAt,
    warnings,
    complete,
    checkedKinds
  }: CharacterSetupWarningsInput
): Promise<void> {
  if (checkedKinds?.length === 0) {
    return
  }

  const checkedWarnings =
    checkedKinds !== undefined
      ? warnings.filter(({ kind }) => typeof kind === 'string' && checkedKinds.includes(kind))
      : warnings
  const updatedWarnings =
    checkedKinds !== undefined
      ? Prisma.sql`(
          SELECT COALESCE(jsonb_agg(warning.value ORDER BY warning.position), '[]'::jsonb)
          FROM jsonb_array_elements("character_setup_warnings"."warnings")
            WITH ORDINALITY AS warning(value, position)
          WHERE (${JSON.stringify(checkedKinds)}::jsonb ? (warning.value->>'kind')) IS NOT TRUE
        ) || EXCLUDED."warnings"`
      : Prisma.sql`EXCLUDED."warnings"`

  // 전체 저장은 같은 상세의 판정이 끝난 경우에만 다시 쓰고, 부분 저장은 확인한 종류만 병합한다.
  const replaceEqualObservation = complete || checkedKinds !== undefined
  await client.$executeRaw`
    INSERT INTO "character_setup_warnings" ("server_id", "character_id", "observed_at", "warnings")
    VALUES (${serverId}, ${characterId}, ${observedAt}, ${JSON.stringify(checkedWarnings)}::jsonb)
    ON CONFLICT ("server_id", "character_id") DO UPDATE SET
      "observed_at" = EXCLUDED."observed_at",
      "warnings" = ${updatedWarnings}
    WHERE "character_setup_warnings"."observed_at" < EXCLUDED."observed_at"
       OR (${replaceEqualObservation} AND "character_setup_warnings"."observed_at" = EXCLUDED."observed_at")`
}

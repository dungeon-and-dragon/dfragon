import type { DatabaseClient } from './client.js'

type Identity = { serverId: string; characterId: string }

type Equipment = {
  equipment: Record<string, unknown>
  fetchedAt: Date
}

export async function readEpicSoulEquipment(
  client: DatabaseClient,
  { serverId, characterId }: Identity
): Promise<Equipment | null> {
  // 명성이나 점수가 낮아 기록하지 않은 조회도 last_seen_at을 바꾸므로 장비 시각만 비교한다.
  const rows = await client.$queryRaw<Equipment[]>`
    SELECT jsonb_build_object('equipment', source.items) AS equipment, source.at AS "fetchedAt"
    FROM (
      SELECT equipment AS items, fetched_at AS at
      FROM character_epic_soul_equipment
      WHERE server_id = ${serverId} AND character_id = ${characterId}
      UNION ALL
      (SELECT data->'equipment', observed_at
       FROM character_section_history
       WHERE server_id = ${serverId} AND character_id = ${characterId} AND section = 'equipment'
         AND jsonb_typeof(data->'equipment') IN ('array', 'null')
       ORDER BY observed_at DESC LIMIT 1)
    ) AS source
    ORDER BY source.at DESC LIMIT 1`

  const latest = rows[0] ?? null

  return latest
}

export async function saveEpicSoulEquipment(
  client: DatabaseClient,
  { serverId, characterId }: Identity,
  equipment: Record<string, unknown>,
  fetchedAt: Date
): Promise<void> {
  const items = JSON.stringify(equipment.equipment ?? [])
  await client.$executeRaw`
    INSERT INTO character_epic_soul_equipment (server_id, character_id, fetched_at, equipment)
    VALUES (${serverId}, ${characterId}, ${fetchedAt}, ${items}::jsonb)
    ON CONFLICT (server_id, character_id) DO UPDATE SET
      fetched_at = EXCLUDED.fetched_at, equipment = EXCLUDED.equipment
    WHERE character_epic_soul_equipment.fetched_at < EXCLUDED.fetched_at`
}

import type { DatabaseClient } from './client.js'
import { type ItemAdoption, SLOT_ORDER } from './item-adoption.js'
import type { MaleCrusaderRole } from './male-crusader.js'
import type { SetAdoption } from './set-adoption.js'
import type { SkillStyleSampleQuery } from './skill-style-sample.js'

function storedRole(role: MaleCrusaderRole | undefined): string {
  if (role === undefined) {
    return 'all'
  }

  return role
}

export type EquipmentAdoptionDateQuery = SkillStyleSampleQuery & {
  /** `YYYY-MM-DD` 날짜다. */
  snapshotDate: string
}

// 저장한 행이 없으면 매일 집계의 저장분이 없을 때와 같은 빈 값을 준다.
// 등급과 착용 레벨은 매일 집계처럼 읽을 때 아이템 사전에서 붙이고, 부위는 매일 집계와 같은 순서로 준다.
export async function readItemAdoptionDateSnapshot(
  client: DatabaseClient,
  { snapshotDate, jobId, jobGrowId, role }: EquipmentAdoptionDateQuery
): Promise<ItemAdoption> {
  const [adoption] = await client.$queryRaw<ItemAdoption[]>`
    WITH snapshot AS (
      SELECT computed_at, sample_size, items, oath_upgrades
      FROM equipment_adoption_snapshots
      WHERE snapshot_date = ${snapshotDate}::date
        AND job_id = ${jobId} AND job_grow_id = ${jobGrowId} AND role = ${storedRole(role)}
    ),
    slots AS (
      SELECT slot->>'slotId' AS slot_id,
        jsonb_agg(entry.item || jsonb_build_object('rarity', dictionary.item_rarity,
          'level', dictionary.available_level) ORDER BY entry.position) AS items
      FROM snapshot
      CROSS JOIN jsonb_array_elements(snapshot.items) AS slot
      CROSS JOIN jsonb_array_elements(slot->'items') WITH ORDINALITY AS entry(item, position)
      LEFT JOIN public.items dictionary ON dictionary.item_id = entry.item->>'itemId'
      GROUP BY 1
    )
    SELECT
      (SELECT computed_at FROM snapshot) AS "computedAt",
      COALESCE((SELECT sample_size FROM snapshot), 0) AS "sampleSize",
      (
        SELECT COALESCE(jsonb_agg(jsonb_build_object('slotId', slot_id, 'items', items)
          ORDER BY COALESCE(array_position(${SLOT_ORDER}::text[], slot_id), ${SLOT_ORDER.length + 1}), slot_id), '[]'::jsonb)
        FROM slots
      ) AS slots,
      COALESCE((SELECT oath_upgrades FROM snapshot), '[]'::jsonb) AS "oathUpgrades"`

  return adoption
}

// 날짜 저장은 장비 세트와 서약 세트 조합을 세지 않아 조합은 늘 빈 목록이다.
export async function readSetAdoptionDateSnapshot(
  client: DatabaseClient,
  { snapshotDate, jobId, jobGrowId, role }: EquipmentAdoptionDateQuery
): Promise<SetAdoption> {
  const [row] = await client.$queryRaw<Omit<SetAdoption, 'combos'>[]>`
    SELECT computed_at AS "computedAt", sample_size AS "sampleSize",
      equipment_sets AS "equipmentSets", oath_sets AS "oathSets"
    FROM equipment_adoption_snapshots
    WHERE snapshot_date = ${snapshotDate}::date
      AND job_id = ${jobId} AND job_grow_id = ${jobGrowId} AND role = ${storedRole(role)}`

  if (row === undefined) {
    return { computedAt: null, sampleSize: 0, equipmentSets: [], oathSets: [], combos: [] }
  }

  return { ...row, combos: [] }
}

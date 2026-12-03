import type { DatabaseClient } from './client.js'
import { Prisma } from './generated/prisma/client.js'
import { type ItemAdoption, type OathUpgradeStepCounts, SLOT_ORDER } from './item-adoption.js'
import type { MaleCrusaderRole } from './male-crusader.js'
import type { EquipmentSetCount, OathSetCount, SetAdoption } from './set-adoption.js'
import {
  type SkillStyleSampleCharacter,
  type SkillStyleSampleQuery,
  skillStyleSampleSql
} from './skill-style-sample.js'

export type EquipmentAdoptionItemCount = {
  itemId: string
  name: string
  typeDetail: string | null
  count: number
}

export type EquipmentAdoptionSlot = {
  slotId: string
  items: EquipmentAdoptionItemCount[]
}

export type EquipmentAdoption = {
  minFame: number | null
  sampleSize: number
  items: EquipmentAdoptionSlot[]
  equipmentSets: EquipmentSetCount[]
  oathSets: OathSetCount[]
  oathUpgrades: OathUpgradeStepCounts[]
}

export type EquipmentAdoptionSample = {
  minFame: number | null
  characters: SkillStyleSampleCharacter[]
}

export type EquipmentAdoptionSectionName = 'equipment' | 'avatar' | 'creature' | 'oath'

const EQUIPMENT_ADOPTION_SECTIONS: readonly EquipmentAdoptionSectionName[] = [
  'equipment',
  'avatar',
  'creature',
  'oath'
]

export type EquipmentAdoptionSections = SkillStyleSampleCharacter & {
  sections: Partial<Record<EquipmentAdoptionSectionName, Record<string, unknown>>>
}

// 스킬 채택률 날짜 저장과 같은 활성 표본이다. refetchedFrom보다 이르게 점수를 계산한 캐릭터는 패치 뒤 다시 받았다고 볼 수 없어 뺀다.
// 섹션 이력은 내용이 바뀔 때만 쌓이므로, 다시 받았는지는 점수 계산 시각으로 본다.
// 명성이나 점수가 최신 이력보다 낮아진 조회는 섹션 이력을 남기지 않아(ADR 0096) 섹션이 다시 받기 전 상태에 멈춰 있으므로 함께 뺀다.
// 이력 저장과 같이 명성은 한쪽이 없으면, 점수는 종류, 엔진 버전, 근사 방식이 다르면 낮아졌다고 보지 않는다.
export async function readEquipmentAdoptionSample(
  client: DatabaseClient,
  query: SkillStyleSampleQuery,
  { refetchedFrom, topCount }: { refetchedFrom?: Date; topCount?: number } = {}
): Promise<EquipmentAdoptionSample> {
  const refetchedCondition =
    refetchedFrom !== undefined
      ? Prisma.sql`WHERE EXISTS (
          SELECT 1 FROM character_scores score
          WHERE score.server_id = sample.server_id AND score.character_id = sample.character_id
            AND score.calculated_at >= ${refetchedFrom}
            AND NOT EXISTS (
              SELECT 1
              FROM (
                SELECT basic.fame FROM character_basic_history basic
                WHERE basic.server_id = sample.server_id AND basic.character_id = sample.character_id
                ORDER BY basic.observed_at DESC
                LIMIT 1
              ) recorded
              WHERE recorded.fame > sample.fame
            )
            AND NOT EXISTS (
              SELECT 1
              FROM (
                SELECT history.kind, history.score, history.approximate_source,
                  engine.package, engine.rules_rev, engine.bundle_id
                FROM character_score_history history
                JOIN score_engines engine ON engine.id = history.engine_id
                WHERE history.server_id = sample.server_id AND history.character_id = sample.character_id
                ORDER BY history.observed_at DESC
                LIMIT 1
              ) recorded
              WHERE recorded.kind = score.kind AND recorded.package = score.engine_package
                AND recorded.rules_rev = score.engine_rules_rev AND recorded.bundle_id = score.engine_bundle_id
                AND recorded.approximate_source IS NOT DISTINCT FROM score.approximate_source
                AND recorded.score > score.score
            )
        )`
      : Prisma.empty

  const [sample] = await client.$queryRaw<EquipmentAdoptionSample[]>`
    WITH sample AS (${skillStyleSampleSql(query, { activeOnly: true, topCount })})
    SELECT
      (SELECT min(fame) FROM sample) AS "minFame",
      (
        SELECT COALESCE(jsonb_agg(jsonb_build_object('serverId', server_id, 'characterId', character_id)
          ORDER BY server_id, character_id), '[]'::jsonb)
        FROM sample ${refetchedCondition}
      ) AS characters`

  return sample
}

// 섹션 이력의 PK(server_id, character_id, section, observed_at)를 따라 캐릭터, 섹션마다 한 행만 읽는다.
export async function readEquipmentAdoptionSections(
  client: DatabaseClient,
  characters: readonly SkillStyleSampleCharacter[],
  { observedBefore }: { observedBefore?: Date } = {}
): Promise<EquipmentAdoptionSections[]> {
  const observedCondition =
    observedBefore !== undefined
      ? Prisma.sql`AND history.observed_at < ${observedBefore}`
      : Prisma.empty
  const serverIds = characters.map(({ serverId }) => serverId)
  const characterIds = characters.map(({ characterId }) => characterId)

  return client.$queryRaw<EquipmentAdoptionSections[]>`
    SELECT target.server_id AS "serverId", target.character_id AS "characterId",
      COALESCE(jsonb_object_agg(latest.section, latest.data) FILTER (WHERE latest.section IS NOT NULL), '{}'::jsonb)
        AS sections
    FROM unnest(${serverIds}::text[], ${characterIds}::text[]) AS target(server_id, character_id)
    CROSS JOIN unnest(${[...EQUIPMENT_ADOPTION_SECTIONS]}::text[]) AS wanted(section)
    LEFT JOIN LATERAL (
      SELECT history.section, history.data
      FROM character_section_history history
      WHERE history.server_id = target.server_id AND history.character_id = target.character_id
        AND history.section = wanted.section
        ${observedCondition}
      ORDER BY history.observed_at DESC
      LIMIT 1
    ) latest ON true
    GROUP BY 1, 2
    ORDER BY 1, 2`
}

export type EquipmentAdoptionDateSnapshot = SkillStyleSampleQuery & {
  computedAt: Date
  adoption: EquipmentAdoption
}

export type EquipmentAdoptionDateSnapshots = {
  /** `YYYY-MM-DD` 날짜다. */
  snapshotDate: string
  snapshots: EquipmentAdoptionDateSnapshot[]
}

function storedRole(role: MaleCrusaderRole | undefined): string {
  if (role === undefined) {
    return 'all'
  }

  return role
}

// 같은 날짜로 다시 저장하면 그 날짜의 행만 새 결과로 바꾸고, 도중에 실패하면 지난 행을 남긴다.
export async function replaceEquipmentAdoptionDateSnapshots(
  client: DatabaseClient,
  { snapshotDate, snapshots }: EquipmentAdoptionDateSnapshots
): Promise<void> {
  const date = new Date(`${snapshotDate}T00:00:00Z`)
  const rows = snapshots.map(({ jobId, jobGrowId, role, computedAt, adoption }) => {
    const roleColumn = storedRole(role)

    return { snapshotDate: date, jobId, jobGrowId, role: roleColumn, computedAt, ...adoption }
  })

  await client.$transaction([
    client.equipmentAdoptionDateSnapshot.deleteMany({ where: { snapshotDate: date } }),
    client.equipmentAdoptionDateSnapshot.createMany({ data: rows })
  ])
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

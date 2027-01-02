import { WEAPON_VARIANT_PREFIXES } from '@dfragon/lib'
import {
  type StoredCharacter,
  type AdventureCharacterVisibility,
  activeAdventureCharacter,
  activeSettledAdventureCharacter,
  adventureCharacterVisibility,
  adventureIdCondition,
  publicAdventureCharacter,
  settledAdventureCharacter,
  readStoredCharacterRows,
  readStoredCharacters,
  storedDealerSkillLearnedSql
} from './adventure-guild.js'
import type { CharacterEquipmentSet, CharacterOathSet } from './character-sets.js'
import type { CharacterScoreKind } from './character-score.js'
import type { DatabaseClient, DatabaseTransaction } from './client.js'
import { Prisma } from './generated/prisma/client.js'
import { type MaleCrusaderRole, maleCrusaderRoleSql } from './male-crusader.js'
import type { SkillStyleSelection } from './skill-style.js'

export type RankingSort = 'fame' | 'equipmentScore' | 'buffScore'

export type FameRankingFilter = {
  sort?: RankingSort
  jobId?: string
  jobGrowId?: string
  role?: MaleCrusaderRole
  equipmentSetId?: string
  oathSetId?: number
  oathSetOption?: string
  itemIds?: readonly string[]
  evolutions?: readonly SkillStyleSelection[]
  fameFrom?: number
  fameTo?: number
  scoreFrom?: number
  scoreTo?: number
}

export type RankedStoredCharacter = StoredCharacter & {
  equipmentSet: CharacterEquipmentSet | null
  oathSet: CharacterOathSet | null
}

type RankedRow = StoredCharacter & {
  equipmentSetId: string | null
  equipmentSetName: string | null
  oathSetId: number | null
  oathSetName: string | null
  oathSetOption: string | null
}

const setColumns = Prisma.sql`,
  c.equipment_set_id AS "equipmentSetId",
  c.equipment_set_name AS "equipmentSetName",
  c.oath_set_id AS "oathSetId",
  c.oath_set_name AS "oathSetName",
  c.oath_set_option AS "oathSetOption"`

function toRankedCharacter({
  equipmentSetId,
  equipmentSetName,
  oathSetId,
  oathSetName,
  oathSetOption,
  ...character
}: RankedRow): RankedStoredCharacter {
  // 저장 함수가 세트 id와 이름을 함께 쓰므로 둘 중 하나만 있는 행은 없다.
  const equipmentSet =
    equipmentSetId !== null && equipmentSetName !== null
      ? { id: equipmentSetId, name: equipmentSetName }
      : null
  const oathSet =
    oathSetId !== null && oathSetName !== null
      ? { id: oathSetId, name: oathSetName, option: oathSetOption }
      : null

  return { ...character, equipmentSet, oathSet }
}

export async function readAdventureSetCharacters(
  client: DatabaseTransaction,
  adventure: bigint | string,
  { publicOnly = false }: { publicOnly?: boolean } = {}
): Promise<RankedStoredCharacter[]> {
  const scope = adventureIdCondition(adventure)
  const eligibility = publicOnly ? publicAdventureCharacter : activeSettledAdventureCharacter
  const rows = await readStoredCharacters<RankedRow>(
    client,
    Prisma.sql`${scope} AND ${eligibility}`,
    setColumns
  )

  return rows.map(toRankedCharacter)
}

export async function readManagedAdventureSetCharacters(
  client: DatabaseTransaction,
  adventureId: bigint
) {
  const rows = await readStoredCharacters<RankedRow & { visibility: AdventureCharacterVisibility }>(
    client,
    Prisma.sql`a.id = ${adventureId} AND ${settledAdventureCharacter}`,
    Prisma.sql`${setColumns}, ${adventureCharacterVisibility} AS visibility`
  )

  return rows.map(({ visibility, ...row }) => {
    const character = toRankedCharacter(row)
    const visible = visibility === 'public'

    return { ...character, visibility, visible, weekly: true }
  })
}

export type StoredWeeklyCharacter = RankedStoredCharacter & { setupWarnings: unknown }
type WeeklyRow = RankedRow & { setupWarnings: unknown }

export async function readAdventureWeeklyCharacters(
  client: DatabaseTransaction,
  adventure: bigint | string,
  { publicOnly = false }: { publicOnly?: boolean } = {}
): Promise<StoredWeeklyCharacter[]> {
  const columns = Prisma.sql`${setColumns}, (
    SELECT w.warnings FROM character_setup_warnings w
    WHERE w.server_id = c.server_id AND w.character_id = c.character_id
  ) AS "setupWarnings"`
  const scope = adventureIdCondition(adventure)
  const rows = publicOnly
    ? await readStoredCharacters<WeeklyRow>(
        client,
        Prisma.sql`${scope} AND ${publicAdventureCharacter}`,
        columns
      )
    : await readStoredCharacterRows<WeeklyRow>(
        client,
        Prisma.sql`WHERE ${scope} AND ${activeSettledAdventureCharacter}
          ORDER BY c.max_fame DESC NULLS LAST, c.server_id, c.character_id`,
        columns,
        Prisma.empty,
        'best'
      )

  return rows.map(({ setupWarnings, ...row }) => ({ ...toRankedCharacter(row), setupWarnings }))
}

// 낀 캐릭터가 이 수보다 적은 아이템은 그 캐릭터를 먼저 모아 명성 순으로 정렬하고, 많으면 명성 index를 따라 읽으며 거른다.
// planner는 드문 아이템에도 명성 순서로 읽어, 합성 100만 명에서 50명이 낀 아이템이 4.7초, 아무도 끼지 않은 아이템이 3.1초였다.
// 먼저 모으는 형태는 30만 명이 낀 아이템에서 page마다 0.7초였다. 아이템 하나만 걸었을 때 1만 명에서 두 형태가 87ms, 238ms, 2만 명에서 162ms, 132ms라
// 만나는 지점은 그 사이이고, 그 구간의 아래쪽인 1만 명으로 잡았다.
const GATHER_WEARERS_BELOW = 10_000

const WEAPON_SLOT_ID = 'WEAPON'

function baseWeaponNameSql(name: Prisma.Sql): Prisma.Sql {
  const stripped = WEAPON_VARIANT_PREFIXES.map(
    (prefix) =>
      Prisma.sql`WHEN starts_with(${name}, ${prefix}) THEN substr(${name}, ${prefix.length + 1})`
  )

  return Prisma.sql`CASE ${Prisma.join(stripped, ' ')} ELSE ${name} END`
}

// 고른 무기마다 접두사만 다른 무기의 itemId를 함께 찾는다. 이름과 종류는 무기, 유일 장비 선택 수 저장분(item_adoption)에서,
// 등급은 아이템 사전에서 읽고, 그날 0시 집계에 아직 없거나 종류, 등급을 모르는 무기는 고른 itemId 하나로만 찾는다.
// 같은 이름이어도 종류(첫 물결)나 등급(첫 섬광의 에픽과 태초)이 다른 무기가 있어 셋이 모두 같아야 묶는다.
async function readItemVariants(
  client: DatabaseClient,
  itemIds: readonly string[]
): Promise<string[][]> {
  if (itemIds.length === 0) {
    return []
  }

  const rows = await client.$queryRaw<{ itemId: string; variantIds: string[] }[]>`
    WITH weapons AS (
      SELECT DISTINCT adoption.item_id, ${baseWeaponNameSql(Prisma.sql`adoption.item_name`)} AS base_name,
        adoption.item_type_detail AS type_detail, dictionary.item_rarity AS rarity
      FROM item_adoption adoption
      JOIN items dictionary ON dictionary.item_id = adoption.item_id
      WHERE adoption.slot_id = ${WEAPON_SLOT_ID}
        AND adoption.item_type_detail IS NOT NULL AND dictionary.item_rarity IS NOT NULL
    )
    SELECT requested.item_id AS "itemId", array_agg(DISTINCT variant.item_id) AS "variantIds"
    FROM weapons requested
    JOIN weapons variant ON variant.base_name = requested.base_name
      AND variant.type_detail = requested.type_detail AND variant.rarity = requested.rarity
    WHERE requested.item_id = ANY(${[...itemIds]}::text[])
    GROUP BY 1`

  const variants = new Map(rows.map(({ itemId, variantIds }) => [itemId, variantIds]))

  return itemIds.map((itemId) => variants.get(itemId) ?? [itemId])
}

async function readWearerCount(
  client: DatabaseClient,
  itemIds: readonly string[]
): Promise<number> {
  const [row] = await client.$queryRaw<{ count: number }[]>`
    SELECT count(*)::int AS count
    FROM (
      SELECT 1 FROM character_items WHERE item_id = ANY(${[...itemIds]}::text[]) LIMIT ${GATHER_WEARERS_BELOW}
    ) bounded`

  if (row === undefined) {
    return 0
  }

  return row.count
}

async function pickGatheredItem(
  client: DatabaseClient,
  items: readonly (readonly string[])[]
): Promise<readonly string[] | undefined> {
  const counts = await Promise.all(
    items.map(async (itemIds) => {
      const count = await readWearerCount(client, itemIds)

      return { itemIds, count }
    })
  )
  const [rarest] = counts.toSorted((left, right) => left.count - right.count)

  if (rarest === undefined || rarest.count >= GATHER_WEARERS_BELOW) {
    return undefined
  }

  return rarest.itemIds
}

// OFFSET 0이 subquery를 바깥으로 풀지 못하게 막아, planner가 다시 명성 순서로 읽는 계획을 고르지 않는다.
// 접두사만 다른 무기는 모두 무기 부위라 한 캐릭터에 한 행뿐이어서 join이 행을 늘리지 않는다.
function gatheredWearersSql(itemIds: readonly string[]): Prisma.Sql {
  return Prisma.sql`JOIN (
    SELECT server_id, character_id FROM character_items WHERE item_id = ANY(${[...itemIds]}::text[]) OFFSET 0
  ) gathered ON gathered.server_id = c.server_id AND gathered.character_id = c.character_id`
}

function wearsItemSql(itemIds: readonly string[]): Prisma.Sql {
  return Prisma.sql`EXISTS (
    SELECT 1 FROM character_items item
    WHERE item.server_id = c.server_id AND item.character_id = c.character_id
      AND item.item_id = ANY(${[...itemIds]}::text[])
  )`
}

// 스킬 스타일은 전직을 바꾸기 전 것이 남을 수 있어 지금 전직의 행만 본다.
function selectsEvolutionsSql(evolutions: readonly SkillStyleSelection[]): Prisma.Sql {
  const selected = JSON.stringify(evolutions.map(({ name, type }) => ({ name, type })))

  return Prisma.sql`EXISTS (
    SELECT 1 FROM character_skill_styles style
    WHERE style.server_id = c.server_id
      AND style.character_id = c.character_id
      AND style.job_id = c.job_id
      AND style.job_grow_id = c.job_grow_id
      AND style.evolutions @> ${selected}::jsonb
  )`
}

const SCORE_KINDS: Record<Exclude<RankingSort, 'fame'>, CharacterScoreKind> = {
  equipmentScore: 'equipment',
  buffScore: 'buff'
}

type SortSource = {
  value: Prisma.Sql
  join: Prisma.Sql
  conditions: Prisma.Sql[]
}

function sortSource({
  sort = 'fame',
  jobId,
  jobGrowId,
  fameFrom,
  fameTo,
  scoreFrom,
  scoreTo
}: FameRankingFilter): SortSource {
  if (sort === 'fame') {
    const value = Prisma.sql`c.fame`
    const conditions = [
      Prisma.sql`c.fame IS NOT NULL`,
      ...(fameFrom !== undefined ? [Prisma.sql`c.fame >= ${fameFrom}::int`] : []),
      ...(fameTo !== undefined ? [Prisma.sql`c.fame <= ${fameTo}::int`] : [])
    ]

    return { value, join: Prisma.empty, conditions }
  }

  const value = Prisma.sql`ranked_score.score`
  const join = Prisma.sql`JOIN character_scores ranked_score
    ON ranked_score.server_id = c.server_id
    AND ranked_score.character_id = c.character_id
    AND ranked_score.kind = ${SCORE_KINDS[sort]}`

  // 점수 행의 전직은 점수를 계산할 때의 전직이다. 전직을 바꾼 뒤 다시 계산하지 않은 캐릭터는 characters 전직과 달라 직업 필터에 걸리지 않는다.
  const conditions = [
    ...(jobId !== undefined ? [Prisma.sql`ranked_score.job_id = ${jobId}`] : []),
    ...(jobGrowId !== undefined ? [Prisma.sql`ranked_score.job_grow_id = ${jobGrowId}`] : []),
    ...(scoreFrom !== undefined ? [Prisma.sql`ranked_score.score >= ${scoreFrom}::int`] : []),
    ...(scoreTo !== undefined ? [Prisma.sql`ranked_score.score <= ${scoreTo}::int`] : [])
  ]

  return { value, join, conditions }
}

type FameRankingSource = {
  sortValue: Prisma.Sql
  joins: Prisma.Sql
  where: Prisma.Sql
}

async function fameRankingSource(
  client: DatabaseClient,
  filter: FameRankingFilter
): Promise<FameRankingSource> {
  const {
    jobId,
    jobGrowId,
    role,
    equipmentSetId,
    oathSetId,
    oathSetOption,
    itemIds = [],
    evolutions = []
  } = filter
  const items = await readItemVariants(client, itemIds)
  const gatheredItem = await pickGatheredItem(client, items)
  const sortBy = sortSource(filter)
  const conditions = [
    activeAdventureCharacter,
    Prisma.sql`c.inactive_since IS NULL`,
    ...sortBy.conditions,
    ...(jobId !== undefined ? [Prisma.sql`c.job_id = ${jobId}`] : []),
    ...(jobGrowId !== undefined ? [Prisma.sql`c.job_grow_id = ${jobGrowId}`] : []),
    ...(role !== undefined ? [maleCrusaderRoleSql(storedDealerSkillLearnedSql, role)] : []),
    ...(equipmentSetId !== undefined ? [Prisma.sql`c.equipment_set_id = ${equipmentSetId}`] : []),
    ...(oathSetId !== undefined ? [Prisma.sql`c.oath_set_id = ${oathSetId}::int`] : []),
    ...(oathSetOption !== undefined ? [Prisma.sql`c.oath_set_option = ${oathSetOption}`] : []),
    ...items.filter((variantIds) => variantIds !== gatheredItem).map(wearsItemSql),
    ...(evolutions.length > 0 ? [selectsEvolutionsSql(evolutions)] : [])
  ]

  const gatheredJoin = gatheredItem !== undefined ? gatheredWearersSql(gatheredItem) : Prisma.empty
  const where = Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`
  const joins = Prisma.sql`${sortBy.join} ${gatheredJoin}`

  return { sortValue: sortBy.value, joins, where }
}

export async function readFameRanking(
  client: DatabaseClient,
  filter: FameRankingFilter,
  limit: number,
  offset = 0
): Promise<RankedStoredCharacter[]> {
  const { sortValue, joins, where } = await fameRankingSource(client, filter)

  // 명성 기준일 때 ORDER BY의 fame DESC는 명성 index와 같은 NULLS FIRST여야 index 순서로 앞부분만 읽는다.
  const rows = await readStoredCharacterRows<RankedRow>(
    client,
    Prisma.sql`
      ${where}
      ORDER BY ${sortValue} DESC, c.server_id, c.character_id
      LIMIT ${limit} OFFSET ${offset}`,
    setColumns,
    joins
  )

  return rows.map(toRankedCharacter)
}

// characters.adventure_id는 NOT NULL 외래 키라 목록이 거는 adventures join은 행 수를 바꾸지 않아 세지 않는다.
export async function countFameRanking(
  client: DatabaseClient,
  filter: FameRankingFilter
): Promise<number> {
  const { joins, where } = await fameRankingSource(client, filter)
  const [row] = await client.$queryRaw<{ count: number }[]>`
    SELECT count(*)::int AS count
    FROM characters c
    ${joins}
    ${where}`

  if (row === undefined) {
    return 0
  }

  return row.count
}

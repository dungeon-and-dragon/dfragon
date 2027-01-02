import { bestScoreJoinSql } from './best-score.js'
import type { StoredCharacterScore } from './character-score.js'
import type { DatabaseClient, DatabaseTransaction } from './client.js'
import { Prisma } from './generated/prisma/client.js'
import { learnedDealerSkillSql } from './male-crusader.js'

export type StoredCharacter = {
  serverId: string
  characterId: string
  characterName: string
  adventureName: string
  level: number | null
  jobId: string | null
  jobGrowId: string | null
  jobName: string | null
  jobGrowName: string | null
  fame: number | null
  guildId: string | null
  guildName: string | null
  fetchedAt: Date | null
  dealerSkillLearned: boolean | null
  score: StoredCharacterScore | null
}

export type StoredAdventureName = {
  removed: boolean
  serverId: string
  characterId: string
  adventureName: string
}

export type StoredGuild = {
  guildName: string | null
  members: StoredCharacter[]
}

// 전직을 바꾼 뒤 아직 다시 받지 않은 캐릭터는 예전 전직의 스킬이 남아 있어 스킬 스타일 행이 없는 것으로 본다.
// JOIN으로 쓰면 planner가 스킬 스타일 테이블을 먼저 다 읽어 명성 index 순서로 앞부분만 읽지 못하므로, 행마다 PK로 읽는 subquery로 둔다.
export const storedDealerSkillLearnedSql = Prisma.sql`(
  SELECT ${learnedDealerSkillSql(Prisma.sql`style.skills`)}
  FROM character_skill_styles style
  WHERE style.server_id = c.server_id
    AND style.character_id = c.character_id
    AND style.job_id = c.job_id
    AND style.job_grow_id = c.job_grow_id
)`

// 스킬 스타일과 같은 이유로 JOIN 대신 행마다 PK로 읽는 subquery로 둔다.
function storedScoreSql(stats: 'current' | 'best'): Prisma.Sql {
  const value =
    stats === 'best' ? Prisma.sql`GREATEST(score.score, best_score.score)` : Prisma.sql`score.score`

  return Prisma.sql`(
  SELECT jsonb_build_object('kind', score.kind, 'value', ${value}, 'approximateSource', score.approximate_source)
  FROM character_scores score
  ${stats === 'best' ? bestScoreJoinSql('weekly') : Prisma.empty}
  WHERE score.server_id = c.server_id
    AND score.character_id = c.character_id
)`
}

export function readStoredCharacterRows<Row extends StoredCharacter = StoredCharacter>(
  client: DatabaseTransaction,
  filterAndOrder: Prisma.Sql,
  extraColumns: Prisma.Sql = Prisma.empty,
  extraJoins: Prisma.Sql = Prisma.empty,
  stats: 'current' | 'best' = 'current'
): Promise<Row[]> {
  return client.$queryRaw<Row[]>`
    SELECT
      c.server_id AS "serverId",
      c.character_id AS "characterId",
      c.character_name AS "characterName",
      COALESCE((
        SELECT pending.observed_name FROM adventure_pending_memberships pending
        WHERE pending.server_id = c.server_id AND pending.character_id = c.character_id
      ), a.name) AS "adventureName",
      c.level,
      c.job_id AS "jobId",
      c.job_grow_id AS "jobGrowId",
      c.job_name AS "jobName",
      c.job_grow_name AS "jobGrowName",
      ${stats === 'best' ? Prisma.sql`c.max_fame` : Prisma.sql`c.fame`} AS fame,
      c.guild_id AS "guildId",
      c.guild_name AS "guildName",
      c.basic_fetched_at AS "fetchedAt",
      ${storedDealerSkillLearnedSql} AS "dealerSkillLearned",
      ${storedScoreSql(stats)} AS "score"
      ${extraColumns}
    FROM characters c
    JOIN adventures a ON a.id = c.adventure_id
    ${extraJoins}
    ${filterAndOrder}`
}

export function readStoredCharacters<Row extends StoredCharacter = StoredCharacter>(
  client: DatabaseTransaction,
  condition: Prisma.Sql,
  extraColumns: Prisma.Sql = Prisma.empty
): Promise<Row[]> {
  return readStoredCharacterRows<Row>(
    client,
    Prisma.sql`WHERE ${condition} ORDER BY c.fame DESC NULLS LAST, c.server_id, c.character_id`,
    extraColumns
  )
}

export function adventureIdCondition(adventure: bigint | string): Prisma.Sql {
  if (typeof adventure === 'bigint') {
    return Prisma.sql`a.id = ${adventure}`
  }

  return Prisma.sql`a.id = (
    SELECT min(id) FROM adventures WHERE name = ${adventure} HAVING count(*) = 1
  )`
}

export const settledAdventureCharacter = Prisma.sql`NOT EXISTS (
  SELECT 1 FROM adventure_pending_memberships pending
  WHERE pending.server_id = c.server_id AND pending.character_id = c.character_id
)`

export const activeAdventureCharacter = Prisma.sql`NOT EXISTS (
  SELECT 1 FROM adventure_removed_characters removed
  WHERE removed.adventure_id = c.adventure_id
    AND removed.server_id = c.server_id AND removed.character_id = c.character_id
)`

export const activeSettledAdventureCharacter = Prisma.sql`${settledAdventureCharacter} AND ${activeAdventureCharacter}`

const visibleAdventureCharacter = Prisma.sql`NOT EXISTS (
  SELECT 1 FROM adventure_hidden_characters hidden
  WHERE hidden.adventure_id = c.adventure_id
    AND hidden.server_id = c.server_id AND hidden.character_id = c.character_id
)`

export const publicAdventureCharacter = Prisma.sql`${activeSettledAdventureCharacter} AND ${visibleAdventureCharacter}`

export type AdventureCharacterVisibility = 'public' | 'hidden' | 'removed'

export const adventureCharacterVisibility = Prisma.sql`CASE
  WHEN NOT ${activeAdventureCharacter} THEN 'removed'
  WHEN NOT ${visibleAdventureCharacter} THEN 'hidden'
  ELSE 'public'
END`

export function readAdventureCharacters(
  client: DatabaseTransaction,
  adventure: bigint | string
): Promise<StoredCharacter[]> {
  const adventureFilter = adventureIdCondition(adventure)

  return readStoredCharacters(
    client,
    Prisma.sql`${adventureFilter} AND ${activeSettledAdventureCharacter}`
  )
}

export async function hasAdventureTimelineSyncRequests(
  client: DatabaseTransaction,
  adventureId: bigint,
  { publicOnly = false }: { publicOnly?: boolean } = {}
): Promise<boolean> {
  const characterFilter = publicOnly ? publicAdventureCharacter : activeSettledAdventureCharacter
  const [{ pending }] = await client.$queryRaw<[{ pending: boolean }]>`
    SELECT EXISTS (
      SELECT 1
      FROM characters c
      JOIN timeline_sync_requests request
        ON request.server_id = c.server_id AND request.character_id = c.character_id
      WHERE c.adventure_id = ${adventureId} AND ${characterFilter} AND request.kind = 'sync' AND request.season_id = 0
    ) AS pending`

  return pending
}

export async function readAdventureNames(
  client: DatabaseClient,
  characters: readonly { serverId: string; characterId: string }[]
): Promise<StoredAdventureName[]> {
  if (characters.length === 0) {
    return []
  }

  const keys = characters.map(
    ({ serverId, characterId }) => Prisma.sql`(${serverId}, ${characterId})`
  )

  return client.$queryRaw<StoredAdventureName[]>`
    SELECT c.server_id AS "serverId", c.character_id AS "characterId",
      COALESCE(pending.observed_name, a.name) AS "adventureName",
      NOT ${activeAdventureCharacter} AS removed
    FROM characters c
    JOIN adventures a ON a.id = c.adventure_id
    LEFT JOIN adventure_pending_memberships pending
      ON pending.server_id = c.server_id AND pending.character_id = c.character_id
    WHERE (c.server_id, c.character_id) IN (${Prisma.join(keys)})`
}

export async function readGuild(
  client: DatabaseTransaction,
  guildId: string
): Promise<StoredGuild> {
  // 길드 ID는 서버가 달라도 같은 길드라 서버로 거르지 않는다.
  const members = await readStoredCharacters(
    client,
    Prisma.sql`c.guild_id = ${guildId} AND ${activeAdventureCharacter}`
  )
  // 길드 이름이 바뀌면 다시 받기 전의 길드원 행에는 옛 이름이 남아 있어 가장 최근에 받은 행의 이름을 쓴다.
  const fetchedTime = (member: StoredCharacter) => member.fetchedAt?.getTime() ?? 0
  const [latest] = members.toSorted((left, right) => fetchedTime(right) - fetchedTime(left))
  const guildName = latest?.guildName ?? null

  return { guildName, members }
}

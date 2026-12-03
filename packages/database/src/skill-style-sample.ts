import { SKILL_STYLE_SAMPLE_MIN_FAME, SKILL_STYLE_SAMPLE_TOP_COUNT } from '@dfragon/lib'
import { storedDealerSkillLearnedSql } from './adventure-guild.js'
import { awakenedSql } from './awakened.js'
import type { DatabaseClient } from './client.js'
import { Prisma } from './generated/prisma/client.js'
import { type MaleCrusaderRole, maleCrusaderRoleSql } from './male-crusader.js'

export type SkillStyleSampleJob = {
  jobId: string
  jobGrowId: string
}

export type SkillStyleSampleQuery = SkillStyleSampleJob & {
  role?: MaleCrusaderRole
}

// 역할을 고르면 그 역할로 판정된 캐릭터끼리 순위를 매겨, 역할마다 상위 표본을 따로 채운다.
// 명성 하한 이상인 캐릭터끼리만 순위를 매겨, 상위 표본을 채우지 못한 전직도 하한보다 낮은 캐릭터로 채우지 않는다.
// 활성 캐릭터만 고르면 순위를 매긴 뒤에 비활성 캐릭터를 빼, 수집 대상처럼 순위 밖의 활성 캐릭터가 대신 들어오지 않게 한다.
export function skillStyleSampleSql(
  { jobId, jobGrowId, role }: SkillStyleSampleQuery,
  {
    activeOnly = false,
    topCount = SKILL_STYLE_SAMPLE_TOP_COUNT
  }: { activeOnly?: boolean; topCount?: number } = {}
): Prisma.Sql {
  const roleCondition =
    role !== undefined
      ? Prisma.sql`AND ${maleCrusaderRoleSql(storedDealerSkillLearnedSql, role)}`
      : Prisma.empty
  const activeCondition = activeOnly ? Prisma.sql`AND "inactive_since" IS NULL` : Prisma.empty

  return Prisma.sql`
    SELECT "server_id", "character_id", "fame"
    FROM (
      SELECT c.server_id, c.character_id, c.fame, c.inactive_since,
        rank() OVER (ORDER BY c.fame DESC) AS "fame_rank"
      FROM "characters" c
      WHERE c.job_id = ${jobId} AND c.job_grow_id = ${jobGrowId}
        AND c.fame >= ${SKILL_STYLE_SAMPLE_MIN_FAME} AND ${awakenedSql}
        ${roleCondition}
    ) AS "ranked"
    WHERE "fame_rank" <= ${topCount}
      ${activeCondition}`
}

export type SkillStyleSampleCharacter = {
  serverId: string
  characterId: string
}

// 비활성 캐릭터는 순위를 매긴 뒤에 빼, 표본 밖의 활성 캐릭터가 대신 들어오지 않게 한다.
// 남성 크루세이더는 역할을 모르는 캐릭터를 딜러, 버퍼 순위 양쪽에 넣어, 어느 한쪽 상위에 들 수 있으면 표본에 든다.
// 다른 전직은 역할 값이 NULL이라 두 순위가 전직 안의 명성 순위와 같다.
function activeSampleSql(
  maleCrusader: SkillStyleSampleJob,
  topCount: number = SKILL_STYLE_SAMPLE_TOP_COUNT
): Prisma.Sql {
  return Prisma.sql`
    SELECT "ranked"."server_id", "ranked"."character_id", "ranked"."job_id", "ranked"."job_grow_id",
      "ranked"."fame"
    FROM (
      SELECT "population".*,
        rank() OVER (
          PARTITION BY "job_id", "job_grow_id", "dealer_skill_learned" IS FALSE ORDER BY "fame" DESC
        ) AS "dealer_rank",
        rank() OVER (
          PARTITION BY "job_id", "job_grow_id", "dealer_skill_learned" IS TRUE ORDER BY "fame" DESC
        ) AS "buffer_rank"
      FROM (
        SELECT c.server_id, c.character_id, c.job_id, c.job_grow_id, c.fame, c.inactive_since,
          CASE
            WHEN c.job_id = ${maleCrusader.jobId} AND c.job_grow_id = ${maleCrusader.jobGrowId}
              THEN ${storedDealerSkillLearnedSql}
          END AS "dealer_skill_learned"
        FROM "characters" c
        WHERE c.job_id IS NOT NULL AND c.job_grow_id IS NOT NULL
          AND c.fame >= ${SKILL_STYLE_SAMPLE_MIN_FAME} AND ${awakenedSql}
      ) AS "population"
    ) AS "ranked"
    WHERE ("ranked"."dealer_rank" <= ${topCount} OR "ranked"."buffer_rank" <= ${topCount})
      AND "ranked"."inactive_since" IS NULL`
}

// 전직을 바꾼 뒤 다시 받지 않은 스킬 스타일은 채택률이 세지 않으므로 없는 것과 같이 다시 받는다.
// refetchBefore를 주면 그보다 이르게 받은 스킬 스타일도 없는 것과 같이 다시 받는다.
// 다시 받은 행은 그 시각 뒤에 받았으므로, 같은 값으로 다시 실행하면 남은 캐릭터만 대상이 된다.
export async function readSampleCharactersWithoutSkillStyle(
  client: DatabaseClient,
  maleCrusader: SkillStyleSampleJob,
  { refetchBefore }: { refetchBefore?: Date } = {}
): Promise<SkillStyleSampleCharacter[]> {
  const freshStyleCondition =
    refetchBefore !== undefined
      ? Prisma.sql`AND "style"."fetched_at" >= ${refetchBefore}`
      : Prisma.empty

  return client.$queryRaw<SkillStyleSampleCharacter[]>`
    SELECT "sample"."server_id" AS "serverId", "sample"."character_id" AS "characterId"
    FROM (${activeSampleSql(maleCrusader)}) AS "sample"
    WHERE NOT EXISTS (
      SELECT 1
      FROM "character_skill_styles" AS "style"
      WHERE "style"."server_id" = "sample"."server_id"
        AND "style"."character_id" = "sample"."character_id"
        AND "style"."job_id" = "sample"."job_id"
        AND "style"."job_grow_id" = "sample"."job_grow_id"
        ${freshStyleCondition}
    )
    ORDER BY "sample"."job_id", "sample"."job_grow_id", "sample"."fame" DESC,
      "sample"."server_id", "sample"."character_id"`
}

// 받은 캐릭터는 가장 늦은 시간으로 옮겨 가므로 매번 같은 limit으로 읽으면 표본 전체를 돌아가며 다시 받는다.
// 옛 수집은 전직 순서로 받아 받은 시각 순으로 읽으면 전직이 몰리므로, 같은 시간에 받은 캐릭터는 캐릭터 key의 고정 hash로 섞는다.
// 날 단위로 묶으면 한 바퀴 끝 무렵 같은 날 방금 받은 캐릭터를 다음 실행이 다시 고르므로, 실행 주기와 같은 시간 단위로 묶는다.
export async function readSkillStyleRefetchTargets(
  client: DatabaseClient,
  maleCrusader: SkillStyleSampleJob,
  { topCount, limit }: { topCount: number; limit: number }
): Promise<SkillStyleSampleCharacter[]> {
  return client.$queryRaw<SkillStyleSampleCharacter[]>`
    SELECT "sample"."server_id" AS "serverId", "sample"."character_id" AS "characterId"
    FROM (${activeSampleSql(maleCrusader, topCount)}) AS "sample"
    LEFT JOIN "character_skill_styles" AS "style"
      ON "style"."server_id" = "sample"."server_id"
        AND "style"."character_id" = "sample"."character_id"
        AND "style"."job_id" = "sample"."job_id"
        AND "style"."job_grow_id" = "sample"."job_grow_id"
    ORDER BY "style"."fetched_at" IS NULL DESC,
      date_trunc('hour', "style"."fetched_at"),
      md5("sample"."server_id" || '/' || "sample"."character_id") COLLATE "C",
      "sample"."server_id", "sample"."character_id"
    LIMIT ${limit}`
}

// 장비 채택률 날짜 저장과 같은 활성 표본에서 점수 행이 없는 캐릭터를 먼저, 나머지는 캐릭터 key의 고정 hash 순서로 limit명을 읽는다.
// 다시 받은 캐릭터는 점수 계산 시각이 refetchBefore 뒤로 옮겨져 다음 실행의 대상에서 빠진다.
// 점수가 낮아진 조회는 점수 계산 시각을 옮기지 않지만 기본 정보 이력의 확인 시각은 옮기므로(ADR 0096), 그 시각으로도 뺀다.
// 그런 캐릭터는 장비 채택률 날짜 저장의 refetchedFrom이 어차피 빼고, 남겨 두면 고정 순서의 앞자리를 계속 차지한다.
export async function readEquipmentRefetchTargets(
  client: DatabaseClient,
  maleCrusader: SkillStyleSampleJob,
  { refetchBefore, topCount, limit }: { refetchBefore: Date; topCount: number; limit: number }
): Promise<SkillStyleSampleCharacter[]> {
  return client.$queryRaw<SkillStyleSampleCharacter[]>`
    SELECT "sample"."server_id" AS "serverId", "sample"."character_id" AS "characterId"
    FROM (${activeSampleSql(maleCrusader, topCount)}) AS "sample"
    LEFT JOIN "character_scores" AS "score"
      ON "score"."server_id" = "sample"."server_id" AND "score"."character_id" = "sample"."character_id"
    WHERE ("score"."calculated_at" IS NULL OR "score"."calculated_at" < ${refetchBefore})
      AND NOT EXISTS (
        SELECT 1
        FROM (
          SELECT "basic"."last_seen_at"
          FROM "character_basic_history" AS "basic"
          WHERE "basic"."server_id" = "sample"."server_id"
            AND "basic"."character_id" = "sample"."character_id"
          ORDER BY "basic"."observed_at" DESC
          LIMIT 1
        ) AS "latest"
        WHERE "latest"."last_seen_at" >= ${refetchBefore}
      )
    ORDER BY "score"."calculated_at" IS NULL DESC,
      md5("sample"."server_id" || '/' || "sample"."character_id") COLLATE "C",
      "sample"."server_id", "sample"."character_id"
    LIMIT ${limit}`
}
